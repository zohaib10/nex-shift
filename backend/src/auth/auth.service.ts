import {
  Injectable,
  Logger,
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { Prisma, type User } from '@prisma/client';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { PrismaService } from '../prisma/prisma.service';
import { SupabaseService } from '../supabase/supabase.service';
import { EmailService } from '../email/email.service';
import { verificationCodeEmail } from '../email/templates/verification-code.email';
import { passwordResetEmail } from '../email/templates/password-reset.email';
import { SignupDto } from './dto/signup.dto';
import { UpdatePreferencesDto } from './dto/update-preferences.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { TransactionsService } from '../transactions/transactions.service';
import { signInEvent } from './sign-in-event';
import { normalizeUsPhone } from '../common/phone';

const CODE_TTL_MS = 15 * 60 * 1000;
const CODE_MAX_ATTEMPTS = 5;
const CODE_RESEND_COOLDOWN_MS = 60 * 1000;
const CODE_MAX_PER_DAY = 5;
const TEST_MODE_CODE = '123456';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private prisma: PrismaService,
    private supabase: SupabaseService,
    private email: EmailService,
    private events: TransactionsService,
  ) {}

  async signup(dto: SignupDto) {
    const email = dto.email.toLowerCase();
    // Checked before anything is created: one stored format, +15551234567.
    const phoneNumber = normalizeUsPhone(dto.phoneNumber);
    if (!phoneNumber) {
      throw new BadRequestException('Please enter a valid US phone number');
    }

    const existingUser = await this.prisma.user.findUnique({
      where: { email },
    });
    if (existingUser) {
      throw new ConflictException('A user with this email already exists');
    }

    // Created unconfirmed: Supabase won't issue a password session or link a
    // Google login to this account until the email code is verified.
    let supabaseUser;
    try {
      supabaseUser = await this.supabase.createUser(email, dto.password);
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (message.includes('already been registered')) {
        throw new ConflictException('A user with this email already exists');
      }
      this.logger.error(`signup: Supabase createUser failed: ${message}`);
      throw new InternalServerErrorException(
        message || 'Failed to create authentication account',
      );
    }

    // Supabase and our database can't share a transaction, so if our row
    // fails, delete the Supabase user: a retry then starts from nothing.
    let user: User;
    try {
      const id = crypto.randomUUID();
      [user] = await this.prisma.$transaction([
        this.prisma.user.create({
          data: {
            id,
            supabaseId: supabaseUser.id,
            firstName: dto.firstName,
            lastName: dto.lastName,
            email,
            phoneNumber,
            emailVerified: false,
            phoneVerified: false,
          },
        }),
        this.events.outbox({
          action: 'USER_REGISTERED',
          userId: id,
          entityType: 'USER',
          entityId: id,
          metadata: { authProvider: 'EMAIL', reportedBy: 'SERVER' },
        }),
      ]);
    } catch (error) {
      this.logger.error(
        `signup: user row failed, removing Supabase user ${supabaseUser.id}: ${(error as Error).message}`,
      );
      await this.supabase
        .deleteUser(supabaseUser.id)
        .catch((e: Error) =>
          this.logger.error(
            `signup: couldn't remove Supabase user ${supabaseUser.id}; delete it by hand: ${e.message}`,
          ),
        );
      throw new InternalServerErrorException(
        'Could not create your account. Please try again.',
      );
    }
    this.logger.log(`signup: created user=${user.id}`);

    // The account is fine even if the email isn't: the client offers a new
    // code (verificationEmailSent=false) instead of failing the sign-up.
    const verificationEmailSent = await this.issueVerificationCode(user);
    return { ...this.toProfile(user), verificationEmailSent };
  }

  toProfile(user: User) {
    return {
      id: user.id,
      supabaseId: user.supabaseId,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      phoneNumber: user.phoneNumber,
      emailVerified: user.emailVerified,
      phoneVerified: user.phoneVerified,
      createdAt: user.createdAt,
      hiddenDashboardCards: user.hiddenDashboardCards,
      mutedPushCategories: user.mutedPushCategories,
      niaOnboarding: user.niaOnboarding,
    };
  }

  /**
   * Your own name and phone. The phone is stored as +15551234567 (empty
   * clears it). The event says which fields changed, never their values:
   * names and numbers are personal.
   */
  async updateProfile(user: User, dto: UpdateProfileDto) {
    const data: {
      firstName?: string;
      lastName?: string;
      phoneNumber?: string;
    } = {};
    if (dto.firstName !== undefined) data.firstName = dto.firstName.trim();
    if (dto.lastName !== undefined) data.lastName = dto.lastName.trim();
    if (dto.firstName !== undefined && !data.firstName) {
      throw new BadRequestException('Please enter your first name');
    }
    if (dto.lastName !== undefined && !data.lastName) {
      throw new BadRequestException('Please enter your last name');
    }
    if (dto.phoneNumber !== undefined) {
      const raw = dto.phoneNumber.trim();
      const phone = raw ? normalizeUsPhone(raw) : '';
      if (phone === null) {
        throw new BadRequestException('Please enter a valid US phone number');
      }
      data.phoneNumber = phone;
    }
    const changed = (Object.keys(data) as (keyof typeof data)[]).filter(
      (k) => data[k] !== user[k],
    );
    if (changed.length === 0) return this.toProfile(user);

    const [updated] = await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: user.id }, data }),
      this.events.outbox({
        action: 'PROFILE_UPDATED',
        userId: user.id,
        entityType: 'USER',
        entityId: user.id,
        metadata: { changedFields: changed },
      }),
    ]);
    this.logger.log(
      `profile: updated user=${user.id} fields=${changed.join(',')}`,
    );
    return this.toProfile(updated);
  }

  async updatePreferences(user: User, dto: UpdatePreferencesDto) {
    const data = {
      ...(dto.hiddenDashboardCards
        ? { hiddenDashboardCards: [...new Set(dto.hiddenDashboardCards)] }
        : {}),
      ...(dto.mutedPushCategories
        ? { mutedPushCategories: [...new Set(dto.mutedPushCategories)] }
        : {}),
      ...(dto.niaOnboarding !== undefined
        ? { niaOnboarding: dto.niaOnboarding }
        : {}),
    };
    const [updated] = await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: user.id }, data }),
      this.events.outbox({
        action: 'PREFERENCES_UPDATED',
        userId: user.id,
        entityType: 'USER',
        entityId: user.id,
        // The caller's row is already loaded: no read just for the event.
        previousState: {
          ...(data.hiddenDashboardCards
            ? { hiddenDashboardCards: user.hiddenDashboardCards }
            : {}),
          ...(data.mutedPushCategories
            ? { mutedPushCategories: user.mutedPushCategories }
            : {}),
          ...(data.niaOnboarding !== undefined
            ? { niaOnboarding: user.niaOnboarding }
            : {}),
        },
        newState: data,
        metadata: { changedFields: Object.keys(data) },
      }),
    ]);
    return this.toProfile(updated);
  }

  // ─── email verification ─────────────────────────────────────────────────

  private hashCode(userId: string, code: string) {
    return crypto
      .createHash('sha256')
      .update(`${userId}:${code}`)
      .digest('hex');
  }

  /** Creates a code and emails it. False if the email couldn't be sent; the code is then withdrawn so a resend isn't held up by the cooldown. */
  private async issueVerificationCode(user: User): Promise<boolean> {
    const code = this.email.testMode
      ? TEST_MODE_CODE
      : crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');

    const [, record] = await this.prisma.$transaction([
      this.prisma.emailVerificationCode.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      }),
      this.prisma.emailVerificationCode.create({
        data: {
          userId: user.id,
          codeHash: this.hashCode(user.id, code),
          expiresAt: new Date(Date.now() + CODE_TTL_MS),
        },
      }),
    ]);

    try {
      await this.email.send({
        to: user.email,
        ...verificationCodeEmail({ firstName: user.firstName, code }),
      });
      this.logger.log(`verification: code sent user=${user.id}`);
      return true;
    } catch {
      // EmailService has logged why.
      await this.prisma.emailVerificationCode.delete({
        where: { id: record.id },
      });
      this.logger.warn(`verification: code not sent user=${user.id}`);
      return false;
    }
  }

  /**
   * Always reports success so the endpoint can't be used to find out which
   * emails have accounts. Quietly skips sending during the cooldown or past
   * the daily limit.
   */
  async resendVerification(rawEmail: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: rawEmail.toLowerCase() },
    });
    if (!user || user.emailVerified) return { success: true };

    const recent = await this.prisma.emailVerificationCode.findMany({
      where: {
        userId: user.id,
        createdAt: { gt: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    const inCooldown =
      recent[0] &&
      Date.now() - recent[0].createdAt.getTime() < CODE_RESEND_COOLDOWN_MS;
    if (inCooldown || recent.length >= CODE_MAX_PER_DAY) {
      this.logger.warn(
        `verification: resend skipped user=${user.id} reason=${inCooldown ? 'cooldown' : 'daily-limit'}`,
      );
      return { success: true };
    }

    await this.issueVerificationCode(user);
    return { success: true };
  }

  /**
   * Checks the code, marks the email verified (here and in Supabase), and
   * returns a one-time token the client exchanges for a session with
   * supabase.auth.verifyOtp — so the user is logged in straight away.
   */
  async verifyEmail(rawEmail: string, code: string) {
    const invalid = new BadRequestException(
      'That code is incorrect or has expired. Request a new one.',
    );

    const user = await this.prisma.user.findUnique({
      where: { email: rawEmail.toLowerCase() },
    });
    if (!user || user.emailVerified) throw invalid;

    const record = await this.prisma.emailVerificationCode.findFirst({
      where: { userId: user.id, usedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (
      !record ||
      record.expiresAt < new Date() ||
      record.attempts >= CODE_MAX_ATTEMPTS
    ) {
      throw invalid;
    }

    const expected = Buffer.from(record.codeHash, 'hex');
    const actual = Buffer.from(this.hashCode(user.id, code), 'hex');
    if (!crypto.timingSafeEqual(expected, actual)) {
      const attempts = record.attempts + 1;
      await this.prisma.emailVerificationCode.update({
        where: { id: record.id },
        data: {
          attempts,
          ...(attempts >= CODE_MAX_ATTEMPTS ? { usedAt: new Date() } : {}),
        },
      });
      this.logger.warn(
        `verification: wrong code user=${user.id} attempt=${attempts}/${CODE_MAX_ATTEMPTS}`,
      );
      throw invalid;
    }

    const admin = this.supabase.getClient().auth.admin;
    const { error: confirmError } = await admin.updateUserById(
      user.supabaseId,
      { email_confirm: true },
    );
    if (confirmError) {
      this.logger.error(
        `verification: Supabase confirm failed user=${user.id}: ${confirmError.message}`,
      );
      throw new InternalServerErrorException(
        'Could not verify your email. Please try again.',
      );
    }

    await this.prisma.$transaction([
      this.prisma.emailVerificationCode.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.user.update({
        where: { id: user.id },
        data: { emailVerified: true },
      }),
      this.events.outbox({
        action: 'EMAIL_VERIFIED',
        userId: user.id,
        entityType: 'USER',
        entityId: user.id,
        metadata: { reportedBy: 'SERVER' },
      }),
    ]);

    this.logger.log(`verification: email verified user=${user.id}`);

    // generateLink only builds the link; it doesn't send an email.
    const { data, error } = await admin.generateLink({
      type: 'magiclink',
      email: user.email,
    });
    if (error || !data.properties?.hashed_token) {
      this.logger.warn(
        `verification: no auto-login link user=${user.id}: ${error?.message ?? 'no token'}`,
      );
      // Verified, but no auto-login: the client sends them to log in instead.
      return { verified: true, tokenHash: null };
    }
    return { verified: true, tokenHash: data.properties.hashed_token };
  }

  // ─── password reset ─────────────────────────────────────────────────────

  async forgotPassword(rawEmail: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: rawEmail.toLowerCase() },
    });

    if (!user) {
      // Silent success — protects against user-enumeration attacks
      return { success: true };
    }

    // Invalidate any existing unused tokens for this user
    // One reset, two ways to use it: the link (web) or the code (app).
    const token = crypto.randomBytes(32).toString('hex');
    const code = this.email.testMode
      ? TEST_MODE_CODE
      : crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
    await this.prisma.$transaction([
      // Invalidate any existing unused tokens for this user
      this.prisma.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      }),
      this.prisma.passwordResetToken.create({
        data: {
          token,
          userId: user.id,
          codeHash: this.hashResetCode(user.id, code),
          expiresAt: new Date(Date.now() + 15 * 60 * 1000), // 15 minutes
        },
      }),
      // Never the token or the code.
      this.events.outbox({
        action: 'PASSWORD_RESET_REQUESTED',
        userId: user.id,
        entityType: 'USER',
        entityId: user.id,
        metadata: { reportedBy: 'SERVER' },
      }),
    ]);

    try {
      await this.email.send({
        to: user.email,
        ...passwordResetEmail({ firstName: user.firstName, token, code }),
      });
    } catch {
      // EmailService has logged why.
      throw new InternalServerErrorException('Failed to send reset email');
    }

    this.logger.log(`password-reset: link sent user=${user.id}`);
    return { success: true };
  }

  async resetPassword(token: string, newPassword: string) {
    const resetToken = await this.prisma.passwordResetToken.findUnique({
      where: { token },
      include: { user: true },
    });

    if (!resetToken) {
      throw new UnauthorizedException('Invalid or expired reset link.');
    }
    if (resetToken.usedAt) {
      throw new UnauthorizedException('This reset link has already been used.');
    }
    if (new Date() > resetToken.expiresAt) {
      throw new UnauthorizedException(
        'This reset link has expired. Please request a new one.',
      );
    }

    return this.completeReset(resetToken, newPassword);
  }

  /**
   * The app's way in: the 6-digit code from the reset email, with the email
   * address. Same 15 minutes as the link; 5 wrong codes burn the reset. Every
   * failure gets the same message, so it can't be used to learn who has an
   * account.
   */
  async resetPasswordWithCode(
    rawEmail: string,
    code: string,
    newPassword: string,
  ) {
    const invalid = new UnauthorizedException(
      'That code is incorrect or has expired. Request a new one.',
    );
    const user = await this.prisma.user.findUnique({
      where: { email: rawEmail.toLowerCase() },
    });
    if (!user || user.deletedAt) throw invalid;

    const resetToken = await this.prisma.passwordResetToken.findFirst({
      where: { userId: user.id, usedAt: null },
      orderBy: { createdAt: 'desc' },
      include: { user: true },
    });
    if (
      !resetToken?.codeHash ||
      resetToken.expiresAt < new Date() ||
      resetToken.attempts >= CODE_MAX_ATTEMPTS
    ) {
      throw invalid;
    }

    const expected = Buffer.from(resetToken.codeHash, 'hex');
    const actual = Buffer.from(this.hashResetCode(user.id, code), 'hex');
    if (!crypto.timingSafeEqual(expected, actual)) {
      const attempts = resetToken.attempts + 1;
      await this.prisma.passwordResetToken.update({
        where: { id: resetToken.id },
        data: {
          attempts,
          ...(attempts >= CODE_MAX_ATTEMPTS ? { usedAt: new Date() } : {}),
        },
      });
      this.logger.warn(
        `password-reset: wrong code user=${user.id} attempt=${attempts}/${CODE_MAX_ATTEMPTS}`,
      );
      throw invalid;
    }

    return this.completeReset(resetToken, newPassword);
  }

  /** A different prefix from email verification, so one kind of code can't stand in for the other. */
  private hashResetCode(userId: string, code: string) {
    return crypto
      .createHash('sha256')
      .update(`password-reset:${userId}:${code}`)
      .digest('hex');
  }

  /** Set the new password (in Supabase) and spend the reset. Shared by the link and the code. */
  private async completeReset(
    resetToken: { id: string; userId: string; user: User },
    newPassword: string,
  ) {
    // Using the emailed link proves they own the inbox, so this also verifies the email.
    const { error } = await this.supabase
      .getClient()
      .auth.admin.updateUserById(resetToken.user.supabaseId, {
        password: newPassword,
        email_confirm: true,
      });

    if (error) {
      this.logger.error(
        `password-reset: Supabase update failed user=${resetToken.userId}: ${error.message}`,
      );
      throw new InternalServerErrorException(
        'Failed to update password. Please try again.',
      );
    }

    await this.prisma.$transaction([
      this.prisma.passwordResetToken.update({
        where: { id: resetToken.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.user.update({
        where: { id: resetToken.userId },
        data: { emailVerified: true },
      }),
      this.events.outbox({
        action: 'PASSWORD_RESET_COMPLETED',
        userId: resetToken.userId,
        entityType: 'USER',
        entityId: resetToken.userId,
        metadata: { reportedBy: 'SERVER' },
      }),
    ]);

    this.logger.log(`password-reset: completed user=${resetToken.userId}`);
    return { success: true };
  }

  // ─── session sync ───────────────────────────────────────────────────────

  /**
   * Identity comes only from the verified access token, never the request body.
   * Supabase links a Google identity to an existing auth user with the same
   * verified email, so an existing account keeps its supabaseId; we never link
   * DB rows by email here.
   */
  async sync(supabaseUser: SupabaseUser, accessToken?: string) {
    const existing = await this.prisma.user.findUnique({
      where: { supabaseId: supabaseUser.id },
    });
    if (existing) {
      // AuthGuard already refuses deleted accounts; never revive one here.
      if (existing.deletedAt)
        throw new UnauthorizedException('Account not found');
      await this.recordSignIn(existing.id, supabaseUser, accessToken);
      return this.toProfile(existing);
    }

    const email = supabaseUser.email?.toLowerCase();
    if (!email || !supabaseUser.email_confirmed_at) {
      throw new UnauthorizedException('A verified email is required');
    }

    const emailTaken = await this.prisma.user.findUnique({ where: { email } });
    if (emailTaken) {
      throw new ConflictException('An account with this email already exists');
    }

    // What Google (via Supabase) puts in user_metadata; every field is optional.
    const meta = (supabaseUser.user_metadata ?? {}) as {
      full_name?: string;
      name?: string;
      given_name?: string;
      family_name?: string;
    };
    const names: string[] = (meta.full_name ?? meta.name ?? '')
      .split(' ')
      .filter(Boolean);
    const id = crypto.randomUUID();
    const provider = (
      supabaseUser.app_metadata?.provider ?? 'unknown'
    ).toUpperCase();
    let user: User;
    try {
      [user] = await this.prisma.$transaction([
        this.prisma.user.create({
          data: {
            id,
            supabaseId: supabaseUser.id,
            email,
            firstName: meta.given_name || names[0] || 'User',
            lastName: meta.family_name || names.slice(1).join(' '),
            phoneNumber: '',
            emailVerified: true,
            phoneVerified: false,
          },
        }),
        this.events.outbox({
          action: 'USER_REGISTERED',
          userId: id,
          entityType: 'USER',
          entityId: id,
          metadata: {
            authProvider: provider === 'EMAIL' ? 'EMAIL' : provider,
            reportedBy: 'SERVER',
          },
        }),
      ]);
    } catch (e) {
      // Two first syncs at once (a double-mounted page, two tabs): the other
      // one created the account a moment ago. Answer with that account.
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        const raced = await this.prisma.user.findUnique({
          where: { supabaseId: supabaseUser.id },
        });
        if (raced && !raced.deletedAt) {
          await this.recordSignIn(raced.id, supabaseUser, accessToken);
          return this.toProfile(raced);
        }
        throw new ConflictException(
          'An account with this email already exists',
        );
      }
      throw e;
    }
    this.logger.log(
      `sync: created user=${user.id} provider=${supabaseUser.app_metadata?.provider ?? 'unknown'}`,
    );
    await this.recordSignIn(user.id, supabaseUser, accessToken);
    return this.toProfile(user);
  }

  /**
   * USER_LOGGED_IN, once per real sign-in however often the apps sync (see
   * sign-in-event.ts). One insert that's ignored when the sign-in is already
   * recorded. A failure is logged and doesn't stop the sign-in.
   */
  private async recordSignIn(
    userId: string,
    supabaseUser: SupabaseUser,
    accessToken: string | undefined,
  ) {
    const event = signInEvent(userId, supabaseUser, accessToken);
    if (!event) return;
    await this.events
      .recordDurable(event)
      .catch((e: Error) =>
        this.logger.warn(
          `sync: sign-in event not saved user=${userId}: ${e.name}`,
        ),
      );
  }
}

import { UnauthorizedException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { User } from '@prisma/client';
import { captureLogs, closePrisma, makeServices, testPrisma } from './harness';

/** Password reset by link (web) and by the emailed code (app), on real Postgres. */
describe('Password reset on real Postgres', () => {
  const db = testPrisma();
  let s: ReturnType<typeof makeServices>;
  let user: User;
  let logs: ReturnType<typeof captureLogs>;

  beforeEach(async () => {
    logs = captureLogs();
    s = makeServices();
    const id = randomUUID();
    user = await db.user.create({
      data: {
        id,
        supabaseId: `sb-${id}`,
        firstName: 'Rae',
        lastName: 'Reset',
        email: `rae.${id.slice(0, 8)}@example.test`,
        phoneNumber: '555-0100',
        emailVerified: false,
      },
    });
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(async () => closePrisma());

  /** Ask for a reset; returns the link token and the code from the email. */
  async function requestReset() {
    await s.auth.forgotPassword(user.email.toUpperCase()); // any capitalisation
    const sent = (s.email.send.mock.calls as unknown[][]).at(-1)?.[0] as {
      to: string;
      text: string;
      html: string;
    };
    const code = /Enter this code instead: (\d{6})/.exec(sent.text)?.[1];
    const token = /reset-password\?token=([0-9a-f]{64})/.exec(sent.text)?.[1];
    if (!code || !token) throw new Error('reset email had no code or link');
    return { sent, code, token };
  }

  const latest = () =>
    db.passwordResetToken.findFirstOrThrow({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
    });
  const wrong = (code: string) => (code === '000000' ? '111111' : '000000');

  it("emails one reset with both a link and a code, storing only the code's hash", async () => {
    const { sent, code } = await requestReset();
    expect(sent.to).toBe(user.email);
    expect(sent.html).toContain(code);
    const row = await latest();
    expect(row.codeHash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.codeHash).not.toContain(code);
    expect(row.attempts).toBe(0);
    expect(row.expiresAt.getTime() - Date.now()).toBeGreaterThan(14 * 60_000);
    expect(JSON.stringify(logs.logged)).not.toContain(code);
  });

  it('the right code sets the new password, verifies the email, and spends the reset', async () => {
    const { code, token } = await requestReset();
    await expect(
      s.auth.resetPasswordWithCode(user.email, code, 'new-password-1'),
    ).resolves.toEqual({ success: true });

    expect(s.updateUserById).toHaveBeenCalledWith(user.supabaseId, {
      password: 'new-password-1',
      email_confirm: true,
    });
    expect((await latest()).usedAt).toBeInstanceOf(Date);
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: user.id } }))
        .emailVerified,
    ).toBe(true);
    // Spent for both ways in.
    await expect(
      s.auth.resetPasswordWithCode(user.email, code, 'again-password'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(s.auth.resetPassword(token, 'again-password')).rejects.toThrow(
      'already been used',
    );
  });

  it('a wrong code counts an attempt; the fifth burns the reset, even for the right code and the link', async () => {
    const { code, token } = await requestReset();
    for (let i = 1; i <= 5; i++) {
      await expect(
        s.auth.resetPasswordWithCode(user.email, wrong(code), 'new-password-1'),
      ).rejects.toThrow('That code is incorrect or has expired');
      expect((await latest()).attempts).toBe(i);
    }
    expect((await latest()).usedAt).toBeInstanceOf(Date);
    await expect(
      s.auth.resetPasswordWithCode(user.email, code, 'new-password-1'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(s.auth.resetPassword(token, 'new-password-1')).rejects.toThrow(
      'already been used',
    );
    expect(s.updateUserById).not.toHaveBeenCalled();
  });

  it('an expired code is refused', async () => {
    const { code } = await requestReset();
    await db.passwordResetToken.updateMany({
      where: { userId: user.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await expect(
      s.auth.resetPasswordWithCode(user.email, code, 'new-password-1'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(s.updateUserById).not.toHaveBeenCalled();
  });

  it('a new request makes the earlier code useless', async () => {
    const first = await requestReset();
    const second = await requestReset();
    if (first.code !== second.code) {
      await expect(
        s.auth.resetPasswordWithCode(user.email, first.code, 'new-password-1'),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    }
    await expect(
      s.auth.resetPasswordWithCode(user.email, second.code, 'new-password-1'),
    ).resolves.toEqual({ success: true });
  });

  it('unknown and deleted accounts get the same answer as a wrong code', async () => {
    const message = 'That code is incorrect or has expired. Request a new one.';
    await expect(
      s.auth.resetPasswordWithCode(
        'nobody@example.test',
        '123456',
        'new-password-1',
      ),
    ).rejects.toThrow(message);
    const { code } = await requestReset();
    // A finished deletion (not a pending one, which the deletion sweep would pick up).
    await db.user.update({
      where: { id: user.id },
      data: {
        deletedAt: new Date(),
        authDeletedAt: new Date(),
        supabaseId: `deleted:${user.id}`,
      },
    });
    await expect(
      s.auth.resetPasswordWithCode(user.email, code, 'new-password-1'),
    ).rejects.toThrow(message);
  });

  it('resets requested before codes existed still work by link, not by code', async () => {
    const token =
      randomUUID().replace(/-/g, '') + randomUUID().replace(/-/g, '');
    await db.passwordResetToken.create({
      data: {
        token,
        userId: user.id,
        expiresAt: new Date(Date.now() + 600_000),
      },
    });
    await expect(
      s.auth.resetPasswordWithCode(user.email, '123456', 'new-password-1'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(
      s.auth.resetPassword(token, 'new-password-1'),
    ).resolves.toEqual({ success: true });
  });

  it('forgot-password stays silent for an unknown email', async () => {
    await expect(s.auth.forgotPassword('nobody@example.test')).resolves.toEqual(
      { success: true },
    );
    expect(s.email.send).not.toHaveBeenCalled();
  });
});

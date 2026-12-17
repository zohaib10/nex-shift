import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { maskEmail } from '../common/mask';
import { TransactionsService } from '../transactions/transactions.service';

/** What a template in email/templates/ returns. */
export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

export interface EmailMessage extends EmailContent {
  to: string;
}

type Transport = 'resend' | 'ses' | 'smtp' | 'log';

/** Give up on a send after this long, rather than hanging the request. */
const SEND_TIMEOUT_MS = 15_000;

/**
 * EMAIL_TRANSPORT picks how email goes out:
 *   resend — Resend's HTTPS API (needs RESEND_API_KEY). Works where outbound
 *            SMTP ports are blocked (e.g. Render's free instances).
 *   ses    — Amazon SES (needs AWS_REGION + AWS credentials)
 *   smtp   — any SMTP server: Mailpit/MailHog locally, Resend SMTP, etc.
 *   log    — print to the console, send nothing (default)
 *
 * Every send is logged with the recipient masked; bodies (which can hold
 * codes and links) are never logged, except by the `log` transport locally.
 *
 * EMAIL_TEST_MODE=true only makes verification codes always 123456.
 * It's refused in production.
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly transport: Transport;
  private readonly ses?: SESv2Client;
  private readonly smtp?: nodemailer.Transporter;
  private readonly resendKey?: string;
  private readonly from: string;
  readonly testMode: boolean;

  constructor(
    config: ConfigService,
    private events: TransactionsService,
  ) {
    const isProduction = config.get('NODE_ENV') === 'production';
    this.testMode = config.get('EMAIL_TEST_MODE') === 'true';
    if (this.testMode && isProduction) {
      throw new Error(
        'EMAIL_TEST_MODE must not be enabled when NODE_ENV=production',
      );
    }

    this.from = config.get('EMAIL_FROM') ?? 'NexShift <no-reply@localhost>';
    const transport = config.get<string>('EMAIL_TRANSPORT') ?? 'log';
    this.transport = transport as Transport;

    if (this.transport === 'resend') {
      this.resendKey = config.get<string>('RESEND_API_KEY');
      if (!this.resendKey) {
        throw new Error('EMAIL_TRANSPORT=resend requires RESEND_API_KEY');
      }
    } else if (this.transport === 'ses') {
      const region = config.get<string>('AWS_REGION');
      if (!region) throw new Error('EMAIL_TRANSPORT=ses requires AWS_REGION');
      // Credentials come from the default AWS chain (env vars, profile, or role).
      this.ses = new SESv2Client({ region });
    } else if (this.transport === 'smtp') {
      const host = config.get<string>('SMTP_HOST');
      if (!host) throw new Error('EMAIL_TRANSPORT=smtp requires SMTP_HOST');
      const port = Number(config.get('SMTP_PORT') ?? 587);
      const user = config.get<string>('SMTP_USER');
      this.smtp = nodemailer.createTransport({
        host,
        port,
        secure: port === 465, // 465 = TLS from the start; 587/2587/1025 = plain or STARTTLS
        auth: user
          ? { user, pass: config.get<string>('SMTP_PASS') }
          : undefined,
        // Nodemailer waits up to 2 minutes by default; fail fast instead.
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: SEND_TIMEOUT_MS,
      });
    } else if (this.transport !== 'log') {
      throw new Error(
        `Unknown EMAIL_TRANSPORT "${transport}" (use resend, ses, smtp or log)`,
      );
    }

    if (
      isProduction &&
      (this.transport === 'log' || !config.get('EMAIL_FROM'))
    ) {
      throw new Error(
        'Production needs EMAIL_TRANSPORT=resend, ses or smtp, and EMAIL_FROM',
      );
    }

    this.logger.log(
      `Email transport: ${this.transport}${this.testMode ? ' (test mode: code is 123456)' : ''}`,
    );
  }

  /** Sends one email. Throws if it couldn't be sent (after logging why). */
  async send(message: EmailMessage): Promise<void> {
    const started = Date.now();
    const to = maskEmail(message.to);
    try {
      const id = await this.deliver(message);
      this.logger.log(
        `email sent to=${to} subject="${message.subject}" via=${this.transport}${id ? ` id=${id}` : ''} ms=${Date.now() - started}`,
      );
      // The provider accepted it; delivery to the inbox isn't known here.
      this.events.record({
        action: 'EMAIL_SENT',
        durationMs: Date.now() - started,
        metadata: {
          provider: this.transport,
          delivery: 'ACCEPTED_BY_PROVIDER',
        },
      });
    } catch (e) {
      this.logger.error(
        `email failed to=${to} subject="${message.subject}" via=${this.transport} ms=${Date.now() - started}: ${(e as Error).message}`,
      );
      this.events.record({
        action: 'EMAIL_SEND_FAILED',
        status: 'FAILURE',
        durationMs: Date.now() - started,
        errorCode: (e as Error).name.slice(0, 80),
        metadata: { provider: this.transport },
      });
      throw e;
    }
  }

  /** Hands the message to the transport; returns the provider's message id when there is one. */
  private async deliver(message: EmailMessage): Promise<string | undefined> {
    if (this.resendKey) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: this.from,
          to: [message.to],
          subject: message.subject,
          html: message.html,
          text: message.text,
        }),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      });
      const body = (await res.json().catch(() => ({}))) as {
        id?: string;
        message?: string;
      };
      if (!res.ok) {
        throw new Error(
          `Resend ${res.status}: ${body.message ?? res.statusText}`,
        );
      }
      return body.id;
    }

    if (this.smtp) {
      const info = (await this.smtp.sendMail({
        from: this.from,
        ...message,
      })) as { messageId?: string };
      return info.messageId;
    }

    if (this.ses) {
      const out = await this.ses.send(
        new SendEmailCommand({
          FromEmailAddress: this.from,
          Destination: { ToAddresses: [message.to] },
          Content: {
            Simple: {
              Subject: { Data: message.subject, Charset: 'UTF-8' },
              Body: {
                Html: { Data: message.html, Charset: 'UTF-8' },
                Text: { Data: message.text, Charset: 'UTF-8' },
              },
            },
          },
        }),
      );
      return out.MessageId;
    }

    // Local development only (refused in production): show the whole email.
    this.logger.log(
      `[email not sent] to=${message.to} subject="${message.subject}"\n${message.text}`,
    );
    return undefined;
  }
}

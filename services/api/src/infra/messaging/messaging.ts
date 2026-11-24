import { Global, Injectable, Module } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';
import { PinoLogger } from 'nestjs-pino';
import { AppConfig } from '../../config/app-config.js';

export const SMS_SENDER = Symbol('SMS_SENDER');
export const EMAIL_SENDER = Symbol('EMAIL_SENDER');

export interface SmsSender {
  readonly name: string;
  send(to: string, body: string): Promise<void>;
}

export interface EmailSender {
  readonly name: string;
  send(message: { to: string; subject: string; text: string }): Promise<void>;
}

export class MessagingError extends Error {
  constructor(
    readonly provider: string,
    message: string,
  ) {
    super(message);
    this.name = 'MessagingError';
  }
}

/** Masks a phone number for logs: +919876543210 → +91******3210. */
export function maskPhone(phone: string): string {
  return phone.length > 7 ? `${phone.slice(0, 3)}${'*'.repeat(phone.length - 7)}${phone.slice(-4)}` : '***';
}

export function maskEmail(email: string): string {
  const [user = '', domain = ''] = email.split('@');
  return `${user.slice(0, 1)}***@${domain}`;
}

/** Development: sends nothing and never logs the message (it may contain a code). */
@Injectable()
export class NoopSmsSender implements SmsSender {
  readonly name = 'noop';
  constructor(private readonly logger: PinoLogger) {
    this.logger.setContext('SMS');
  }
  async send(to: string): Promise<void> {
    this.logger.info({ to: maskPhone(to) }, 'SMS not sent (SMS_PROVIDER=noop)');
  }
}

/**
 * Twilio Programmable Messaging via its REST API.
 * India delivery requires DLT-registered sender IDs and templates configured on the Messaging Service.
 */
export class TwilioSmsSender implements SmsSender {
  readonly name = 'twilio';
  constructor(
    private readonly accountSid: string,
    private readonly authToken: string,
    private readonly messagingServiceSid: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async send(to: string, body: string): Promise<void> {
    const res = await this.fetchImpl(`https://api.twilio.com/2010-04-01/Accounts/${this.accountSid}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${this.accountSid}:${this.authToken}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ To: to, MessagingServiceSid: this.messagingServiceSid, Body: body }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { code?: number; message?: string };
      throw new MessagingError('twilio', `Twilio ${res.status}${err.code ? ` (code ${err.code})` : ''}`);
    }
  }
}

@Injectable()
export class NoopEmailSender implements EmailSender {
  readonly name = 'noop';
  constructor(private readonly logger: PinoLogger) {
    this.logger.setContext('Email');
  }
  async send(message: { to: string; subject: string }): Promise<void> {
    this.logger.info({ to: maskEmail(message.to), subject: message.subject }, 'Email not sent (EMAIL_PROVIDER=noop)');
  }
}

export class SmtpEmailSender implements EmailSender {
  readonly name = 'smtp';
  private readonly transport: Transporter;
  constructor(
    smtpUrl: string,
    private readonly from: string,
  ) {
    this.transport = nodemailer.createTransport(smtpUrl);
  }
  async send(message: { to: string; subject: string; text: string }): Promise<void> {
    try {
      await this.transport.sendMail({ from: this.from, ...message });
    } catch (err) {
      throw new MessagingError('smtp', (err as Error).message);
    }
  }
}

@Global()
@Module({
  providers: [
    NoopSmsSender,
    NoopEmailSender,
    {
      provide: SMS_SENDER,
      inject: [AppConfig, NoopSmsSender],
      useFactory: (config: AppConfig, noop: NoopSmsSender): SmsSender =>
        config.get('SMS_PROVIDER') === 'twilio'
          ? new TwilioSmsSender(
              config.get('TWILIO_ACCOUNT_SID')!,
              config.get('TWILIO_AUTH_TOKEN')!,
              config.get('TWILIO_MESSAGING_SERVICE_SID')!,
            )
          : noop,
    },
    {
      provide: EMAIL_SENDER,
      inject: [AppConfig, NoopEmailSender],
      useFactory: (config: AppConfig, noop: NoopEmailSender): EmailSender =>
        config.get('EMAIL_PROVIDER') === 'smtp' ? new SmtpEmailSender(config.get('SMTP_URL')!, config.get('EMAIL_FROM')) : noop,
    },
  ],
  exports: [SMS_SENDER, EMAIL_SENDER],
})
export class MessagingModule {}

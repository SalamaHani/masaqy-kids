import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { IDENTITY_CONFIG, type IdentityConfig } from '../config';
import type { RenderedMail } from './templates';

@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger(MailService.name);
  private transport!: Transporter;

  constructor(@Inject(IDENTITY_CONFIG) private readonly config: IdentityConfig) {}

  onModuleInit(): void {
    this.transport = createTransport({
      host: this.config.SMTP_HOST,
      port: this.config.SMTP_PORT,
      secure: this.config.SMTP_SECURE,
      auth: this.config.SMTP_USER
        ? { user: this.config.SMTP_USER, pass: this.config.SMTP_PASSWORD }
        : undefined,
    });
  }

  /**
   * Sends an email. Failures are logged and swallowed: the user can always use "resend",
   * and the API must not reveal whether an address exists by failing differently.
   */
  async send(to: string, mail: RenderedMail): Promise<boolean> {
    try {
      await this.transport.sendMail({ from: this.config.MAIL_FROM, to, ...mail });
      return true;
    } catch (err) {
      this.logger.error({ err, subject: mail.subject }, 'email send failed');
      return false;
    }
  }

  /** Builds a link into the web app, e.g. /ar/verify-email?token=... */
  link(locale: string, path: string, params: Record<string, string> = {}): string {
    const url = new URL(`/${locale === 'en' ? 'en' : 'ar'}${path}`, this.config.WEB_URL);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    return url.toString();
  }
}

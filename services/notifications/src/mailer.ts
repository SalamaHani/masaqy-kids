import { createTransport } from 'nodemailer';
import type { NotificationsConfig } from './config';
import type { RenderedMail } from './templates';

/** Sends one email; throws when the mail server refuses or cannot be reached. */
export interface Mailer {
  send(to: string, mail: RenderedMail): Promise<void>;
}

export const MAILER = Symbol('MAILER');

export function smtpMailer(config: NotificationsConfig): Mailer {
  const transport = createTransport({
    host: config.SMTP_HOST,
    port: config.SMTP_PORT,
    secure: config.SMTP_SECURE,
    auth: config.SMTP_USER ? { user: config.SMTP_USER, pass: config.SMTP_PASSWORD } : undefined,
  });
  return {
    send: async (to, mail) => {
      await transport.sendMail({ from: config.MAIL_FROM, to, ...mail });
    },
  };
}

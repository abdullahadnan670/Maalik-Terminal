import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { type Transporter } from 'nodemailer';

@Injectable()
export class SmtpMailerService {
  private readonly transporter: Transporter;
  private readonly from: string;

  constructor(config: ConfigService) {
    this.transporter = nodemailer.createTransport({
      host: config.getOrThrow<string>('MAILPIT_SMTP_HOST'),
      port: config.getOrThrow<number>('MAILPIT_SMTP_PORT'),
      secure: false,
    });
    this.from = config.getOrThrow<string>('MAILPIT_SMTP_FROM');
  }

  async sendText(to: string, subject: string, text: string): Promise<void> {
    await this.transporter.sendMail({ from: this.from, to, subject, text });
  }
}

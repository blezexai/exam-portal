import nodemailer from 'nodemailer';
import { env } from '../config/env';

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

class EmailService {
  private transporter: nodemailer.Transporter | null = null;

  private getTransporter(): nodemailer.Transporter | null {
    if (!env.email.enabled || !env.email.host) {
      return null;
    }
    if (!this.transporter) {
      this.transporter = nodemailer.createTransport({
        host: env.email.host,
        port: env.email.port,
        secure: env.email.secure,
        auth: env.email.user
          ? {
              user: env.email.user,
              pass: env.email.pass,
            }
          : undefined,
      });
    }
    return this.transporter;
  }

  async send(message: EmailMessage): Promise<{ sent: boolean; reason?: string }> {
    const transporter = this.getTransporter();
    if (!transporter) {
      return { sent: false, reason: 'Email delivery is disabled or not configured.' };
    }

    await transporter.sendMail({
      from: env.email.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });

    return { sent: true };
  }

  async sendExamResultEmail(params: {
    to: string;
    studentName: string;
    examTitle: string;
    resultCode: string;
    marksObtained: number;
    totalMarks: number;
    percentage: number;
    grade: string;
    passed: boolean;
  }): Promise<{ sent: boolean; reason?: string }> {
    const statusLabel = params.passed ? 'Passed' : 'Needs Improvement';
    const subject = `Examination Result: ${params.examTitle} (${params.resultCode})`;
    const text = [
      `Dear ${params.studentName},`,
      '',
      `Thank you for completing ${params.examTitle}.`,
      `Result ID: ${params.resultCode}`,
      `Score: ${params.marksObtained} / ${params.totalMarks} (${params.percentage}%)`,
      `Grade: ${params.grade}`,
      `Status: ${statusLabel}`,
    ].join('\n');

    const html = `
      <div style="font-family: sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px;">
        <h2 style="margin-top: 0; color: #0f172a;">Examination Result Summary</h2>
        <p>Thank you, <strong>${params.studentName}</strong>, for completing <strong>${params.examTitle}</strong>.</p>
        <table style="width: 100%; border-collapse: collapse; margin: 16px 0;">
          <tr><td style="padding: 8px 0; color: #64748b;">Result ID</td><td style="padding: 8px 0; font-weight: 600;">${params.resultCode}</td></tr>
          <tr><td style="padding: 8px 0; color: #64748b;">Score</td><td style="padding: 8px 0; font-weight: 600;">${params.marksObtained} / ${params.totalMarks} (${params.percentage}%)</td></tr>
          <tr><td style="padding: 8px 0; color: #64748b;">Grade</td><td style="padding: 8px 0; font-weight: 600;">${params.grade}</td></tr>
          <tr><td style="padding: 8px 0; color: #64748b;">Status</td><td style="padding: 8px 0; font-weight: 600;">${statusLabel}</td></tr>
        </table>
      </div>
    `;

    return this.send({ to: params.to, subject, text, html });
  }
}

export const emailService = new EmailService();

import crypto from 'crypto';
import nodemailer from 'nodemailer';
import { memoryStore } from '../db/datastore.js';
import { config } from '../config/index.js';
import { AuditService } from './audit.service.js';

export class NotificationService {
  private static transporter: nodemailer.Transporter | null = null;

  private static getTransporter(): nodemailer.Transporter {
    if (!this.transporter) {
      this.transporter = nodemailer.createTransport({
        host: config.SMTP_HOST,
        port: config.SMTP_PORT,
        secure: config.SMTP_SECURE,
        auth: {
          user: config.SMTP_USER,
          pass: config.SMTP_PASS
        }
      });
    }
    return this.transporter;
  }

  /**
   * Dispatches an email notification safely without blocking core application flows
   */
  public static async sendEmail(params: {
    to: string;
    subject: string;
    text: string;
    html?: string;
  }): Promise<{ success: boolean; error?: string }> {
    try {
      // In development or test mode without valid live SMTP credentials, log delivery
      if (process.env.NODE_ENV === 'test' || config.SMTP_PASS === 'placeholder_smtp_pass' || config.SMTP_PASS === 'placeholder_smtp_password') {
        const notif = {
          id: crypto.randomUUID(),
          recipient: params.to,
          subject: params.subject,
          bodyText: params.text,
          status: 'SENT_MOCK',
          createdAt: new Date()
        };
        memoryStore.notifications.set(notif.id, notif);
        return { success: true };
      }

      const info = await this.getTransporter().sendMail({
        from: `"${config.SMTP_FROM_NAME}" <${config.SMTP_FROM_EMAIL}>`,
        to: params.to,
        subject: params.subject,
        text: params.text,
        html: params.html
      });

      await AuditService.log({
        userId: null,
        role: 'SYSTEM',
        action: 'EMAIL_DISPATCHED',
        targetType: 'Email',
        targetId: params.to,
        metadata: { subject: params.subject, messageId: info.messageId }
      });

      return { success: true };
    } catch (err: any) {
      // Never block assessment workflows when SMTP fails
      console.warn(`[NotificationService] Email delivery failed to ${params.to}:`, err.message);
      return { success: false, error: err.message };
    }
  }

  /**
   * Notifies client of new assignment
   */
  public static async notifyNewAssignment(clientEmail: string, testName: string, dueDate?: Date): Promise<void> {
    const dueStr = dueDate ? `\nPlease complete your assessment before: ${dueDate.toDateString()}` : '';
    await this.sendEmail({
      to: clientEmail,
      subject: `New Psychological Assessment Assigned: ${testName}`,
      text: `Hello,\n\nYou have been assigned a new assessment: "${testName}".${dueStr}\n\nPlease log in to your NAPOLI portal to begin.\n\nBest regards,\nNAPOLI Assessment Team`
    });
  }

  /**
   * Sends assessment completion confirmation
   */
  public static async notifyCompletion(clientEmail: string, testName: string): Promise<void> {
    await this.sendEmail({
      to: clientEmail,
      subject: `Assessment Completed: ${testName}`,
      text: `Hello,\n\nYour responses for "${testName}" have been safely submitted and sealed.\n\nThank you,\nNAPOLI Assessment Team`
    });
  }
}

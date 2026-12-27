import PDFDocument from 'pdfkit';
import { memoryStore } from '../db/datastore.js';
import { PostgresSync } from '../db/postgres-sync.js';
import { NotFoundError, ForbiddenError } from '../common/errors.js';
import { PolicyService } from './policy.service.js';
import { AuditService } from './audit.service.js';
import { UserRole } from '../common/types.js';

export class ReportService {
  /**
   * Generates a controlled, formatted clinical evaluation PDF document
   */
  public static async generatePdfReport(
    actor: { id: string; role: UserRole },
    attemptId: string
  ): Promise<{ buffer: Buffer; reportNumber: string; fileName: string }> {
    const attempt = memoryStore.assessmentAttempts.get(attemptId);
    if (!attempt) throw new NotFoundError('Assessment attempt not found');

    // Access authorization check
    if (actor.role === UserRole.CLIENT) {
      const access = PolicyService.canClientAccessResult(actor.id, attemptId, 'DOWNLOAD');
      if (!access.allowed) {
        throw new ForbiddenError(access.reason || 'You do not have permission to download this report');
      }
    }

    const testVersion = memoryStore.testVersions.get(attempt.testVersionId);
    const client = memoryStore.users.get(attempt.clientId);
    const record = memoryStore.scoringRecords.get(attemptId);
    const reportMeta = Array.from(memoryStore.resultReports.values()).find(r => r.attemptId === attemptId);

    const reportNumber = reportMeta?.reportNumber || `RPT-${new Date().getFullYear()}-001`;
    const fileName = `${reportNumber}.pdf`;

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 50, size: 'A4' });
      const buffers: Buffer[] = [];

      doc.on('data', chunk => buffers.push(chunk));
      doc.on('end', async () => {
        const finalBuffer = Buffer.concat(buffers);

        if (reportMeta) {
          reportMeta.downloadCount += 1;
          await PostgresSync.saveResultReport(reportMeta);
        }

        await AuditService.log({
          userId: actor.id,
          role: actor.role,
          action: 'REPORT_PDF_DOWNLOAD',
          targetType: 'ResultReport',
          targetId: reportNumber,
          metadata: { attemptId, reportNumber }
        });

        resolve({ buffer: finalBuffer, reportNumber, fileName });
      });
      doc.on('error', err => reject(err));

      // PDF Content Design: Calm, professional, clinical formatting
      // Header
      doc.fontSize(20).fillColor('#1E293B').text('NAPOLI ASSESSMENT REPORT', { align: 'center' });
      doc.fontSize(10).fillColor('#64748B').text(`CONFIDENTIAL PSYCHOLOGICAL EVALUATION DOCUMENT`, { align: 'center' });
      doc.moveDown(1.5);

      // Metadata Box
      doc.rect(50, doc.y, 495, 95).fillAndStroke('#F8FAFC', '#CBD5E1');
      const boxY = doc.y + 10;
      doc.fontSize(10).fillColor('#334155');
      doc.text(`Report Number: ${reportNumber}`, 65, boxY);
      doc.text(`Test Name: ${testVersion?.schemaJson.test.name.en || 'Psychological Test'}`, 65, boxY + 15);
      doc.text(`Test Code & Version: ${testVersion?.schemaJson.test.code} (v${testVersion?.versionString})`, 65, boxY + 30);
      doc.text(`Assessment Date: ${attempt.submittedAt ? attempt.submittedAt.toISOString().slice(0, 10) : 'N/A'}`, 65, boxY + 45);
      doc.text(`Client Identifier: ${client?.id ? client.id.slice(0, 8) : 'ANONYMOUS'}`, 65, boxY + 60);

      doc.text(`Evaluation Status: ${attempt.scoringStatus}`, 320, boxY);
      doc.text(`Generated Date: ${new Date().toISOString().slice(0, 10)}`, 320, boxY + 15);
      doc.text(`Reviewer: ${record?.approvedById ? 'Authorized Licensed Specialist' : 'Pending Review'}`, 320, boxY + 30);
      doc.moveDown(5);

      // Section: Scores and Subscales
      doc.fontSize(14).fillColor('#0F172A').text('Evaluated Scales & Quantitative Indices', { underline: true });
      doc.moveDown(0.5);

      const autoScores = record?.autoScoresJson || {};
      if (Object.keys(autoScores).length === 0) {
        doc.fontSize(10).fillColor('#64748B').text('No quantitative scales configured for this instrument.');
      } else {
        for (const [key, scale] of Object.entries(autoScores) as [string, any][]) {
          const scaleTitle = scale.scaleName?.en || key;
          doc.font('Helvetica-Bold').fontSize(11).fillColor('#1E293B').text(`Scale: ${scaleTitle}`);
          doc.font('Helvetica').fontSize(10).fillColor('#475569');
          doc.text(`• Raw Score: ${scale.rawScore} (Items evaluated: ${scale.itemCount})`);
          if (scale.tScore !== undefined) {
            doc.text(`• Standard T-Score: ${scale.tScore} | Percentile: ${scale.percentile}%`);
          }
          if (scale.interpretation) {
            doc.text(`• Clinical Severity: ${scale.interpretation.severity} (${scale.interpretation.label?.en || ''})`);
          }
          doc.moveDown(0.5);
        }
      }

      // Section: Professional Clinical Notes (if available and authorized)
      if (record?.clinicalNotes && actor.role !== UserRole.CLIENT) {
        doc.moveDown();
        doc.fontSize(14).fillColor('#0F172A').text('Evaluator Clinical Observations', { underline: true });
        doc.moveDown(0.5);
        doc.fontSize(10).fillColor('#334155').text(record.clinicalNotes);
      }

      // Footer disclaimer & ISO traceability notice
      doc.moveDown(3);
      doc.fontSize(8).fillColor('#94A3B8').text(
        'This assessment report contains sensitive personal diagnostic material. ' +
          'Tamper-evident verification hash: ' + (reportMeta?.fileHash || 'N/A') + '. ' +
          'Governed under ISO/IEC 27001 Information Security Controls.',
        { align: 'center' }
      );

      doc.end();
    });
  }
}

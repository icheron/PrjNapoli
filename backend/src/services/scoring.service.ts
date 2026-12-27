import crypto from 'crypto';
import { memoryStore } from '../db/datastore.js';
import { PostgresSync } from '../db/postgres-sync.js';
import { ScoringWorkflowStatus, ScoringType, UserRole } from '../common/types.js';
import { BadRequestError, NotFoundError, ForbiddenError } from '../common/errors.js';
import { AuditService } from './audit.service.js';

export interface ComputedScaleResult {
  scaleId: string;
  scaleName: any;
  rawScore: number;
  itemCount: number;
  zScore?: number;
  tScore?: number;
  percentile?: number;
  interpretation?: {
    severity: string;
    label: any;
  };
}

export class ScoringService {
  /**
   * Automatically executes deterministic scoring calculations when an assessment is submitted
   */
  public static async processSubmission(attemptId: string): Promise<void> {
    const attempt = memoryStore.assessmentAttempts.get(attemptId);
    if (!attempt) return;

    const testVersion = memoryStore.testVersions.get(attempt.testVersionId);
    if (!testVersion) return;

    // Check if scoring definition exists for this test version
    const scoringDef = memoryStore.scoringDefinitions.get(testVersion.id);

    // Retrieve answers
    const answersMap: Record<string, any> = {};
    for (const ans of memoryStore.assessmentAnswers.values()) {
      if (ans.attemptId === attemptId) {
        answersMap[ans.questionId] = ans.answerValue;
      }
    }

    let autoScores: Record<string, ComputedScaleResult> = {};

    if (scoringDef && scoringDef.rulesJson?.scales) {
      autoScores = this.calculateScales(scoringDef.rulesJson.scales, answersMap, testVersion.schemaJson);
    } else {
      // Default generic item weighting aggregation if no custom scale definition is attached
      autoScores = this.calculateGenericItemScores(testVersion.schemaJson, answersMap);
    }

    // Upsert ScoringRecord
    let scoringRecord = memoryStore.scoringRecords.get(attemptId);
    if (!scoringRecord) {
      scoringRecord = {
        id: crypto.randomUUID(),
        attemptId,
        scorerId: null,
        autoScoresJson: autoScores,
        manualScoresJson: null,
        finalScoresJson: null,
        clinicalNotes: null,
        isApproved: false,
        approvedById: null,
        approvedAt: null,
        completedAt: null
      };
      memoryStore.scoringRecords.set(attemptId, scoringRecord);
    } else {
      scoringRecord.autoScoresJson = autoScores;
    }

    // If scoring is purely AUTOMATIC and does NOT require approval, finalize immediately
    if (scoringDef?.scoringType === ScoringType.AUTOMATIC && !scoringDef?.requiresApproval) {
      attempt.scoringStatus = ScoringWorkflowStatus.DONE;
      scoringRecord.finalScoresJson = autoScores;
      scoringRecord.completedAt = new Date();
      await PostgresSync.saveScoringRecord(scoringRecord);
      await PostgresSync.saveAttempt(attempt);
      const report = this.generateResultReport(attemptId, scoringRecord.id, null);
      await PostgresSync.saveResultReport(report);
    } else {
      attempt.scoringStatus = ScoringWorkflowStatus.PENDING_SCORING;
      await PostgresSync.saveScoringRecord(scoringRecord);
      await PostgresSync.saveAttempt(attempt);
    }

    await AuditService.log({
      userId: null,
      role: 'SYSTEM',
      action: 'SCORING_AUTO_CALCULATE',
      targetType: 'ScoringRecord',
      targetId: scoringRecord.id,
      metadata: { attemptId, scaleCount: Object.keys(autoScores).length }
    });
  }

  /**
   * Calculates deterministic psychological scales from answers and norm tables
   */
  public static calculateScales(
    scales: any[],
    answers: Record<string, any>,
    schema: any
  ): Record<string, ComputedScaleResult> {
    const results: Record<string, ComputedScaleResult> = {};

    for (const scale of scales) {
      let rawSum = 0;
      let answeredCount = 0;

      for (const qId of scale.item_ids || []) {
        const val = answers[qId];
        if (val === undefined || val === null) continue;

        let numVal = typeof val === 'number' ? val : parseFloat(val);
        if (isNaN(numVal)) {
          // If option-based, try to match numeric_weight from option
          numVal = this.findOptionWeight(schema, qId, val);
        }

        // Apply reverse scoring if designated
        if (scale.reverse_scored_items?.includes(qId)) {
          const maxScaleVal = scale.item_max_value || 3;
          numVal = maxScaleVal - numVal;
        }

        // Apply item weight
        const weight = scale.weights?.[qId] ?? 1.0;
        rawSum += numVal * weight;
        answeredCount += 1;
      }

      const scaleResult: ComputedScaleResult = {
        scaleId: scale.id,
        scaleName: scale.name,
        rawScore: Math.round(rawSum * 100) / 100,
        itemCount: answeredCount
      };

      // Map to Norm Tables if available
      if (scale.norm_tables && scale.norm_tables.length > 0) {
        const norm = scale.norm_tables[0];
        if (norm.mean !== undefined && norm.standard_deviation) {
          const z = (rawSum - norm.mean) / norm.standard_deviation;
          scaleResult.zScore = Math.round(z * 100) / 100;
          scaleResult.tScore = Math.round((50 + 10 * z) * 10) / 10;
          scaleResult.percentile = Math.round(this.normalCumulativeDistribution(z) * 1000) / 10;

          // Find interpretation band
          if (norm.bands) {
            for (const band of norm.bands) {
              if (scaleResult.tScore >= band.min_t && scaleResult.tScore <= band.max_t) {
                scaleResult.interpretation = {
                  severity: band.severity,
                  label: band.label
                };
                break;
              }
            }
          }
        }
      }

      results[scale.id] = scaleResult;
    }

    return results;
  }

  /**
   * Scoring Professional opens an assessment for review -> status transitions to STARTED
   */
  public static async startScoring(
    scorer: { id: string; role: UserRole },
    attemptId: string
  ): Promise<{ scoringStatus: ScoringWorkflowStatus }> {
    if (scorer.role !== UserRole.SCORING_PROFESSIONAL && scorer.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenError('Only licensed Scoring Professionals can evaluate assessments');
    }

    const attempt = memoryStore.assessmentAttempts.get(attemptId);
    if (!attempt) throw new NotFoundError('Assessment attempt not found');

    if (attempt.assessmentStatus !== 'COMPLETED') {
      throw new BadRequestError('Cannot score an incomplete assessment');
    }

    let record = memoryStore.scoringRecords.get(attemptId);
    if (!record) {
      await this.processSubmission(attemptId);
      record = memoryStore.scoringRecords.get(attemptId);
    }

    record.scorerId = scorer.id;
    attempt.scoringStatus = ScoringWorkflowStatus.STARTED;
    await PostgresSync.saveScoringRecord(record);
    await PostgresSync.saveAttempt(attempt);

    await AuditService.log({
      userId: scorer.id,
      role: scorer.role,
      action: 'SCORING_START',
      targetType: 'ScoringRecord',
      targetId: record.id
    });

    return { scoringStatus: attempt.scoringStatus };
  }

  /**
   * Scoring professional updates qualitative scores, notes, and saves progress
   */
  public static async saveScoringProgress(
    scorer: { id: string; role: UserRole },
    attemptId: string,
    data: { manualScores?: any; clinicalNotes?: string }
  ): Promise<void> {
    const attempt = memoryStore.assessmentAttempts.get(attemptId);
    if (!attempt) throw new NotFoundError('Assessment attempt not found');

    const record = memoryStore.scoringRecords.get(attemptId);
    if (!record) throw new NotFoundError('Scoring record not found');

    if (data.manualScores !== undefined) record.manualScoresJson = data.manualScores;
    if (data.clinicalNotes !== undefined) record.clinicalNotes = data.clinicalNotes;

    attempt.scoringStatus = ScoringWorkflowStatus.IN_PROGRESS;
    await PostgresSync.saveScoringRecord(record);
    await PostgresSync.saveAttempt(attempt);

    await AuditService.log({
      userId: scorer.id,
      role: scorer.role,
      action: 'SCORING_UPDATE_PROGRESS',
      targetType: 'ScoringRecord',
      targetId: record.id
    });
  }

  /**
   * Completes scoring evaluation and marks status as DONE (or submits for supervisor sign-off)
   */
  public static async completeScoring(
    scorer: { id: string; role: UserRole },
    attemptId: string,
    approvalRequired = false
  ): Promise<{ scoringStatus: ScoringWorkflowStatus; reportNumber?: string }> {
    const attempt = memoryStore.assessmentAttempts.get(attemptId);
    if (!attempt) throw new NotFoundError('Assessment attempt not found');

    const record = memoryStore.scoringRecords.get(attemptId);
    if (!record) throw new NotFoundError('Scoring record not found');

    // Aggregate final scores
    record.finalScoresJson = {
      auto: record.autoScoresJson,
      manual: record.manualScoresJson,
      evaluatedAt: new Date(),
      evaluatorId: scorer.id
    };

    if (approvalRequired) {
      attempt.scoringStatus = ScoringWorkflowStatus.IN_PROGRESS;
      record.isApproved = false;
    } else {
      attempt.scoringStatus = ScoringWorkflowStatus.DONE;
      record.isApproved = true;
      record.approvedById = scorer.id;
      record.approvedAt = new Date();
      record.completedAt = new Date();
    }

    await PostgresSync.saveScoringRecord(record);
    await PostgresSync.saveAttempt(attempt);

    const report = this.generateResultReport(attemptId, record.id, scorer.id);
    await PostgresSync.saveResultReport(report);

    await AuditService.log({
      userId: scorer.id,
      role: scorer.role,
      action: 'SCORING_COMPLETE',
      targetType: 'ScoringRecord',
      targetId: record.id,
      metadata: { status: attempt.scoringStatus, reportNumber: report.reportNumber }
    });

    return { scoringStatus: attempt.scoringStatus, reportNumber: report.reportNumber };
  }

  /**
   * Generates a formal ResultReport reference with unique numbering and SHA-256 verification hash
   */
  public static generateResultReport(attemptId: string, scoringRecordId: string, generatedById: string | null): any {
    const existing = Array.from(memoryStore.resultReports.values()).find(r => r.attemptId === attemptId);
    if (existing) return existing;

    const reportSeq = Math.floor(100000 + Math.random() * 900000);
    const reportNumber = `RPT-${new Date().getFullYear()}-${reportSeq}`;
    const fileHash = crypto.createHash('sha256').update(`${reportNumber}:${attemptId}:${new Date().toISOString()}`).digest('hex');

    const report = {
      id: crypto.randomUUID(),
      reportNumber,
      scoringRecordId,
      attemptId,
      generatedById: generatedById || null,
      filePath: `/secure_vault/reports/${reportNumber}.pdf`,
      fileHash,
      downloadCount: 0,
      createdAt: new Date()
    };

    memoryStore.resultReports.set(report.id, report);
    return report;
  }

  private static calculateGenericItemScores(schema: any, answers: Record<string, any>): Record<string, ComputedScaleResult> {
    let totalScore = 0;
    let count = 0;

    for (const section of schema.sections || []) {
      for (const q of section.questions || []) {
        const val = answers[q.id];
        if (val !== undefined && val !== null) {
          const num = typeof val === 'number' ? val : this.findOptionWeight(schema, q.id, val);
          totalScore += num;
          count += 1;
        }
      }
    }

    return {
      TOTAL_SCORE: {
        scaleId: 'TOTAL_SCORE',
        scaleName: { en: 'Total General Score', nl: 'Totale Algemene Score', pap: 'Skor Total General', es: 'Puntuación Total General' },
        rawScore: totalScore,
        itemCount: count
      }
    };
  }

  private static findOptionWeight(schema: any, questionId: string, value: any): number {
    for (const s of schema.sections || []) {
      for (const q of s.questions || []) {
        if (q.id === questionId && q.options) {
          const opt = q.options.find((o: any) => o.value === value || String(o.value) === String(value));
          if (opt && opt.numeric_weight !== undefined) {
            return opt.numeric_weight;
          }
        }
      }
    }
    return 0;
  }

  /**
   * Approximation of normal cumulative distribution function (CDF)
   */
  private static normalCumulativeDistribution(z: number): number {
    const t = 1.0 / (1.0 + 0.2316419 * Math.abs(z));
    const d = 0.3989422804014327 * Math.exp((-z * z) / 2);
    let p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
    if (z > 0) p = 1.0 - p;
    return Math.max(0, Math.min(1, p));
  }
}

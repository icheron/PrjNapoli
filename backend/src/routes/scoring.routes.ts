import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { ScoringService } from '../services/scoring.service.js';
import { AnalyticsService } from '../services/analytics.service.js';
import { ReportService } from '../services/report.service.js';
import { memoryStore } from '../db/datastore.js';
import { authMiddleware, AuthenticatedRequest } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import { UserRole } from '../common/types.js';

const router = Router();
router.use(authMiddleware);

// GET /api/v1/scoring/queue
router.get('/queue', requireRoles(UserRole.SCORING_PROFESSIONAL, UserRole.SUPER_ADMIN), (req: AuthenticatedRequest, res: Response) => {
  const queue = AnalyticsService.getScoringQueue(req.user.id);
  res.json({ success: true, data: { queue } });
});

// GET /api/v1/scoring/:attemptId
router.get('/:attemptId', requireRoles(UserRole.SCORING_PROFESSIONAL, UserRole.SUPER_ADMIN), (req: AuthenticatedRequest, res: Response) => {
  const attempt = memoryStore.assessmentAttempts.get(req.params.attemptId);
  const testVersion = attempt ? memoryStore.testVersions.get(attempt.testVersionId) : null;
  const record = memoryStore.scoringRecords.get(req.params.attemptId);
  const client = attempt ? memoryStore.users.get(attempt.clientId) : null;

  const answersMap: Record<string, any> = {};
  for (const ans of memoryStore.assessmentAnswers.values()) {
    if (ans.attemptId === req.params.attemptId) {
      answersMap[ans.questionId] = ans.answerValue;
    }
  }

  res.json({
    success: true,
    data: {
      attempt,
      clientIdentifier: client?.username || client?.id.slice(0, 8),
      testSchema: testVersion?.schemaJson,
      submittedAnswers: answersMap,
      scoringRecord: record
    }
  });
});

// POST /api/v1/scoring/:attemptId/start
router.post('/:attemptId/start', requireRoles(UserRole.SCORING_PROFESSIONAL, UserRole.SUPER_ADMIN), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const result = await ScoringService.startScoring({ id: req.user.id, role: req.user.role }, req.params.attemptId);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/scoring/:attemptId/progress
router.put('/:attemptId/progress', requireRoles(UserRole.SCORING_PROFESSIONAL, UserRole.SUPER_ADMIN), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const schema = z.object({
      manualScores: z.any().optional(),
      clinicalNotes: z.string().optional()
    });

    const parsed = schema.parse(req.body);
    await ScoringService.saveScoringProgress(
      { id: req.user.id, role: req.user.role },
      req.params.attemptId,
      parsed
    );

    res.json({ success: true, message: 'Scoring progress saved' });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/scoring/:attemptId/complete
router.post('/:attemptId/complete', requireRoles(UserRole.SCORING_PROFESSIONAL, UserRole.SUPER_ADMIN), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const schema = z.object({
      approvalRequired: z.boolean().default(false)
    });

    const parsed = schema.parse(req.body);
    const result = await ScoringService.completeScoring(
      { id: req.user.id, role: req.user.role },
      req.params.attemptId,
      parsed.approvalRequired
    );

    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/scoring/:attemptId/report.pdf
router.get('/:attemptId/report.pdf', requireRoles(UserRole.SCORING_PROFESSIONAL, UserRole.SUPER_ADMIN), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { buffer, fileName } = await ReportService.generatePdfReport(
      { id: req.user.id, role: req.user.role },
      req.params.attemptId
    );

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
});

export default router;

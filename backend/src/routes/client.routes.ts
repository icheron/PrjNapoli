import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AssessmentRunnerService } from '../services/assessment-runner.service.js';
import { ReportService } from '../services/report.service.js';
import { authMiddleware, AuthenticatedRequest } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import { UserRole } from '../common/types.js';

const router = Router();
router.use(authMiddleware);

// GET /api/v1/client/assessments
router.get('/assessments', requireRoles(UserRole.CLIENT), (req: AuthenticatedRequest, res: Response) => {
  const assessments = AssessmentRunnerService.getClientAssessments(req.user.id);
  res.json({ success: true, data: { assessments } });
});

// GET /api/v1/client/assessments/:attemptId
router.get('/assessments/:attemptId', requireRoles(UserRole.CLIENT), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const data = AssessmentRunnerService.loadAssessment(req.user.id, req.params.attemptId);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/client/assessments/:attemptId/answers (Autosave)
router.put('/assessments/:attemptId/answers', requireRoles(UserRole.CLIENT), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const schema = z.object({
      answers: z.record(z.any()),
      pageState: z
        .object({
          currentSectionIndex: z.number().int().optional(),
          currentPageIndex: z.number().int().optional()
        })
        .optional()
    });

    const parsed = schema.parse(req.body);
    const result = await AssessmentRunnerService.autosaveAnswers(
      req.user.id,
      req.params.attemptId,
      parsed.answers,
      parsed.pageState
    );

    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/client/assessments/:attemptId/submit (Final Submission)
router.post('/assessments/:attemptId/submit', requireRoles(UserRole.CLIENT), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const result = await AssessmentRunnerService.submitAssessment(
      req.user.id,
      req.params.attemptId,
      req.ip
    );

    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/client/assessments/:attemptId/report.pdf
router.get('/assessments/:attemptId/report.pdf', requireRoles(UserRole.CLIENT), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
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

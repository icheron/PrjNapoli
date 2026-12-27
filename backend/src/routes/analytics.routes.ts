import { Router, Response } from 'express';
import { AnalyticsService } from '../services/analytics.service.js';
import { authMiddleware, AuthenticatedRequest } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import { UserRole } from '../common/types.js';

const router = Router();
router.use(authMiddleware);

// GET /api/v1/analytics/overview
router.get('/overview', requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN), (req: AuthenticatedRequest, res: Response) => {
  const data = AnalyticsService.getGlobalOverview();
  res.json({ success: true, data });
});

export default router;

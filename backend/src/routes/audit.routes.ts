import { Router, Response } from 'express';
import { AuditService } from '../services/audit.service.js';
import { authMiddleware, AuthenticatedRequest } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import { UserRole } from '../common/types.js';

const router = Router();
router.use(authMiddleware);

// GET /api/v1/audit/events
router.get('/events', requireRoles(UserRole.SUPER_ADMIN), (req: AuthenticatedRequest, res: Response) => {
  const userId = req.query.userId as string | undefined;
  const role = req.query.role as string | undefined;
  const action = req.query.action as string | undefined;
  const targetType = req.query.targetType as string | undefined;

  const result = AuditService.query({ userId, role, action, targetType });
  res.json({ success: true, data: result });
});

// GET /api/v1/audit/verify
router.get('/verify', requireRoles(UserRole.SUPER_ADMIN), (req: AuthenticatedRequest, res: Response) => {
  const verification = AuditService.verifyIntegrity();
  res.json({ success: true, data: verification });
});

export default router;

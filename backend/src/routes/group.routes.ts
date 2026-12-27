import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { GroupService } from '../services/group.service.js';
import { authMiddleware, AuthenticatedRequest } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import { UserRole } from '../common/types.js';

const router = Router();
router.use(authMiddleware);

// GET /api/v1/admin/groups
router.get('/', requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN), (req: AuthenticatedRequest, res: Response) => {
  const groups = GroupService.listGroups();
  res.json({ success: true, data: { groups } });
});

// POST /api/v1/admin/groups
router.post('/', requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const schema = z.object({
      code: z.string().min(2),
      name: z.string().min(2),
      description: z.string().optional()
    });

    const parsed = schema.parse(req.body);
    const group = await GroupService.createGroup({ id: req.user.id, role: req.user.role }, parsed);
    res.status(201).json({ success: true, data: { group } });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/admin/groups/:id
router.get('/:id', requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const details = GroupService.getGroupDetails(req.params.id);
    res.json({ success: true, data: { group: details } });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/v1/admin/groups/:id/status
router.patch('/:id/status', requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const schema = z.object({
      isActive: z.boolean()
    });
    const parsed = schema.parse(req.body);
    const updated = await GroupService.setGroupStatus(
      { id: req.user.id, role: req.user.role },
      req.params.id,
      parsed.isActive
    );
    res.json({ success: true, data: { group: updated } });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/admin/groups/:id/members
router.post('/:id/members', requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const schema = z.object({
      userId: z.string().uuid()
    });
    const parsed = schema.parse(req.body);
    await GroupService.addMember({ id: req.user.id, role: req.user.role }, req.params.id, parsed.userId);
    res.json({ success: true, message: 'Member added to group successfully' });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/v1/admin/groups/:id/members/:userId
router.delete('/:id/members/:userId', requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    await GroupService.removeMember({ id: req.user.id, role: req.user.role }, req.params.id, req.params.userId);
    res.json({ success: true, message: 'Member removed from group' });
  } catch (err) {
    next(err);
  }
});

export default router;

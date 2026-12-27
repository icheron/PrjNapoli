import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { UserService } from '../services/user.service.js';
import { authMiddleware, AuthenticatedRequest } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import { UserRole, UserStatus } from '../common/types.js';

const router = Router();

router.use(authMiddleware);

// GET /api/v1/admin/users
router.get('/', requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN), (req: AuthenticatedRequest, res: Response) => {
  const role = req.query.role as UserRole | undefined;
  const status = req.query.status as UserStatus | undefined;
  const search = req.query.search as string | undefined;

  const result = UserService.listUsers({ role, status, search });
  res.json({ success: true, data: result });
});

// POST /api/v1/admin/users
router.post('/', requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const schema = z.object({
      username: z.string().optional(),
      email: z.string().email().optional(),
      password: z.string().min(10).optional(),
      role: z.nativeEnum(UserRole),
      firstName: z.string().min(1),
      lastName: z.string().min(1),
      preferredLanguage: z.enum(['en', 'nl', 'pap', 'es']).optional()
    });

    const parsed = schema.parse(req.body);
    const user = await UserService.createUser(
      { id: req.user.id, role: req.user.role },
      parsed
    );

    const { passwordHash, activationToken, passwordResetToken, ...safeUser } = user;
    res.status(201).json({ success: true, data: { user: safeUser } });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/v1/admin/users/:id/status
router.patch('/:id/status', requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const schema = z.object({
      status: z.nativeEnum(UserStatus)
    });

    const parsed = schema.parse(req.body);
    const updated = await UserService.setUserStatus(
      { id: req.user.id, role: req.user.role },
      req.params.id,
      parsed.status
    );

    const { passwordHash, activationToken, passwordResetToken, ...safeUser } = updated;
    res.json({ success: true, data: { user: safeUser } });
  } catch (err) {
    next(err);
  }
});

export default router;

import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AssignmentService } from '../services/assignment.service.js';
import { memoryStore } from '../db/datastore.js';
import { authMiddleware, AuthenticatedRequest } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import { UserRole, AssignmentPriority } from '../common/types.js';

const router = Router();
router.use(authMiddleware);

// GET /api/v1/assignments
router.get('/', requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN), (req: AuthenticatedRequest, res: Response) => {
  const assignments = Array.from(memoryStore.testAssignments.values()).map(a => {
    const client = memoryStore.users.get(a.clientId);
    const version = memoryStore.testVersions.get(a.testVersionId);
    const group = a.groupId ? memoryStore.groups.get(a.groupId) : null;
    const attempt = Array.from(memoryStore.assessmentAttempts.values()).find(att => att.assignmentId === a.id);

    return {
      id: a.id,
      clientId: a.clientId,
      clientName: client ? `${client.firstName} ${client.lastName}` : 'Unknown',
      clientUsername: client?.username,
      testCode: version?.schemaJson.test.code,
      testName: version?.schemaJson.test.name,
      testVersion: version?.versionString,
      groupName: group?.name,
      priority: a.priority,
      status: a.status,
      assessmentStatus: attempt?.assessmentStatus,
      scoringStatus: attempt?.scoringStatus,
      dueDate: a.dueDate,
      assignedAt: a.assignedAt
    };
  });

  res.json({ success: true, data: { assignments } });
});

// POST /api/v1/assignments (Individual)
router.post('/', requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const schema = z.object({
      clientId: z.string().uuid(),
      testVersionId: z.string().uuid(),
      dueDate: z.string().datetime().optional().transform(s => s ? new Date(s) : undefined),
      priority: z.nativeEnum(AssignmentPriority).optional()
    });

    const parsed = schema.parse(req.body);
    const assignment = await AssignmentService.assignToClient(
      { id: req.user.id, role: req.user.role },
      parsed
    );

    res.status(201).json({ success: true, data: { assignment } });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/assignments/group (Entire Group)
router.post('/group', requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const schema = z.object({
      groupId: z.string().uuid(),
      testVersionId: z.string().uuid(),
      dueDate: z.string().datetime().optional().transform(s => s ? new Date(s) : undefined),
      priority: z.nativeEnum(AssignmentPriority).optional()
    });

    const parsed = schema.parse(req.body);
    const result = await AssignmentService.assignToGroup(
      { id: req.user.id, role: req.user.role },
      parsed
    );

    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/v1/assignments/:id/cancel
router.patch('/:id/cancel', requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    await AssignmentService.cancelAssignment({ id: req.user.id, role: req.user.role }, req.params.id);
    res.json({ success: true, message: 'Assignment cancelled successfully' });
  } catch (err) {
    next(err);
  }
});

export default router;

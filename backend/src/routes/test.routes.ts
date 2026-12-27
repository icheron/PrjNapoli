import { Router, Response, NextFunction } from 'express';
import { TestEngineService } from '../services/test-engine.service.js';
import { memoryStore } from '../db/datastore.js';
import { authMiddleware, AuthenticatedRequest } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import { UserRole } from '../common/types.js';

const router = Router();
router.use(authMiddleware);

// GET /api/v1/tests
router.get('/', requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN), (req: AuthenticatedRequest, res: Response) => {
  const versions = Array.from(memoryStore.testVersions.values()).map(v => {
    const testHeader = memoryStore.testDefinitions.get(v.testDefinitionId);
    return {
      versionId: v.id,
      testCode: testHeader?.code,
      testName: v.schemaJson.test.name,
      category: testHeader?.category,
      version: v.versionString,
      status: v.status,
      isImmutable: v.isImmutable,
      supportedLanguages: v.supportedLanguages,
      createdAt: v.createdAt,
      publishedAt: v.publishedAt
    };
  });
  res.json({ success: true, data: { tests: versions } });
});

// POST /api/v1/tests/validate
router.post('/validate', requireRoles(UserRole.SUPER_ADMIN, UserRole.ADMIN), (req: AuthenticatedRequest, res: Response) => {
  const result = TestEngineService.validateDefinition(req.body);
  res.json({ success: result.valid, errors: result.errors, definition: result.definition });
});

// POST /api/v1/tests/import
router.post('/import', requireRoles(UserRole.SUPER_ADMIN), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const result = await TestEngineService.importTestDefinition(
      { id: req.user.id, role: req.user.role },
      req.body
    );
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/tests/:versionId/publish
router.post('/:versionId/publish', requireRoles(UserRole.SUPER_ADMIN), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const published = await TestEngineService.publishTestVersion(
      { id: req.user.id, role: req.user.role },
      req.params.versionId
    );
    res.json({ success: true, data: { version: published } });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/tests/:versionId/retire
router.post('/:versionId/retire', requireRoles(UserRole.SUPER_ADMIN), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const retired = await TestEngineService.retireTestVersion(
      { id: req.user.id, role: req.user.role },
      req.params.versionId
    );
    res.json({ success: true, data: { version: retired } });
  } catch (err) {
    next(err);
  }
});

export default router;

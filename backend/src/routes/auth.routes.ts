import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AuthService } from '../services/auth.service.js';
import { authMiddleware, AuthenticatedRequest } from '../middleware/auth.middleware.js';

const router = Router();

// POST /api/v1/auth/activate
router.post('/activate', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const schema = z.object({
      token: z.string().min(1),
      newPassword: z.string().min(10),
      firstName: z.string().optional(),
      lastName: z.string().optional()
    });

    const parsed = schema.parse(req.body);
    const result = await AuthService.activateAccount(parsed);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/auth/login
router.post('/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const schema = z.object({
      credential: z.string().min(1),
      password: z.string().min(1)
    });

    const parsed = schema.parse(req.body);
    const result = await AuthService.login({
      credential: parsed.credential,
      password: parsed.password,
      ipAddress: req.ip,
      userAgent: req.get('user-agent')
    });

    if (result.sessionToken) {
      // Set secure HTTP-only cookie
      res.cookie('napoli_session', result.sessionToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 24 * 60 * 60 * 1000 // 24 hours
      });
    }

    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/auth/2fa/verify
router.post('/2fa/verify', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const schema = z.object({
      temp2faToken: z.string().min(1),
      totpCode: z.string().length(6)
    });

    const parsed = schema.parse(req.body);
    const result = await AuthService.verify2faAndCompleteLogin({
      temp2faToken: parsed.temp2faToken,
      totpCode: parsed.totpCode,
      ipAddress: req.ip,
      userAgent: req.get('user-agent')
    });

    res.cookie('napoli_session', result.sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 24 * 60 * 60 * 1000
    });

    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/auth/me
router.get('/me', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  const { passwordHash, activationToken, passwordResetToken, ...safeUser } = req.user;
  res.json({ success: true, data: { user: safeUser } });
});

// POST /api/v1/auth/logout
router.post('/logout', authMiddleware, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const token = req.cookies?.napoli_session || req.headers.authorization?.split(' ')[1];
    if (token) {
      await AuthService.revokeSession(token, req.user.id);
    }
    res.clearCookie('napoli_session');
    res.json({ success: true, message: 'Logged out successfully' });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/auth/logout-all
router.post('/logout-all', authMiddleware, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    await AuthService.revokeAllUserSessions(req.user.id);
    res.clearCookie('napoli_session');
    res.json({ success: true, message: 'All active sessions revoked successfully' });
  } catch (err) {
    next(err);
  }
});

export default router;

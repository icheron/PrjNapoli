import { Request, Response, NextFunction } from 'express';
import { AuthService } from '../services/auth.service.js';
import { UnauthorizedError } from '../common/errors.js';
import { UserRole } from '../common/types.js';

export interface AuthenticatedRequest extends Request {
  user?: any;
  session?: any;
}

export function authMiddleware(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    let token: string | undefined;

    // 1. Check HTTP-only cookie
    if (req.cookies && req.cookies.napoli_session) {
      token = req.cookies.napoli_session;
    }

    // 2. Fallback to Authorization Header: Bearer <token>
    if (!token && req.headers.authorization) {
      const parts = req.headers.authorization.split(' ');
      if (parts.length === 2 && parts[0] === 'Bearer') {
        token = parts[1];
      }
    }

    if (!token) {
      throw new UnauthorizedError('Authentication session missing');
    }

    const { user, session } = AuthService.validateSession(token);
    req.user = user;
    req.session = session;
    next();
  } catch (err) {
    next(err);
  }
}

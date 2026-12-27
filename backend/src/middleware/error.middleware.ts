import { Request, Response, NextFunction } from 'express';
import { AppError } from '../common/errors.js';
import { ZodError } from 'zod';

export function errorHandler(err: any, req: Request, res: Response, next: NextFunction) {
  const correlationId = (req.headers['x-correlation-id'] as string) || 'none';

  if (err instanceof AppError || typeof err?.statusCode === 'number') {
    return res.status(err.statusCode || 400).json({
      success: false,
      error: {
        code: err.code || 'BAD_REQUEST',
        message: err.message,
        details: err.details,
        correlationId
      }
    });
  }

  if (err instanceof ZodError) {
    return res.status(422).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid input payload',
        details: err.errors.map(e => ({ path: e.path.join('.'), message: e.message })),
        correlationId
      }
    });
  }

  // Unhandled error: log internally with correlation ID, mask for client
  console.error(`[UnhandledError][${correlationId}]`, err);

  return res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: err?.message || 'An unexpected internal error occurred. Please contact system support with correlation ID.',
      correlationId
    }
  });
}

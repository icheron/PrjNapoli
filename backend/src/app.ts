import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { config } from './config/index.js';
import { errorHandler } from './middleware/error.middleware.js';
import { PostgresSync } from './db/postgres-sync.js';

import authRoutes from './routes/auth.routes.js';
import userRoutes from './routes/user.routes.js';
import groupRoutes from './routes/group.routes.js';
import testRoutes from './routes/test.routes.js';
import assignmentRoutes from './routes/assignment.routes.js';
import clientRoutes from './routes/client.routes.js';
import scoringRoutes from './routes/scoring.routes.js';
import auditRoutes from './routes/audit.routes.js';
import analyticsRoutes from './routes/analytics.routes.js';

export function createApp() {
  const app = express();

  // Security Headers via Helmet
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'https:']
        }
      },
      crossOriginEmbedderPolicy: false
    })
  );

  // CORS Configuration
  app.use(
    cors({
      origin: [config.CLIENT_ORIGIN, `http://${config.APP_DOMAIN}`, `https://${config.APP_DOMAIN}`],
      credentials: true
    })
  );

  // Rate Limiting on Authentication endpoints to prevent brute-force attacks
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // limit each IP to 100 requests per windowMs
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, error: { code: 'RATE_LIMIT_EXCEEDED', message: 'Too many requests, please try again later.' } }
  });

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));
  app.use(cookieParser(config.SESSION_SECRET));

  // Health check
  app.get('/health', (req, res) => {
    res.json({
      status: 'UP',
      database: PostgresSync.getMode(),
      timestamp: new Date().toISOString(),
      service: 'NAPOLI Backend API',
      version: '1.0.0'
    });
  });

  // Versioned API Routes (/api/v1)
  app.use('/api/v1/auth', authLimiter, authRoutes);
  app.use('/api/v1/admin/users', userRoutes);
  app.use('/api/v1/admin/groups', groupRoutes);
  app.use('/api/v1/tests', testRoutes);
  app.use('/api/v1/assignments', assignmentRoutes);
  app.use('/api/v1/client', clientRoutes);
  app.use('/api/v1/scoring', scoringRoutes);
  app.use('/api/v1/audit', auditRoutes);
  app.use('/api/v1/analytics', analyticsRoutes);

  // Global Centralized Error Handler
  app.use(errorHandler);

  return app;
}

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import mongoose from 'mongoose';
import env from './config/env.js';
import { isRealEmailConfigured } from './config/mail.js';
import { apiLimiter } from './middleware/rateLimiter.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { handleStripeWebhook } from './controllers/paymentController.js';
import authRoutes from './routes/authRoutes.js';
import inventoryRoutes from './routes/inventoryRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import { getPublicReviews } from './controllers/orderController.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: env.clientOrigins,
      credentials: true,
    })
  );

  // Raw-body Stripe webhook MUST be mounted BEFORE express.json() and rate limiters
  app.post(
    '/api/payments/webhook',
    express.raw({ type: 'application/json', limit: '256kb' }),
    handleStripeWebhook
  );

  app.use(express.json({ limit: '100kb' }));
  app.use('/api', apiLimiter);

  app.get('/api/health', (_req, res) => {
    const dbConnected = mongoose.connection.readyState === 1;
    const realMailConfigured = isRealEmailConfigured();
    const passwordResetEnabled =
      env.nodeEnv !== 'production' || realMailConfigured;

    res.status(dbConnected ? 200 : 503).json({
      success: dbConnected,
      store: 'MOJO Pizza - 2X Toppings',
      db: dbConnected ? 'connected' : 'disconnected',
      capabilities: {
        passwordResetEnabled,
        autoVerifyWhenNoMail: Boolean(
          env.nodeEnv === 'production' &&
          !realMailConfigured &&
          env.autoVerifyWhenNoMail
        ),
      },
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/inventory', inventoryRoutes);
  app.get('/api/reviews', getPublicReviews);
  app.use('/api/orders', orderRoutes);
  app.use('/api/payments', paymentRoutes);
  app.use('/api/admin', adminRoutes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

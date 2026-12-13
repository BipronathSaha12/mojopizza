import { Router } from 'express';
import {
  markPaymentFailed,
  simulateDevPayment,
  verifyPayment,
} from '../controllers/paymentController.js';
import { protect } from '../middleware/authMiddleware.js';
import { requireRole } from '../middleware/roleMiddleware.js';
import { validateBody } from '../validators/authValidator.js';
import {
  devSimulatePaymentSchema,
  markFailedPaymentSchema,
  verifyPaymentSchema,
} from '../validators/orderValidator.js';

const router = Router();

// Note: POST /api/payments/webhook is mounted before express.json() in app.js
router.post(
  '/verify',
  protect,
  requireRole('user'),
  validateBody(verifyPaymentSchema),
  verifyPayment
);

router.post(
  '/mark-failed',
  protect,
  requireRole('user'),
  validateBody(markFailedPaymentSchema),
  markPaymentFailed
);

router.post(
  '/dev-simulate',
  protect,
  requireRole('user'),
  validateBody(devSimulatePaymentSchema),
  simulateDevPayment
);

export default router;

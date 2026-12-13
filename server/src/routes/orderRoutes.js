import { Router } from 'express';
import {
  createCheckout,
  getMyOrders,
  getOrderById,
  submitOrderReview,
} from '../controllers/orderController.js';
import { protect } from '../middleware/authMiddleware.js';
import { requireRole } from '../middleware/roleMiddleware.js';
import { checkoutLimiter } from '../middleware/rateLimiter.js';
import { validateBody } from '../validators/authValidator.js';
import {
  createCheckoutSchema,
  submitReviewSchema,
} from '../validators/orderValidator.js';

const router = Router();

router.use(protect, requireRole('user'));

router.post(
  '/create-checkout',
  checkoutLimiter,
  validateBody(createCheckoutSchema),
  createCheckout
);
router.get('/my-orders', getMyOrders);
router.get('/:id', getOrderById);
router.post('/:id/review', validateBody(submitReviewSchema), submitOrderReview);

export default router;

import { Router } from 'express';
import {
  approveOrder,
  getAdminInventory,
  getAdminOrders,
  updateInventoryItem,
  updateOrderStatus,
} from '../controllers/adminController.js';
import { protect } from '../middleware/authMiddleware.js';
import { requireRole } from '../middleware/roleMiddleware.js';
import { validateBody } from '../validators/authValidator.js';
import {
  updateInventorySchema,
  updateOrderStatusSchema,
} from '../validators/adminValidator.js';

const router = Router();

router.use(protect, requireRole('admin'));

router.get('/inventory', getAdminInventory);
router.patch(
  '/inventory/:id',
  validateBody(updateInventorySchema),
  updateInventoryItem
);
router.get('/orders', getAdminOrders);
router.patch('/orders/:id/approve', approveOrder);
router.patch(
  '/orders/:id/status',
  validateBody(updateOrderStatusSchema),
  updateOrderStatus
);

export default router;

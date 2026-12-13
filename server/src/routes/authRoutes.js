import { Router } from 'express';
import {
  adminLogin,
  forgotPassword,
  getMe,
  login,
  register,
  resendVerification,
  resetPassword,
  verifyEmail,
} from '../controllers/authController.js';
import { protect } from '../middleware/authMiddleware.js';
import { authLimiter } from '../middleware/rateLimiter.js';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  validateBody,
} from '../validators/authValidator.js';

const router = Router();

router.post('/register', authLimiter, validateBody(registerSchema), register);
router.post(
  '/resend-verification',
  authLimiter,
  validateBody(resendVerificationSchema),
  resendVerification
);
router.get('/verify/:token', verifyEmail);
router.post('/login', authLimiter, validateBody(loginSchema), login);
router.post('/admin/login', authLimiter, validateBody(loginSchema), adminLogin);
router.post(
  '/forgot-password',
  authLimiter,
  validateBody(forgotPasswordSchema),
  forgotPassword
);
router.post(
  '/reset-password/:token',
  authLimiter,
  validateBody(resetPasswordSchema),
  resetPassword
);
router.get('/me', protect, getMe);

export default router;

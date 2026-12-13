import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { verifyAuthToken } from '../utils/tokenUtils.js';

export const protect = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    throw new AppError('Authentication required.', 401);
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new AppError('Authentication required.', 401);
  }

  let decoded;
  try {
    decoded = verifyAuthToken(token);
  } catch {
    throw new AppError('Invalid or expired session token.', 401);
  }

  const user = await User.findById(decoded.sub).select('-password');
  if (!user) {
    throw new AppError('Account associated with this token no longer exists.', 401);
  }

  if (!user.isVerified) {
    throw new AppError('Email verification required.', 403);
  }

  req.user = {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone,
  };
  next();
});

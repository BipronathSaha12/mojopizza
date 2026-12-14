import env from '../config/env.js';
import { isRealEmailConfigured } from '../config/mail.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';
import {
  generateVerificationToken,
  hashToken,
  signAuthToken,
} from '../utils/tokenUtils.js';
import {
  sendPasswordResetEmail,
  sendVerificationEmail,
} from '../services/emailService.js';

function sanitizeUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    phone: user.phone || '',
    role: user.role,
    isVerified: user.isVerified,
  };
}

function isAutoVerifyActive() {
  return (
    env.nodeEnv === 'production' &&
    !isRealEmailConfigured() &&
    env.autoVerifyWhenNoMail
  );
}

export const register = asyncHandler(async (req, res) => {
  const { name, email, password, phone } = req.validatedBody;

  const existing = await User.findOne({ email });
  if (existing) {
    throw new AppError('An account with this email already exists.', 409);
  }

  const realMailActive = isRealEmailConfigured();
  const shouldAutoVerify = isAutoVerifyActive();

  if (env.nodeEnv === 'production' && !realMailActive && !shouldAutoVerify) {
    throw new AppError(
      'Email verification service is not configured on the server yet. Please configure RESEND_API_KEY or SMTP credentials.',
      503
    );
  }

  if (shouldAutoVerify) {
    const user = await User.create({
      name,
      email,
      password,
      phone,
      role: 'user',
      isVerified: true,
    });

    return res.status(201).json({
      success: true,
      message: 'Account created and activated! You can sign in immediately.',
      data: {
        user: sanitizeUser(user),
        autoVerified: true,
        delivery: { transport: 'auto_verified' },
      },
    });
  }

  const { rawToken, tokenHash, expiresAt } = generateVerificationToken(
    24 * 60 * 60 * 1000
  );

  // Security: role is hardcoded to 'user' — never accept role from request body
  const user = await User.create({
    name,
    email,
    password,
    phone,
    role: 'user',
    isVerified: false,
    verificationTokenHash: tokenHash,
    verificationTokenExpires: expiresAt,
    lastVerificationEmailSentAt: new Date(),
  });

  let delivery;
  try {
    delivery = await sendVerificationEmail({
      to: user.email,
      name: user.name,
      rawToken,
    });
  } catch (err) {
    // Roll back un-emailed user so they are not locked out with 409 on retry
    await User.deleteOne({ _id: user._id });
    throw new AppError(
      `Failed to send verification email: ${err.message}. Check server mail configuration.`,
      502
    );
  }

  const isDevMockMail = !realMailActive && env.nodeEnv === 'development';
  const isRealDelivered =
    delivery.transport === 'smtp' ||
    delivery.transport === 'resend' ||
    delivery.transport === 'brevo';

  return res.status(201).json({
    success: true,
    message: isRealDelivered
      ? `Verification link sent to ${user.email}. Please check your inbox (and spam folder).`
      : 'Account created in local dev mode. Use the Ethereal preview link or console log to verify.',
    data: {
      user: sanitizeUser(user),
      autoVerified: false,
      delivery: {
        transport: delivery.transport,
        ...(isDevMockMail && delivery.previewUrl
          ? { previewUrl: delivery.previewUrl }
          : {}),
      },
    },
  });
});

export const resendVerification = asyncHandler(async (req, res) => {
  const { email } = req.validatedBody;
  const user = await User.findOne({ email }).select(
    '+lastVerificationEmailSentAt'
  );

  if (!user) {
    return res.status(200).json({
      success: true,
      message:
        'If an unverified account with that email exists, a new verification link has been sent.',
    });
  }

  if (user.isVerified) {
    throw new AppError('This email is already verified. Please sign in.', 400);
  }

  const cooldownMs = Math.max(0, env.emailCooldownSeconds) * 1000;
  if (
    cooldownMs > 0 &&
    user.lastVerificationEmailSentAt &&
    Date.now() - user.lastVerificationEmailSentAt.getTime() < cooldownMs
  ) {
    const waitSec = Math.ceil(
      (cooldownMs - (Date.now() - user.lastVerificationEmailSentAt.getTime())) /
        1000
    );
    throw new AppError(
      `Please wait ${waitSec}s before requesting another verification email.`,
      429
    );
  }

  if (env.nodeEnv === 'production' && !isRealEmailConfigured()) {
    if (isAutoVerifyActive()) {
      user.isVerified = true;
      user.verificationTokenHash = undefined;
      user.verificationTokenExpires = undefined;
      await user.save();
      return res.status(200).json({
        success: true,
        message: 'Your account has been activated! You can sign in now.',
        data: { autoVerified: true, delivery: { transport: 'auto_verified' } },
      });
    }
    throw new AppError(
      'Email verification service is not configured on the server yet. Please configure RESEND_API_KEY or SMTP credentials.',
      503
    );
  }

  const { rawToken, tokenHash, expiresAt } = generateVerificationToken(
    24 * 60 * 60 * 1000
  );
  const previousCooldown = user.lastVerificationEmailSentAt;
  user.verificationTokenHash = tokenHash;
  user.verificationTokenExpires = expiresAt;
  user.lastVerificationEmailSentAt = new Date();
  await user.save();

  let delivery;
  try {
    delivery = await sendVerificationEmail({
      to: user.email,
      name: user.name,
      rawToken,
    });
  } catch (err) {
    user.lastVerificationEmailSentAt = previousCooldown;
    await user.save();
    throw new AppError(
      `Failed to send verification email: ${err.message}. Check server mail configuration.`,
      502
    );
  }

  const isDevMockMail = !isRealEmailConfigured() && env.nodeEnv === 'development';
  const isRealDelivered =
    delivery.transport === 'smtp' ||
    delivery.transport === 'resend' ||
    delivery.transport === 'brevo';

  return res.status(200).json({
    success: true,
    message: isRealDelivered
      ? `A fresh verification link was sent to ${user.email}.`
      : 'Generated new verification email in local dev mode.',
    data: {
      delivery: {
        transport: delivery.transport,
        ...(isDevMockMail && delivery.previewUrl
          ? { previewUrl: delivery.previewUrl }
          : {}),
      },
    },
  });
});

export const verifyEmail = asyncHandler(async (req, res) => {
  const { token } = req.params;
  if (!token || token.length < 16) {
    throw new AppError('Invalid verification token.', 400);
  }

  const tokenHash = hashToken(token);
  const user = await User.findOne({
    verificationTokenHash: tokenHash,
    verificationTokenExpires: { $gt: new Date() },
  });

  if (!user) {
    throw new AppError('Verification link is invalid or has expired.', 400);
  }

  user.isVerified = true;
  user.verificationTokenHash = undefined;
  user.verificationTokenExpires = undefined;
  await user.save();

  res.status(200).json({
    success: true,
    message: 'Email verified successfully. You can now sign in.',
  });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.validatedBody;

  const user = await User.findOne({ email }).select('+password');
  if (!user) {
    throw new AppError('Invalid email or password.', 401);
  }

  const passwordMatch = await user.comparePassword(password);
  if (!passwordMatch) {
    throw new AppError('Invalid email or password.', 401);
  }

  if (!user.isVerified) {
    if (isAutoVerifyActive()) {
      user.isVerified = true;
      user.verificationTokenHash = undefined;
      user.verificationTokenExpires = undefined;
      await user.save();
    } else {
      throw new AppError(
        'Please verify your email address before signing in.',
        403
      );
    }
  }

  const token = signAuthToken(user);

  res.status(200).json({
    success: true,
    message: 'Signed in successfully.',
    data: {
      token,
      user: sanitizeUser(user),
    },
  });
});

export const adminLogin = asyncHandler(async (req, res) => {
  const { email, password } = req.validatedBody;

  const user = await User.findOne({ email }).select('+password');
  if (!user) {
    throw new AppError('Invalid email or password.', 401);
  }

  const passwordMatch = await user.comparePassword(password);
  if (!passwordMatch) {
    throw new AppError('Invalid email or password.', 401);
  }

  if (user.role !== 'admin') {
    throw new AppError('Access denied. Admin privileges required.', 403);
  }

  if (!user.isVerified) {
    throw new AppError('Admin account is not verified.', 403);
  }

  const token = signAuthToken(user);

  res.status(200).json({
    success: true,
    message: 'Admin signed in successfully.',
    data: {
      token,
      user: sanitizeUser(user),
    },
  });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  if (env.nodeEnv === 'production' && !isRealEmailConfigured()) {
    throw new AppError(
      env.autoVerifyWhenNoMail
        ? 'Password reset emails are unavailable because no custom-domain mail provider is configured.'
        : 'Password reset email service is not configured on the server yet.',
      503
    );
  }

  const { email } = req.validatedBody;
  const user = await User.findOne({ email }).select(
    '+lastPasswordResetEmailSentAt'
  );
  const isDevMockMail = !isRealEmailConfigured() && env.nodeEnv === 'development';
  const cooldownMs = Math.max(0, env.emailCooldownSeconds) * 1000;

  let delivery = null;
  let throttled = false;

  if (user) {
    const withinCooldown =
      cooldownMs > 0 &&
      user.lastPasswordResetEmailSentAt &&
      Date.now() - user.lastPasswordResetEmailSentAt.getTime() < cooldownMs;

    if (withinCooldown) {
      throttled = true;
    } else {
      const { rawToken, tokenHash, expiresAt } = generateVerificationToken(
        30 * 60 * 1000
      );
      const previousCooldown = user.lastPasswordResetEmailSentAt;
      user.resetPasswordTokenHash = tokenHash;
      user.resetPasswordExpires = expiresAt;
      user.lastPasswordResetEmailSentAt = new Date();
      await user.save();

      try {
        delivery = await sendPasswordResetEmail({
          to: user.email,
          name: user.name,
          rawToken,
        });
      } catch (err) {
        user.lastPasswordResetEmailSentAt = previousCooldown;
        await user.save();
        throw new AppError(
          `Failed to send password reset email: ${err.message}. Check mail settings in server/.env.`,
          502
        );
      }
    }
  }

  // Generic response prevents email enumeration when real email is active
  res.status(200).json({
    success: true,
    message:
      'If an account with that email exists, a password reset link has been sent.',
    data: {
      smtpConfigured: isRealEmailConfigured(),
      ...(isDevMockMail && throttled ? { throttled: true } : {}),
      ...(isDevMockMail && delivery
        ? {
            delivery: {
              transport: delivery.transport,
              ...(delivery.previewUrl ? { previewUrl: delivery.previewUrl } : {}),
            },
          }
        : {}),
    },
  });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { token } = req.params;
  const { password } = req.validatedBody;

  if (!token || token.length < 16) {
    throw new AppError('Invalid password reset token.', 400);
  }

  const tokenHash = hashToken(token);
  const user = await User.findOne({
    resetPasswordTokenHash: tokenHash,
    resetPasswordExpires: { $gt: new Date() },
  }).select('+password');

  if (!user) {
    throw new AppError('Password reset link is invalid or has expired.', 400);
  }

  user.password = password;
  user.resetPasswordTokenHash = undefined;
  user.resetPasswordExpires = undefined;
  await user.save();

  res.status(200).json({
    success: true,
    message: 'Password updated successfully. You may now sign in.',
  });
});

export const getMe = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    data: {
      user: req.user,
    },
  });
});

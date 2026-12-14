import env from '../config/env.js';
import AppError from '../utils/AppError.js';

export function notFound(req, res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
}

export function errorHandler(err, req, res, _next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error';
  let details = err.details;

  if (err.name === 'ValidationError') {
    statusCode = 400;
    message = Object.values(err.errors)
      .map((e) => e.message)
      .join(', ');
  } else if (err.name === 'CastError') {
    statusCode = 400;
    message = 'Invalid resource identifier format.';
  } else if (err.code === 11000) {
    statusCode = 409;
    const keys = Object.keys(err.keyPattern || {});
    message = keys.length
      ? `Duplicate value for ${keys.join(', ')}.`
      : 'Duplicate resource conflict.';
  }

  if (statusCode >= 500) {
    console.error(
      `[ErrorHandler ${statusCode}] ${req.method} ${req.originalUrl}: ${message}`,
      err.isOperational ? '' : err.stack || err
    );
  }

  // Mask unexpected internal crashes in production, while preserving explicit operational 502/503 gateway/config notices
  if (env.nodeEnv === 'production' && (statusCode === 500 || !err.isOperational)) {
    message = 'Internal server error';
    details = undefined;
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(details ? { details } : {}),
  });
}

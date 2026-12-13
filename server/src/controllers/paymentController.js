import crypto from 'crypto';
import env from '../config/env.js';
import { getRazorpayClient, isRazorpayConfigured } from '../config/razorpay.js';
import InventoryItem from '../models/InventoryItem.js';
import Order from '../models/Order.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { timingSafeHexEqual } from '../utils/tokenUtils.js';
import {
  aggregateOrderIngredients,
  confirmPaidOrder,
} from '../services/orderConfirmationService.js';

export const verifyPayment = asyncHandler(async (req, res) => {
  const { orderId, razorpay_payment_id, razorpay_signature } = req.validatedBody;

  // IDOR prevention: load order scoped strictly to req.user.id, and use DB-stored razorpayOrderId
  const order = await Order.findOne({ _id: orderId, user: req.user.id });
  if (!order) {
    throw new AppError('Order not found.', 404);
  }

  if (order.paymentStatus === 'failed') {
    throw new AppError(
      'This checkout order previously failed. Please create a new checkout order.',
      409
    );
  }

  const payload = `${order.razorpayOrderId}|${razorpay_payment_id}`;
  const expectedSignature = crypto
    .createHmac('sha256', env.razorpayKeySecret)
    .update(payload)
    .digest('hex');

  if (!timingSafeHexEqual(expectedSignature, razorpay_signature.toLowerCase())) {
    throw new AppError('Payment signature verification failed.', 400);
  }

  // Server-to-server Razorpay API verification whenever live/test keys are configured
  let paymentMethod = 'razorpay_test';
  const razorpayClient = getRazorpayClient();
  if (razorpayClient) {
    const gatewayPayment = await razorpayClient.payments.fetch(razorpay_payment_id);
    if (!gatewayPayment || gatewayPayment.order_id !== order.razorpayOrderId) {
      throw new AppError('Razorpay payment order mismatch detected.', 400);
    }
    if (
      Number(gatewayPayment.amount) !== order.totalPaise ||
      gatewayPayment.currency !== order.currency
    ) {
      throw new AppError('Razorpay payment amount or currency mismatch.', 400);
    }

    if (gatewayPayment.status === 'authorized') {
      // Ensure ingredients are still in stock BEFORE capturing funds on Razorpay
      if (!order.inventoryDeducted) {
        const required = aggregateOrderIngredients(order.items);
        const stockDocs = await InventoryItem.find({
          _id: { $in: required.map(([id]) => id) },
        })
          .select('name stock isAvailable')
          .lean();
        const stockMap = new Map(stockDocs.map((d) => [d._id.toString(), d]));
        for (const [itemId, qty] of required) {
          const itemDoc = stockMap.get(itemId);
          if (!itemDoc || !itemDoc.isAvailable || itemDoc.stock < qty) {
            throw new AppError(
              `Insufficient stock for "${itemDoc?.name || itemId}" before payment capture.`,
              409
            );
          }
        }
      }
      await razorpayClient.payments.capture(
        razorpay_payment_id,
        order.totalPaise,
        order.currency
      );
    } else if (gatewayPayment.status !== 'captured') {
      throw new AppError(
        `Payment is not captured on Razorpay (status: ${gatewayPayment.status}).`,
        400
      );
    }

    paymentMethod = gatewayPayment.method || 'razorpay';
  }

  const io = req.app.get('io');
  const { order: confirmedOrder, alreadyProcessed } = await confirmPaidOrder({
    orderId: order._id,
    razorpayPaymentId: razorpay_payment_id,
    paymentMethod,
    io,
  });

  res.status(200).json({
    success: true,
    message: alreadyProcessed
      ? 'Order payment was already verified.'
      : 'Payment verified and order confirmed.',
    data: {
      order: confirmedOrder,
      alreadyProcessed,
    },
  });
});

export const markPaymentFailed = asyncHandler(async (req, res) => {
  const { orderId, reason } = req.validatedBody;

  const order = await Order.findOneAndUpdate(
    { _id: orderId, user: req.user.id, paymentStatus: 'pending' },
    {
      $set: {
        paymentStatus: 'failed',
        paymentFailureReason: reason,
      },
    },
    { returnDocument: 'after' }
  );

  if (!order) {
    throw new AppError('Pending order not found.', 404);
  }

  res.status(200).json({
    success: true,
    message: 'Order marked as payment failed.',
    data: { order },
  });
});

export const simulateDevPayment = asyncHandler(async (req, res) => {
  // Strictly disabled in production or whenever real Razorpay keys are configured
  if (env.nodeEnv !== 'development' || isRazorpayConfigured()) {
    throw new AppError(
      'Local Razorpay simulator is disabled when production mode or real Razorpay keys are active.',
      403
    );
  }

  const { orderId, outcome, method } = req.validatedBody;
  const order = await Order.findOne({ _id: orderId, user: req.user.id });
  if (!order) {
    throw new AppError('Order not found.', 404);
  }

  if (order.paymentStatus === 'failed') {
    throw new AppError(
      'This checkout order previously failed. Please create a new checkout order.',
      409
    );
  }

  if (outcome === 'failure') {
    order.paymentStatus = 'failed';
    order.paymentFailureReason = 'Simulated payment failure in local sandbox';
    await order.save();
    return res.status(200).json({
      success: false,
      message: 'Simulated payment failure recorded.',
      data: { order },
    });
  }

  const simulatedPaymentId = `pay_sim_${crypto.randomBytes(8).toString('hex')}`;
  const payload = `${order.razorpayOrderId}|${simulatedPaymentId}`;
  const simulatedSignature = crypto
    .createHmac('sha256', env.razorpayKeySecret)
    .update(payload)
    .digest('hex');

  const expectedSignature = crypto
    .createHmac('sha256', env.razorpayKeySecret)
    .update(payload)
    .digest('hex');

  if (!timingSafeHexEqual(expectedSignature, simulatedSignature)) {
    throw new AppError('Simulated HMAC verification failed.', 400);
  }

  const io = req.app.get('io');
  const { order: confirmedOrder, alreadyProcessed } = await confirmPaidOrder({
    orderId: order._id,
    razorpayPaymentId: simulatedPaymentId,
    paymentMethod: `sandbox_${method}`,
    io,
  });

  return res.status(200).json({
    success: true,
    message: 'Local Razorpay Sandbox payment verified and order confirmed.',
    data: {
      order: confirmedOrder,
      alreadyProcessed,
    },
  });
});

export const handleRazorpayWebhook = asyncHandler(async (req, res) => {
  const signature = (req.get('X-Razorpay-Signature') || '').toLowerCase();
  const rawBody = req.body;

  if (!Buffer.isBuffer(rawBody)) {
    throw new AppError('Webhook requires raw request body.', 400);
  }

  const expectedSignature = crypto
    .createHmac('sha256', env.razorpayWebhookSecret)
    .update(rawBody)
    .digest('hex');

  if (!timingSafeHexEqual(expectedSignature, signature)) {
    throw new AppError('Invalid Razorpay webhook signature.', 400);
  }

  let eventPayload;
  try {
    eventPayload = JSON.parse(rawBody.toString('utf8'));
  } catch {
    throw new AppError('Malformed webhook JSON payload.', 400);
  }

  const eventName = eventPayload?.event;
  const paymentEntity = eventPayload?.payload?.payment?.entity;
  const razorpayOrderId =
    paymentEntity?.order_id || eventPayload?.payload?.order?.entity?.id;

  if (eventName === 'payment.failed' && razorpayOrderId) {
    await Order.updateOne(
      { razorpayOrderId, paymentStatus: 'pending' },
      {
        $set: {
          paymentStatus: 'failed',
          paymentFailureReason:
            paymentEntity?.error_description || 'Payment failed on Razorpay',
        },
      }
    );
    return res.status(200).json({
      success: true,
      received: true,
      processed: true,
    });
  }

  if (eventName !== 'payment.captured' && eventName !== 'order.paid') {
    return res.status(200).json({
      success: true,
      received: true,
      processed: false,
      message: `Ignored webhook event: ${eventName || 'unknown'}`,
    });
  }

  const razorpayPaymentId = paymentEntity?.id || `wh_pay_${Date.now()}`;
  if (!razorpayOrderId) {
    throw new AppError('Webhook payload missing razorpay order_id.', 400);
  }

  const order = await Order.findOne({ razorpayOrderId });
  if (!order) {
    return res.status(200).json({
      success: true,
      received: true,
      processed: false,
      message: 'No matching local order found.',
    });
  }

  // Enforce amount & currency match when webhook includes payment entity details
  if (
    paymentEntity?.amount !== undefined &&
    Number(paymentEntity.amount) !== order.totalPaise
  ) {
    throw new AppError('Webhook payment amount mismatch.', 400);
  }
  if (
    paymentEntity?.currency !== undefined &&
    paymentEntity.currency !== order.currency
  ) {
    throw new AppError('Webhook payment currency mismatch.', 400);
  }

  const io = req.app.get('io');
  const { alreadyProcessed } = await confirmPaidOrder({
    orderId: order._id,
    razorpayPaymentId,
    paymentMethod: paymentEntity?.method || 'razorpay_webhook',
    io,
  });

  return res.status(200).json({
    success: true,
    received: true,
    processed: !alreadyProcessed,
  });
});

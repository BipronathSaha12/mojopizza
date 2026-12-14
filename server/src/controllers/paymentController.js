import crypto from 'crypto';
import env from '../config/env.js';
import {
  constructStripeEvent,
  getStripeClient,
  isStripeConfigured,
  isStripeWebhookConfigured,
} from '../config/stripe.js';
import Order from '../models/Order.js';
import WebhookEvent from '../models/WebhookEvent.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { confirmPaidOrder } from '../services/orderConfirmationService.js';

function extractPaymentIntentId(session) {
  if (!session?.payment_intent) return null;
  return typeof session.payment_intent === 'string'
    ? session.payment_intent
    : session.payment_intent.id || null;
}

function extractPaymentMethod(session) {
  if (
    session?.payment_intent &&
    typeof session.payment_intent === 'object' &&
    Array.isArray(session.payment_intent.payment_method_types) &&
    session.payment_intent.payment_method_types.length > 0
  ) {
    return `stripe_${session.payment_intent.payment_method_types[0]}`;
  }
  if (Array.isArray(session?.payment_method_types) && session.payment_method_types.length > 0) {
    return `stripe_${session.payment_method_types[0]}`;
  }
  return 'stripe_card';
}

async function issueAutomaticStockShortageRefund({
  stripeClient,
  order,
  paymentIntentId,
}) {
  let refundId = null;
  if (stripeClient && paymentIntentId) {
    const refund = await stripeClient.refunds.create(
      {
        payment_intent: paymentIntentId,
        reason: 'requested_by_customer',
        metadata: {
          orderId: order._id.toString(),
          orderNumber: order.orderNumber,
          cause: 'concurrent_stock_exhaustion',
        },
      },
      { idempotencyKey: `auto_refund_${order._id.toString()}` }
    );
    refundId = refund.id;
  }

  await Order.updateOne(
    { _id: order._id, paymentStatus: { $ne: 'paid' } },
    {
      $set: {
        paymentStatus: 'refunded',
        ...(paymentIntentId ? { stripePaymentIntentId: paymentIntentId } : {}),
        ...(refundId ? { stripeRefundId: refundId } : {}),
        refundedAt: new Date(),
        paymentFailureReason:
          'Ingredient stock exhausted before confirmation; automatic Stripe refund issued.',
      },
    }
  );

  return refundId;
}

export const verifyPayment = asyncHandler(async (req, res) => {
  const { orderId, sessionId } = req.validatedBody;

  // IDOR prevention: load order scoped strictly to req.user.id
  const order = await Order.findOne({ _id: orderId, user: req.user.id });
  if (!order) {
    throw new AppError('Order not found.', 404);
  }

  if (order.paymentStatus === 'paid' && order.inventoryDeducted) {
    return res.status(200).json({
      success: true,
      message: 'Order payment was already verified.',
      data: {
        order,
        alreadyProcessed: true,
      },
    });
  }

  if (order.paymentStatus === 'refunded') {
    throw new AppError(
      'This order was automatically refunded because an ingredient ran out of stock during checkout.',
      409
    );
  }

  if (order.paymentStatus === 'failed') {
    throw new AppError(
      'This checkout session previously failed or was canceled. Please create a new checkout order.',
      409
    );
  }

  if (order.stripeSessionId !== sessionId) {
    throw new AppError('Stripe Checkout Session mismatch detected.', 400);
  }

  const stripeClient = getStripeClient();
  if (!stripeClient) {
    throw new AppError(
      'Stripe live/test keys are not configured; use the local dev simulator in development mode.',
      503
    );
  }

  const session = await stripeClient.checkout.sessions.retrieve(order.stripeSessionId, {
    expand: ['payment_intent'],
  });

  if (!session || session.id !== order.stripeSessionId) {
    throw new AppError('Unable to verify Stripe Checkout Session.', 400);
  }

  if (
    session.metadata?.orderId !== order._id.toString() ||
    session.metadata?.userId !== req.user.id
  ) {
    throw new AppError('Stripe session ownership metadata mismatch.', 403);
  }

  if (session.payment_status !== 'paid') {
    throw new AppError(
      `Stripe payment is not completed yet (status: ${session.payment_status}).`,
      400
    );
  }

  if (
    Number(session.amount_total) !== order.totalPaise ||
    String(session.currency || '').toLowerCase() !== order.currency.toLowerCase()
  ) {
    throw new AppError('Stripe payment amount or currency mismatch.', 400);
  }

  const paymentIntentId = extractPaymentIntentId(session);
  const paymentMethod = extractPaymentMethod(session);
  const io = req.app.get('io');

  try {
    const { order: confirmedOrder, alreadyProcessed } = await confirmPaidOrder({
      orderId: order._id,
      stripePaymentIntentId: paymentIntentId,
      paymentMethod,
      io,
    });

    return res.status(200).json({
      success: true,
      message: alreadyProcessed
        ? 'Order payment was already verified.'
        : 'Stripe payment verified and order confirmed.',
      data: {
        order: confirmedOrder,
        alreadyProcessed,
      },
    });
  } catch (err) {
    if (err?.isStockShortage) {
      await issueAutomaticStockShortageRefund({
        stripeClient,
        order,
        paymentIntentId,
      });
      throw new AppError(
        'An ingredient just sold out during checkout. A full automatic Stripe refund has been issued.',
        409
      );
    }
    throw err;
  }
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
  // Strictly disabled in production or whenever real Stripe keys are configured
  if (env.nodeEnv !== 'development' || isStripeConfigured()) {
    throw new AppError(
      'Local Stripe simulator is disabled when production mode or real Stripe keys are active.',
      403
    );
  }

  const { orderId, outcome, method } = req.validatedBody;
  const order = await Order.findOne({ _id: orderId, user: req.user.id });
  if (!order) {
    throw new AppError('Order not found.', 404);
  }

  if (order.paymentStatus === 'failed' || order.paymentStatus === 'refunded') {
    throw new AppError(
      'This checkout order can no longer be paid. Please create a new checkout order.',
      409
    );
  }

  if (outcome === 'failure') {
    order.paymentStatus = 'failed';
    order.paymentFailureReason = 'Simulated Stripe payment failure in local sandbox';
    await order.save();
    return res.status(200).json({
      success: false,
      message: 'Simulated payment failure recorded.',
      data: { order },
    });
  }

  const simulatedIntentId = `pi_sim_${crypto.randomBytes(10).toString('hex')}`;
  const io = req.app.get('io');
  const { order: confirmedOrder, alreadyProcessed } = await confirmPaidOrder({
    orderId: order._id,
    stripePaymentIntentId: simulatedIntentId,
    paymentMethod: `sandbox_${method}`,
    io,
  });

  return res.status(200).json({
    success: true,
    message: 'Local Stripe Sandbox payment verified and order confirmed.',
    data: {
      order: confirmedOrder,
      alreadyProcessed,
    },
  });
});

export const handleStripeWebhook = asyncHandler(async (req, res) => {
  const signature = req.get('Stripe-Signature') || '';
  const rawBody = req.body;

  if (!Buffer.isBuffer(rawBody) || !signature) {
    throw new AppError('Stripe webhook requires raw body and Stripe-Signature header.', 400);
  }

  if (env.nodeEnv === 'production' && !isStripeWebhookConfigured()) {
    throw new AppError('Stripe webhook secret is not configured.', 503);
  }

  let event;
  try {
    event = constructStripeEvent(rawBody, signature);
  } catch (err) {
    throw new AppError(`Invalid Stripe webhook signature: ${err.message}`, 400);
  }

  // O(1) distributed event deduplication across retries and horizontal instances
  let claimedEvent = false;
  try {
    await WebhookEvent.create({
      eventId: event.id,
      provider: 'stripe',
      eventType: event.type,
    });
    claimedEvent = true;
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(200).json({
        success: true,
        received: true,
        deduplicated: true,
        processed: false,
      });
    }
    throw err;
  }

  try {
    const obj = event.data?.object;
    const io = req.app.get('io');
    const stripeClient = getStripeClient();

    if (
      event.type === 'checkout.session.expired' ||
      event.type === 'checkout.session.async_payment_failed'
    ) {
      if (obj?.id) {
        await Order.updateOne(
          { stripeSessionId: obj.id, paymentStatus: 'pending' },
          {
            $set: {
              paymentStatus: 'failed',
              paymentFailureReason:
                event.type === 'checkout.session.expired'
                  ? 'Stripe Checkout session expired'
                  : 'Stripe asynchronous payment failed',
            },
          }
        );
      }
      return res.status(200).json({ success: true, received: true, processed: true });
    }

    if (event.type === 'payment_intent.payment_failed') {
      const orderId = obj?.metadata?.orderId;
      if (orderId) {
        await Order.updateOne(
          { _id: orderId, paymentStatus: 'pending' },
          {
            $set: {
              paymentStatus: 'failed',
              paymentFailureReason:
                obj?.last_payment_error?.message || 'Payment failed on Stripe',
            },
          }
        );
      }
      return res.status(200).json({ success: true, received: true, processed: true });
    }

    if (event.type === 'charge.refunded') {
      const paymentIntentId = obj?.payment_intent;
      if (paymentIntentId) {
        await Order.updateOne(
          { stripePaymentIntentId: paymentIntentId },
          {
            $set: {
              paymentStatus: 'refunded',
              refundedAt: new Date(),
            },
          }
        );
      }
      return res.status(200).json({ success: true, received: true, processed: true });
    }

    if (
      event.type !== 'checkout.session.completed' &&
      event.type !== 'checkout.session.async_payment_succeeded'
    ) {
      return res.status(200).json({
        success: true,
        received: true,
        processed: false,
        message: `Ignored Stripe webhook event: ${event.type}`,
      });
    }

    if (!obj?.id) {
      throw new AppError('Stripe session payload missing session ID.', 400);
    }

    const order = await Order.findOne({ stripeSessionId: obj.id });
    if (!order) {
      return res.status(200).json({
        success: true,
        received: true,
        processed: false,
        message: 'No matching local order found.',
      });
    }

    if (obj.payment_status !== 'paid') {
      return res.status(200).json({
        success: true,
        received: true,
        processed: false,
        message: `Session payment_status is ${obj.payment_status}; awaiting settlement.`,
      });
    }

    if (
      obj.amount_total !== undefined &&
      Number(obj.amount_total) !== order.totalPaise
    ) {
      throw new AppError('Webhook payment amount mismatch.', 400);
    }
    if (
      obj.currency !== undefined &&
      String(obj.currency).toLowerCase() !== order.currency.toLowerCase()
    ) {
      throw new AppError('Webhook payment currency mismatch.', 400);
    }

    const paymentIntentId = extractPaymentIntentId(obj) || `wh_pi_${event.id}`;
    const paymentMethod = extractPaymentMethod(obj);

    try {
      const { alreadyProcessed } = await confirmPaidOrder({
        orderId: order._id,
        stripePaymentIntentId: paymentIntentId,
        paymentMethod,
        io,
      });

      return res.status(200).json({
        success: true,
        received: true,
        processed: !alreadyProcessed,
      });
    } catch (err) {
      if (err?.isStockShortage) {
        await issueAutomaticStockShortageRefund({
          stripeClient,
          order,
          paymentIntentId,
        });
        return res.status(200).json({
          success: true,
          received: true,
          processed: false,
          refunded: true,
        });
      }
      throw err;
    }
  } catch (err) {
    // Release event lock on transient 5xx failures so Stripe can safely retry
    if (claimedEvent && (!err?.statusCode || err.statusCode >= 500)) {
      await WebhookEvent.deleteOne({ eventId: event.id }).catch(() => {});
    }
    throw err;
  }
});

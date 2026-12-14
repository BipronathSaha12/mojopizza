import crypto from 'crypto';
import mongoose from 'mongoose';
import env from '../config/env.js';
import { getStripeClient } from '../config/stripe.js';
import InventoryItem from '../models/InventoryItem.js';
import PizzaVariety from '../models/PizzaVariety.js';
import Order from '../models/Order.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';

function generateOrderNumber() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `MOJO-${datePart}-${randPart}`;
}

export const createCheckout = asyncHandler(async (req, res) => {
  const { items, serviceType, deliveryAddress, notes } = req.validatedBody;

  const allIds = new Set();
  const varietyIds = new Set();
  for (const item of items) {
    allIds.add(item.baseId);
    allIds.add(item.sauceId);
    allIds.add(item.cheeseId);
    for (const vid of item.vegetableIds) {
      allIds.add(vid);
    }
    if (item.varietyId) {
      varietyIds.add(item.varietyId);
    }
  }

  const [inventoryDocs, varietyDocs] = await Promise.all([
    InventoryItem.find({ _id: { $in: Array.from(allIds) } }).lean(),
    varietyIds.size
      ? PizzaVariety.find({ _id: { $in: Array.from(varietyIds) } }).lean()
      : Promise.resolve([]),
  ]);

  const inventoryMap = new Map(
    inventoryDocs.map((doc) => [doc._id.toString(), doc])
  );
  const varietyMap = new Map(
    varietyDocs.map((doc) => [doc._id.toString(), doc])
  );

  // Aggregate total required quantity per ingredient across the whole order
  const requiredByIngredient = new Map();
  const addReq = (id, qty) => {
    requiredByIngredient.set(id, (requiredByIngredient.get(id) || 0) + qty);
  };

  const builtItems = [];
  let totalPaise = 0;

  for (const rawItem of items) {
    const base = inventoryMap.get(rawItem.baseId);
    const sauce = inventoryMap.get(rawItem.sauceId);
    const cheese = inventoryMap.get(rawItem.cheeseId);

    if (!base || base.category !== 'base') {
      throw new AppError('Invalid pizza base selected.', 400);
    }
    if (!sauce || sauce.category !== 'sauce') {
      throw new AppError('Invalid pizza sauce selected.', 400);
    }
    if (!cheese || cheese.category !== 'cheese') {
      throw new AppError('Invalid cheese selection.', 400);
    }

    const uniqueVegIds = Array.from(new Set(rawItem.vegetableIds));
    const vegetables = uniqueVegIds.map((vid) => {
      const veg = inventoryMap.get(vid);
      if (!veg || veg.category !== 'vegetable') {
        throw new AppError('Invalid vegetable topping selected.', 400);
      }
      return veg;
    });

    const qty = rawItem.quantity;
    addReq(base._id.toString(), qty);
    addReq(sauce._id.toString(), qty);
    addReq(cheese._id.toString(), qty);
    for (const veg of vegetables) {
      addReq(veg._id.toString(), qty);
    }

    let surchargePaise = 0;
    let title = `Custom ${base.name}`;
    let varietyId = null;
    if (rawItem.itemType === 'signature' && rawItem.varietyId) {
      const variety = varietyMap.get(rawItem.varietyId);
      if (!variety) {
        throw new AppError('Selected signature pizza variety not found.', 404);
      }
      surchargePaise = variety.surchargePaise || 0;
      title = variety.name;
      varietyId = variety._id;
    }

    const vegTotalPaise = vegetables.reduce((sum, v) => sum + v.pricePaise, 0);
    const unitPricePaise =
      base.pricePaise +
      sauce.pricePaise +
      cheese.pricePaise +
      vegTotalPaise +
      surchargePaise;
    const lineTotalPaise = unitPricePaise * qty;
    totalPaise += lineTotalPaise;

    builtItems.push({
      itemType: rawItem.itemType,
      varietyId,
      title,
      base: { itemId: base._id, name: base.name, pricePaise: base.pricePaise },
      sauce: { itemId: sauce._id, name: sauce.name, pricePaise: sauce.pricePaise },
      cheese: {
        itemId: cheese._id,
        name: cheese.name,
        pricePaise: cheese.pricePaise,
      },
      vegetables: vegetables.map((v) => ({
        itemId: v._id,
        name: v.name,
        pricePaise: v.pricePaise,
      })),
      surchargePaise,
      quantity: qty,
      unitPricePaise,
      lineTotalPaise,
    });
  }

  // Verify availability and stock >= requiredQty for every ingredient
  for (const [ingredientId, reqQty] of requiredByIngredient.entries()) {
    const doc = inventoryMap.get(ingredientId);
    if (!doc.isAvailable || doc.stock < reqQty) {
      throw new AppError(
        `Insufficient stock for "${doc.name}". Available: ${doc.stock}, requested: ${reqQty}.`,
        409
      );
    }
  }

  const orderId = new mongoose.Types.ObjectId();
  const orderNumber = generateOrderNumber();
  const stripeClient = getStripeClient();
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

  let stripeSessionId;
  let checkoutUrl = null;
  let simulated = false;

  if (stripeClient) {
    const headerIdem = String(req.get('Idempotency-Key') || '').trim();
    const idempotencyKey =
      headerIdem && /^[A-Za-z0-9_-]{8,80}$/.test(headerIdem)
        ? `chk_${req.user.id}_${headerIdem}`
        : `chk_${orderNumber}`;

    const session = await stripeClient.checkout.sessions.create(
      {
        mode: 'payment',
        customer_email: req.user.email,
        client_reference_id: orderId.toString(),
        expires_at: Math.floor(expiresAt.getTime() / 1000),
        line_items: builtItems.map((item) => ({
          quantity: item.quantity,
          price_data: {
            currency: 'inr',
            unit_amount: item.unitPricePaise,
            product_data: {
              name: item.title,
              description: [
                item.base.name,
                item.sauce.name,
                item.cheese.name,
                ...item.vegetables.map((v) => v.name),
              ]
                .filter(Boolean)
                .join(' · ')
                .slice(0, 400),
            },
          },
        })),
        metadata: {
          orderId: orderId.toString(),
          orderNumber,
          userId: req.user.id,
          store: 'MOJO Pizza - 2X Toppings',
        },
        payment_intent_data: {
          metadata: {
            orderId: orderId.toString(),
            orderNumber,
            userId: req.user.id,
          },
        },
        success_url: `${env.clientUrl}/checkout?stripe_status=success&order_id=${orderId.toString()}&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${env.clientUrl}/checkout?stripe_status=canceled&order_id=${orderId.toString()}`,
      },
      { idempotencyKey }
    );

    stripeSessionId = session.id;
    checkoutUrl = session.url || null;
  } else if (env.nodeEnv !== 'production') {
    simulated = true;
    stripeSessionId = `cs_sim_${crypto.randomBytes(12).toString('hex')}`;
  } else {
    throw new AppError('Stripe payment gateway is not configured on the server.', 503);
  }

  let order;
  try {
    order = await Order.create({
      _id: orderId,
      orderNumber,
      user: req.user.id,
      items: builtItems,
      serviceType,
      deliveryAddress: serviceType === 'Delivery' ? deliveryAddress : '',
      notes,
      totalPaise,
      currency: 'INR',
      paymentProvider: simulated ? 'stripe_sandbox' : 'stripe',
      paymentStatus: 'pending',
      inventoryDeducted: false,
      orderStatus: 'Order Received',
      stripeSessionId,
      expiresAt,
    });
  } catch (err) {
    if (stripeClient && stripeSessionId) {
      await stripeClient.checkout.sessions.expire(stripeSessionId).catch(() => {});
    }
    throw err;
  }

  res.status(201).json({
    success: true,
    message: 'Stripe checkout session created.',
    data: {
      order,
      stripeCheckout: {
        sessionId: stripeSessionId,
        url: checkoutUrl,
        amount: totalPaise,
        currency: 'inr',
        publishableKey: env.stripePublishableKey,
        simulated,
      },
    },
  });
});

export const getMyOrders = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
  const skip = (page - 1) * limit;

  const [orders, total] = await Promise.all([
    Order.find({ user: req.user.id })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Order.countDocuments({ user: req.user.id }),
  ]);

  res.status(200).json({
    success: true,
    data: {
      orders,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    },
  });
});

export const getOrderById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid order ID.', 400);
  }

  // IDOR-safe query scoped strictly to req.user.id
  const order = await Order.findOne({ _id: id, user: req.user.id }).lean();
  if (!order) {
    throw new AppError('Order not found.', 404);
  }

  res.status(200).json({
    success: true,
    data: { order },
  });
});

export const submitOrderReview = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid order ID.', 400);
  }

  const { rating, comment } = req.validatedBody;
  const order = await Order.findOne({ _id: id, user: req.user.id });
  if (!order) {
    throw new AppError('Order not found.', 404);
  }

  if (order.paymentStatus !== 'paid' || order.orderStatus !== 'Delivered') {
    throw new AppError(
      'You can submit a review once your food has been delivered.',
      400
    );
  }

  if (order.review && order.review.rating) {
    throw new AppError('You have already reviewed this order.', 409);
  }

  order.review = {
    rating,
    comment,
    customerName: req.user.name,
    createdAt: new Date(),
  };
  await order.save();

  res.status(201).json({
    success: true,
    message: 'Thank you for reviewing MOJO Pizza - 2X Toppings!',
    data: { order },
  });
});

export const getPublicReviews = asyncHandler(async (_req, res) => {
  const reviewedOrders = await Order.find({
    'review.rating': { $gte: 1 },
  })
    .sort({ 'review.createdAt': -1 })
    .limit(12)
    .select('orderNumber items.title review')
    .lean();

  const reviews = reviewedOrders.map((o) => ({
    orderId: o._id.toString(),
    orderNumber: o.orderNumber,
    pizzaSummary: (o.items || []).map((i) => i.title).join(', '),
    rating: o.review.rating,
    comment: o.review.comment,
    customerName: o.review.customerName || 'Verified Customer',
    createdAt: o.review.createdAt,
  }));

  res.status(200).json({
    success: true,
    data: { reviews },
  });
});

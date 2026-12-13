import mongoose from 'mongoose';
import InventoryItem from '../models/InventoryItem.js';
import Order, { ORDER_STATUSES } from '../models/Order.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { invalidateOptionsCache } from './inventoryController.js';

export const getAdminInventory = asyncHandler(async (_req, res) => {
  const items = await InventoryItem.find()
    .sort({ category: 1, name: 1 })
    .lean();

  const lowStockCount = items.filter((item) => item.stock < item.threshold).length;

  res.status(200).json({
    success: true,
    data: {
      items,
      lowStockCount,
    },
  });
});

export const updateInventoryItem = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid inventory item ID.', 400);
  }

  const item = await InventoryItem.findById(id);
  if (!item) {
    throw new AppError('Inventory item not found.', 404);
  }

  const { stock, threshold, pricePaise, isAvailable } = req.validatedBody;
  if (stock !== undefined) item.stock = stock;
  if (threshold !== undefined) item.threshold = threshold;
  if (pricePaise !== undefined) item.pricePaise = pricePaise;
  if (isAvailable !== undefined) item.isAvailable = isAvailable;

  // Reset spam-guard flag whenever updated stock meets or exceeds threshold
  if (item.stock >= item.threshold) {
    item.lowStockAlertSent = false;
  }

  await item.save();
  invalidateOptionsCache();

  res.status(200).json({
    success: true,
    message: 'Inventory item updated.',
    data: { item },
  });
});

export const getAdminOrders = asyncHandler(async (req, res) => {
  const filter = {};
  if (typeof req.query.status === 'string' && ORDER_STATUSES.includes(req.query.status)) {
    filter.orderStatus = req.query.status;
  }
  if (
    typeof req.query.paymentStatus === 'string' &&
    ['pending', 'paid', 'failed'].includes(req.query.paymentStatus)
  ) {
    filter.paymentStatus = req.query.paymentStatus;
  }

  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
  const skip = (page - 1) * limit;

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .populate('user', 'name email phone')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Order.countDocuments(filter),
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

function ensureOrderTokenAndReceipt(order) {
  if (!order.receiptNumber) {
    order.receiptNumber = `RCPT-${order.orderNumber.replace('MOJO-', '')}`;
  }
  if (!order.kitchenToken) {
    order.kitchenToken = `TKN-${order.orderNumber.slice(-4)}`;
  }
  if (!order.adminApproved) {
    order.adminApproved = true;
    order.approvedAt = new Date();
  }
}

function emitOrderUpdate(req, order) {
  const io = req.app.get('io');
  if (!io) return;
  const payload = {
    orderId: order._id.toString(),
    orderNumber: order.orderNumber,
    orderStatus: order.orderStatus,
    adminApproved: order.adminApproved,
    approvedAt: order.approvedAt,
    kitchenToken: order.kitchenToken,
    receiptNumber: order.receiptNumber,
    deliveredAt: order.deliveredAt,
    updatedAt: order.updatedAt,
  };
  io.to(`order:${order._id.toString()}`).emit('order:statusUpdated', payload);
  io.to('admin:orders').emit('order:statusUpdated', payload);
}

export const approveOrder = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid order ID.', 400);
  }

  const order = await Order.findById(id).populate('user', 'name email phone');
  if (!order) {
    throw new AppError('Order not found.', 404);
  }

  if (order.paymentStatus !== 'paid') {
    throw new AppError(
      'Cannot approve or issue token before payment is confirmed.',
      400
    );
  }

  ensureOrderTokenAndReceipt(order);
  await order.save();
  emitOrderUpdate(req, order);

  res.status(200).json({
    success: true,
    message: `Order approved with token ${order.kitchenToken} and receipt ${order.receiptNumber}.`,
    data: { order },
  });
});

export const updateOrderStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid order ID.', 400);
  }

  const { orderStatus } = req.validatedBody;
  const order = await Order.findById(id).populate('user', 'name email phone');

  if (!order) {
    throw new AppError('Order not found.', 404);
  }

  if (order.paymentStatus !== 'paid') {
    throw new AppError(
      'Cannot advance kitchen status before payment is confirmed.',
      400
    );
  }

  // Advancing kitchen/delivery status automatically ensures admin approval + token/receipt issuance
  ensureOrderTokenAndReceipt(order);
  order.orderStatus = orderStatus;
  if (orderStatus === 'Delivered' && !order.deliveredAt) {
    order.deliveredAt = new Date();
  }
  await order.save();

  emitOrderUpdate(req, order);

  res.status(200).json({
    success: true,
    message: `Order status updated to "${order.orderStatus}".`,
    data: { order },
  });
});

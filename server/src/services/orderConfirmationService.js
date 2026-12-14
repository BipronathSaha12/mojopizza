import mongoose from 'mongoose';
import Order from '../models/Order.js';
import InventoryItem from '../models/InventoryItem.js';
import AppError from '../utils/AppError.js';
import { invalidateOptionsCache } from '../controllers/inventoryController.js';

export function aggregateOrderIngredients(orderItems) {
  const counts = new Map();
  const addQty = (itemId, qty) => {
    const key = itemId.toString();
    counts.set(key, (counts.get(key) || 0) + qty);
  };

  for (const item of orderItems) {
    const qty = item.quantity || 1;
    addQty(item.base.itemId, qty);
    addQty(item.sauce.itemId, qty);
    addQty(item.cheese.itemId, qty);
    for (const veg of item.vegetables || []) {
      addQty(veg.itemId, qty);
    }
  }

  return Array.from(counts.entries()).sort(([a], [b]) => a.localeCompare(b));
}

function isStandaloneMongoTxnError(err) {
  const msg = String(err?.message || '');
  return (
    err?.code === 20 ||
    msg.includes('Transaction numbers are only allowed on a replica set') ||
    msg.includes('does not support retryable writes') ||
    msg.includes('Transactions are not supported') ||
    msg.includes('replica set')
  );
}

async function applyOrderClaimAndStockDeduction({
  orderId,
  stripePaymentIntentId,
  paymentMethod = null,
  session = null,
}) {
  const queryOpts = session ? { returnDocument: 'after', session } : { returnDocument: 'after' };

  const existingOrder = await Order.findById(
    orderId,
    'orderNumber inventoryDeducted paymentStatus',
    session ? { session } : undefined
  );
  if (!existingOrder) {
    throw new AppError('Order not found.', 404);
  }
  if (existingOrder.paymentStatus === 'refunded') {
    throw new AppError('Order was already refunded and cannot be confirmed.', 409);
  }
  if (existingOrder.inventoryDeducted) {
    const fullExisting = await Order.findById(
      orderId,
      null,
      session ? { session } : undefined
    );
    return { order: fullExisting, alreadyProcessed: true };
  }

  const receiptNumber = `RCPT-${existingOrder.orderNumber.replace('MOJO-', '')}`;

  const claimedOrder = await Order.findOneAndUpdate(
    { _id: orderId, inventoryDeducted: false, paymentStatus: { $ne: 'refunded' } },
    {
      $set: {
        paymentStatus: 'paid',
        inventoryDeducted: true,
        ...(stripePaymentIntentId ? { stripePaymentIntentId } : {}),
        ...(paymentMethod ? { paymentMethod } : {}),
        receiptNumber,
        paymentFailureReason: null,
        paidAt: new Date(),
      },
    },
    queryOpts
  );

  if (!claimedOrder) {
    const existing = await Order.findById(orderId, null, session ? { session } : undefined);
    if (!existing) {
      throw new AppError('Order not found.', 404);
    }
    if (existing.inventoryDeducted) {
      return { order: existing, alreadyProcessed: true };
    }
    throw new AppError('Unable to claim order for confirmation.', 409);
  }

  const ingredientTotals = aggregateOrderIngredients(claimedOrder.items);
  const deducted = [];

  try {
    for (const [itemId, qty] of ingredientTotals) {
      const updatedItem = await InventoryItem.findOneAndUpdate(
        { _id: itemId, isAvailable: true, stock: { $gte: qty } },
        { $inc: { stock: -qty } },
        queryOpts
      );

      if (!updatedItem) {
        const stockErr = new AppError(
          `Insufficient stock for ingredient ${itemId} while confirming order.`,
          409
        );
        stockErr.isStockShortage = true;
        stockErr.shortageItemId = itemId;
        throw stockErr;
      }
      deducted.push([itemId, qty]);
    }
  } catch (err) {
    if (!session) {
      // Compensating rollback when running on standalone MongoDB without transactions
      for (const [itemId, qty] of deducted) {
        await InventoryItem.updateOne({ _id: itemId }, { $inc: { stock: qty } });
      }
      await Order.updateOne(
        { _id: orderId },
        {
          $set: {
            paymentStatus: 'pending',
            inventoryDeducted: false,
            paidAt: null,
          },
          $unset: {
            stripePaymentIntentId: '',
          },
        }
      );
    }
    throw err;
  }

  return { order: claimedOrder, alreadyProcessed: false };
}

export async function confirmPaidOrder({
  orderId,
  stripePaymentIntentId,
  paymentMethod = null,
  io = null,
}) {
  let result;
  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      result = await applyOrderClaimAndStockDeduction({
        orderId,
        stripePaymentIntentId,
        paymentMethod,
        session,
      });
    });
  } catch (err) {
    if (isStandaloneMongoTxnError(err)) {
      result = await applyOrderClaimAndStockDeduction({
        orderId,
        stripePaymentIntentId,
        paymentMethod,
        session: null,
      });
    } else if (err?.code === 11000) {
      const existing = await Order.findById(orderId);
      if (existing?.inventoryDeducted) {
        return { order: existing, alreadyProcessed: true };
      }
      throw new AppError('Duplicate payment intent detected.', 409);
    } else {
      throw err;
    }
  } finally {
    await session.endSession();
  }

  if (result && !result.alreadyProcessed) {
    invalidateOptionsCache();
  }

  if (io && result && !result.alreadyProcessed) {
    const populated = await Order.findById(result.order._id).populate(
      'user',
      'name email phone'
    );
    const payload = populated || result.order;
    io.to('admin:orders').emit('admin:newOrder', { order: payload });
  }

  return result;
}

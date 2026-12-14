import mongoose from 'mongoose';

export const ORDER_STATUSES = [
  'Order Received',
  'In Kitchen',
  'Sent to Delivery',
  'Delivered',
];
export const SERVICE_TYPES = ['Delivery', 'On-site services', 'Takeaway', 'Dine-in'];

const ingredientSnapshotSchema = new mongoose.Schema(
  {
    itemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'InventoryItem',
      required: true,
    },
    name: {
      type: String,
      required: true,
    },
    pricePaise: {
      type: Number,
      required: true,
      validate: { validator: Number.isInteger, message: 'pricePaise must be integer' },
    },
  },
  { _id: false }
);

const orderItemSchema = new mongoose.Schema(
  {
    itemType: {
      type: String,
      enum: ['custom', 'signature'],
      default: 'custom',
    },
    varietyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PizzaVariety',
      default: null,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    base: { type: ingredientSnapshotSchema, required: true },
    sauce: { type: ingredientSnapshotSchema, required: true },
    cheese: { type: ingredientSnapshotSchema, required: true },
    vegetables: { type: [ingredientSnapshotSchema], default: [] },
    surchargePaise: {
      type: Number,
      default: 0,
      validate: { validator: Number.isInteger, message: 'surchargePaise must be integer' },
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      max: 20,
      validate: { validator: Number.isInteger, message: 'quantity must be integer' },
    },
    unitPricePaise: {
      type: Number,
      required: true,
      min: 100,
      validate: { validator: Number.isInteger, message: 'unitPricePaise must be integer' },
    },
    lineTotalPaise: {
      type: Number,
      required: true,
      min: 100,
      validate: { validator: Number.isInteger, message: 'lineTotalPaise must be integer' },
    },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: {
      type: String,
      required: true,
      unique: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    items: {
      type: [orderItemSchema],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: 'Order must contain at least one pizza',
      },
    },
    serviceType: {
      type: String,
      enum: SERVICE_TYPES,
      default: 'Delivery',
    },
    deliveryAddress: {
      type: String,
      trim: true,
      default: '',
      maxlength: 300,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: 300,
    },
    totalPaise: {
      type: Number,
      required: true,
      min: 100,
      validate: { validator: Number.isInteger, message: 'totalPaise must be integer' },
    },
    currency: {
      type: String,
      default: 'INR',
    },
    paymentProvider: {
      type: String,
      enum: ['stripe', 'stripe_sandbox'],
      default: 'stripe',
    },
    paymentStatus: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'refunded'],
      default: 'pending',
    },
    inventoryDeducted: {
      type: Boolean,
      default: false,
    },
    orderStatus: {
      type: String,
      enum: ORDER_STATUSES,
      default: 'Order Received',
    },
    stripeSessionId: {
      type: String,
      required: true,
    },
    stripePaymentIntentId: {
      type: String,
      default: undefined,
    },
    stripeRefundId: {
      type: String,
      default: null,
    },
    refundedAt: {
      type: Date,
      default: null,
    },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 30 * 60 * 1000),
    },
    paymentMethod: {
      type: String,
      default: null,
    },
    paymentFailureReason: {
      type: String,
      default: null,
    },
    paidAt: {
      type: Date,
      default: null,
    },
    adminApproved: {
      type: Boolean,
      default: false,
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    kitchenToken: {
      type: String,
      default: null,
    },
    receiptNumber: {
      type: String,
      default: null,
    },
    deliveredAt: {
      type: Date,
      default: null,
    },
    review: {
      rating: { type: Number, min: 1, max: 5, default: null },
      comment: { type: String, trim: true, maxlength: 500, default: '' },
      customerName: { type: String, trim: true, default: '' },
      createdAt: { type: Date, default: null },
    },
  },
  { timestamps: true }
);

orderSchema.index({ user: 1, createdAt: -1 });
orderSchema.index({ paymentStatus: 1, orderStatus: 1, createdAt: -1 });
orderSchema.index({ 'review.rating': 1, 'review.createdAt': -1 });
orderSchema.index({ createdAt: -1 });
orderSchema.index(
  { stripeSessionId: 1 },
  {
    unique: true,
    partialFilterExpression: { stripeSessionId: { $type: 'string' } },
  }
);
orderSchema.index(
  { stripePaymentIntentId: 1 },
  {
    unique: true,
    partialFilterExpression: { stripePaymentIntentId: { $type: 'string' } },
  }
);

const Order = mongoose.model('Order', orderSchema);
export default Order;

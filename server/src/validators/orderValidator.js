import { z } from 'zod';
import mongoose from 'mongoose';
import { SERVICE_TYPES } from '../models/Order.js';

const objectIdSchema = z
  .string()
  .trim()
  .refine((val) => mongoose.isValidObjectId(val), {
    message: 'Invalid ingredient or resource ID',
  });

const orderPizzaItemSchema = z.object({
  itemType: z.enum(['custom', 'signature']).default('custom'),
  varietyId: objectIdSchema.optional().nullable(),
  baseId: objectIdSchema,
  sauceId: objectIdSchema,
  cheeseId: objectIdSchema,
  vegetableIds: z.array(objectIdSchema).max(12).default([]),
  quantity: z.number().int().min(1).max(20).default(1),
});

export const createCheckoutSchema = z
  .object({
    items: z
      .array(orderPizzaItemSchema)
      .min(1, 'Please add at least one pizza to checkout')
      .max(20),
    serviceType: z.enum(SERVICE_TYPES).default('Delivery'),
    deliveryAddress: z.string().trim().max(300).optional().default(''),
    notes: z.string().trim().max(300).optional().default(''),
  })
  .superRefine((data, ctx) => {
    if (data.serviceType === 'Delivery' && data.deliveryAddress.trim().length < 5) {
      ctx.addIssue({
        code: 'custom',
        path: ['deliveryAddress'],
        message: 'Delivery address (at least 5 characters) is required for Delivery orders.',
      });
    }
  });

export const verifyPaymentSchema = z.object({
  orderId: objectIdSchema,
  razorpay_payment_id: z
    .string()
    .trim()
    .regex(/^pay_[A-Za-z0-9_]{4,40}$/, 'Invalid Razorpay payment ID format'),
  razorpay_signature: z
    .string()
    .trim()
    .regex(/^[a-f0-9]{64}$/i, 'Invalid Razorpay signature format'),
});

export const markFailedPaymentSchema = z.object({
  orderId: objectIdSchema,
  reason: z.string().trim().max(240).optional().default('Payment failed or canceled'),
});

export const devSimulatePaymentSchema = z.object({
  orderId: objectIdSchema,
  outcome: z.enum(['success', 'failure']).default('success'),
  method: z.enum(['upi', 'card', 'netbanking']).default('upi'),
});

export const submitReviewSchema = z.object({
  rating: z.number().int().min(1, 'Rating must be 1 to 5 stars').max(5),
  comment: z
    .string()
    .trim()
    .min(3, 'Please write at least 3 characters in your review')
    .max(500, 'Review cannot exceed 500 characters'),
});

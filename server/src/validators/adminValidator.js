import { z } from 'zod';
import { ORDER_STATUSES } from '../models/Order.js';

export const updateInventorySchema = z
  .object({
    stock: z.number().int().min(0, 'Stock cannot be negative').optional(),
    restockDelta: z
      .number()
      .int()
      .min(1, 'Restock delta must be at least 1')
      .optional(),
    threshold: z.number().int().min(0, 'Threshold cannot be negative').optional(),
    pricePaise: z.number().int().min(0, 'Price cannot be negative').optional(),
    isAvailable: z.boolean().optional(),
  })
  .refine(
    (data) => !(data.stock !== undefined && data.restockDelta !== undefined),
    {
      message: 'Provide either stock or restockDelta, not both.',
    }
  )
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one inventory field must be provided for update.',
  });

export const updateOrderStatusSchema = z.object({
  orderStatus: z.enum(ORDER_STATUSES),
});

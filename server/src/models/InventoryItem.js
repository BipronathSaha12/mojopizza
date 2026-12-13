import mongoose from 'mongoose';

export const INGREDIENT_CATEGORIES = ['base', 'sauce', 'cheese', 'vegetable'];

const inventoryItemSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Ingredient name is required'],
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    category: {
      type: String,
      enum: INGREDIENT_CATEGORIES,
      required: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    pricePaise: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'pricePaise must be an integer',
      },
    },
    stock: {
      type: Number,
      required: true,
      default: 30,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'stock must be an integer',
      },
    },
    threshold: {
      type: Number,
      required: true,
      default: 20,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'threshold must be an integer',
      },
    },
    lowStockAlertSent: {
      type: Boolean,
      default: false,
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

inventoryItemSchema.index({ category: 1, isAvailable: 1, pricePaise: 1 });
inventoryItemSchema.index({ lowStockAlertSent: 1, stock: 1, threshold: 1 });

const InventoryItem = mongoose.model('InventoryItem', inventoryItemSchema);
export default InventoryItem;

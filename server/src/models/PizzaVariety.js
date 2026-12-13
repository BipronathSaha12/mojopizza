import mongoose from 'mongoose';

const pizzaVarietySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      enum: ['Classics', 'Fusion', 'Spicy', 'Gourmet'],
      default: 'Classics',
    },
    tag: {
      type: String,
      default: '2X Toppings',
      trim: true,
    },
    prepMinutes: {
      type: Number,
      default: 22,
      min: 10,
      max: 60,
    },
    rating: {
      type: Number,
      default: 4.7,
      min: 1,
      max: 5,
    },
    isVeg: {
      type: Boolean,
      default: true,
    },
    imageUrl: {
      type: String,
      trim: true,
      default: '/images/pizzas/margherita.jpg',
    },
    base: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'InventoryItem',
      required: true,
    },
    sauce: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'InventoryItem',
      required: true,
    },
    cheese: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'InventoryItem',
      required: true,
    },
    vegetables: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'InventoryItem',
      },
    ],
    surchargePaise: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'surchargePaise must be an integer',
      },
    },
    isFeatured: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

pizzaVarietySchema.index({ isFeatured: 1, category: 1 });

const PizzaVariety = mongoose.model('PizzaVariety', pizzaVarietySchema);
export default PizzaVariety;

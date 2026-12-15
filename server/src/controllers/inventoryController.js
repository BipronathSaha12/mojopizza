import env from '../config/env.js';
import InventoryItem from '../models/InventoryItem.js';
import PizzaVariety from '../models/PizzaVariety.js';
import asyncHandler from '../utils/asyncHandler.js';

let optionsCache = {
  payload: null,
  expiresAt: 0,
};

export function invalidateOptionsCache() {
  optionsCache = { payload: null, expiresAt: 0 };
}

export const getBuilderOptions = asyncHandler(async (_req, res) => {
  const ttlMs = env.optionsCacheTtlMs;
  const now = Date.now();
  if (ttlMs > 0 && optionsCache.payload && now < optionsCache.expiresAt) {
    return res.status(200).json({
      success: true,
      cached: true,
      data: optionsCache.payload,
    });
  }

  const [items, varieties] = await Promise.all([
    InventoryItem.find().sort({ category: 1, pricePaise: 1, name: 1 }).lean(),
    PizzaVariety.find({ isFeatured: true })
      .populate('base')
      .populate('sauce')
      .populate('cheese')
      .populate('vegetables')
      .lean(),
  ]);

  const grouped = {
    base: [],
    sauce: [],
    cheese: [],
    vegetable: [],
  };

  for (const item of items) {
    if (grouped[item.category]) {
      grouped[item.category].push(item);
    }
  }

  const enrichedVarieties = varieties.map((v) => {
    const vegPrice = (v.vegetables || []).reduce(
      (sum, veg) => sum + (veg?.pricePaise || 0),
      0
    );
    const pricePaise =
      (v.base?.pricePaise || 0) +
      (v.sauce?.pricePaise || 0) +
      (v.cheese?.pricePaise || 0) +
      vegPrice +
      (v.surchargePaise || 0);

    const allIngredients = [v.base, v.sauce, v.cheese, ...(v.vegetables || [])].filter(
      Boolean
    );
    const inStock = allIngredients.every(
      (ing) => ing.isAvailable && ing.stock > 0
    );

    return {
      ...v,
      pricePaise,
      inStock,
    };
  });

  const payload = {
    grouped,
    varieties: enrichedVarieties,
  };

  if (ttlMs > 0) {
    optionsCache = {
      payload,
      expiresAt: now + ttlMs,
    };
  } else {
    res.set('Cache-Control', 'no-store');
  }

  return res.status(200).json({
    success: true,
    cached: false,
    data: payload,
  });
});

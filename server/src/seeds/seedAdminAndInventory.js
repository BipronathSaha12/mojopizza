import bcrypt from 'bcryptjs';
import { fileURLToPath } from 'url';
import path from 'path';
import env from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import User from '../models/User.js';
import InventoryItem from '../models/InventoryItem.js';
import PizzaVariety from '../models/PizzaVariety.js';
import Order from '../models/Order.js';

export const SEED_INVENTORY_ITEMS = [
  // 5 Pizza Bases
  {
    name: 'Classic Hand-Tossed Crust',
    slug: 'base-classic-hand-tossed',
    category: 'base',
    description: 'Light, airy artisanal dough baked fresh to golden perfection.',
    pricePaise: 14900,
    stock: 30,
    threshold: 20,
  },
  {
    name: 'Thin & Crispy Artisan Crust',
    slug: 'base-thin-crispy',
    category: 'base',
    description: 'Stone-baked ultra-crisp crust built for 2X toppings.',
    pricePaise: 15900,
    stock: 30,
    threshold: 20,
  },
  {
    name: 'Cheese Burst Stuffed Crust',
    slug: 'base-cheese-burst',
    category: 'base',
    description: 'Molten cheddar-mozzarella pocket sealed inside the crust edge.',
    pricePaise: 21900,
    stock: 30,
    threshold: 20,
  },
  {
    name: 'Whole Wheat Multigrain Base',
    slug: 'base-multigrain',
    category: 'base',
    description: 'Nutty whole wheat & toasted sesame seed crust.',
    pricePaise: 16900,
    stock: 30,
    threshold: 20,
  },
  {
    name: 'Garlic Herb Pan Crust',
    slug: 'base-garlic-herb-pan',
    category: 'base',
    description: 'Thick pan-baked crust brushed with roasted garlic & oregano butter.',
    pricePaise: 17900,
    stock: 30,
    threshold: 20,
  },

  // 5 Sauces
  {
    name: 'Classic San Marzano Marinara',
    slug: 'sauce-san-marzano-marinara',
    category: 'sauce',
    description: 'Slow-simmered vine-ripened tomato sauce with sweet basil.',
    pricePaise: 4900,
    stock: 30,
    threshold: 20,
  },
  {
    name: 'Fiery Peri-Peri Tomato Sauce',
    slug: 'sauce-peri-peri',
    category: 'sauce',
    description: 'Zesty bird-eye chili & roasted garlic spiced pizza sauce.',
    pricePaise: 5900,
    stock: 30,
    threshold: 20,
  },
  {
    name: 'Creamy Makhani Fusion Sauce',
    slug: 'sauce-makhani-fusion',
    category: 'sauce',
    description: 'Velvety spiced tomato butter sauce crafted for Kolkata palates.',
    pricePaise: 6900,
    stock: 30,
    threshold: 20,
  },
  {
    name: 'Smoky Chipotle BBQ Drizzle',
    slug: 'sauce-chipotle-bbq',
    category: 'sauce',
    description: 'Hickory-smoked sweet & tangy chipotle glaze.',
    pricePaise: 5900,
    stock: 30,
    threshold: 20,
  },
  {
    name: 'Fresh Basil Pesto Base',
    slug: 'sauce-basil-pesto',
    category: 'sauce',
    description: 'Aromatic sweet basil, roasted cashew & extra-virgin olive oil.',
    pricePaise: 7900,
    stock: 30,
    threshold: 20,
  },

  // 4 Cheeses
  {
    name: '2X Fresh Buffalo Mozzarella',
    slug: 'cheese-2x-mozzarella',
    category: 'cheese',
    description: 'Signature MOJO double pull-apart mozzarella layer.',
    pricePaise: 8900,
    stock: 30,
    threshold: 20,
  },
  {
    name: 'Aged Cheddar & Mozzarella Blend',
    slug: 'cheese-cheddar-mozzarella',
    category: 'cheese',
    description: 'Sharp aged cheddar balanced with creamy mozzarella.',
    pricePaise: 9900,
    stock: 30,
    threshold: 20,
  },
  {
    name: 'Smoked Gouda & Provolone',
    slug: 'cheese-gouda-provolone',
    category: 'cheese',
    description: 'Rich oak-smoked gourmet cheese duo.',
    pricePaise: 11900,
    stock: 30,
    threshold: 20,
  },
  {
    name: 'Lite Paneer & Herb Cheese',
    slug: 'cheese-paneer-herb',
    category: 'cheese',
    description: 'Crumbled fresh malai paneer blended with Italian herbs.',
    pricePaise: 9500,
    stock: 30,
    threshold: 20,
  },

  // 8 Vegetables
  {
    name: 'Roasted Red Bell Peppers',
    slug: 'veg-red-bell-peppers',
    category: 'vegetable',
    description: 'Char-grilled sweet red capsicum strips.',
    pricePaise: 3500,
    stock: 30,
    threshold: 20,
  },
  {
    name: 'Sweet Golden Corn',
    slug: 'veg-sweet-corn',
    category: 'vegetable',
    description: 'Crisp buttered American sweet corn kernels.',
    pricePaise: 3000,
    stock: 30,
    threshold: 20,
  },
  {
    name: 'Sliced Black Olives',
    slug: 'veg-black-olives',
    category: 'vegetable',
    description: 'Briny Mediterranean black olive rings.',
    pricePaise: 4500,
    stock: 30,
    threshold: 20,
  },
  {
    name: 'Pickled Jalapenos',
    slug: 'veg-jalapenos',
    category: 'vegetable',
    description: 'Tangy, fiery green jalapeno slices.',
    pricePaise: 3500,
    stock: 30,
    threshold: 20,
  },
  {
    name: 'Caramelized Red Onions',
    slug: 'veg-red-onions',
    category: 'vegetable',
    description: 'Crisp sweet red onion rings.',
    pricePaise: 3000,
    stock: 30,
    threshold: 20,
  },
  {
    name: 'Garlic Button Mushrooms',
    slug: 'veg-button-mushrooms',
    category: 'vegetable',
    description: 'Pan-tossed earthy mushrooms with thyme.',
    pricePaise: 4900,
    stock: 30,
    threshold: 20,
  },
  {
    name: 'Sun-Ripened Cherry Tomatoes',
    slug: 'veg-cherry-tomatoes',
    category: 'vegetable',
    description: 'Juicy halved cherry tomatoes roasted in olive oil.',
    pricePaise: 4000,
    stock: 30,
    threshold: 20,
  },
  {
    name: 'Baby Spinach & Fresh Basil',
    slug: 'veg-spinach-basil',
    category: 'vegetable',
    description: 'Tender baby spinach leaves finished with torn basil.',
    pricePaise: 4000,
    stock: 30,
    threshold: 20,
  },
];

export async function seedDatabase({
  resetStock = false,
  preserveExistingPasswords = false,
} = {}) {
  const [adminPasswordHash, demoCustomerPasswordHash] = await Promise.all([
    bcrypt.hash(env.adminSeedPassword, 12),
    bcrypt.hash(env.demoCustomerPassword, 12),
  ]);

  const adminEmail = env.adminSeedEmail.toLowerCase();
  const adminUpdate = preserveExistingPasswords
    ? {
        $set: {
          role: 'admin',
          isVerified: true,
        },
        $setOnInsert: {
          name: 'MOJO Pizza Store Admin',
          email: adminEmail,
          password: adminPasswordHash,
          phone: '+918068172526',
        },
      }
    : {
        $set: {
          name: 'MOJO Pizza Store Admin',
          email: adminEmail,
          password: adminPasswordHash,
          phone: '+918068172526',
          role: 'admin',
          isVerified: true,
        },
      };

  const admin = await User.findOneAndUpdate({ email: adminEmail }, adminUpdate, {
    upsert: true,
    returnDocument: 'after',
  });

  const shouldSeedDemo = env.seedDemoData;

  let demoCustomer = null;
  if (shouldSeedDemo) {
    const demoEmail = env.demoCustomerEmail.toLowerCase();
    const demoUpdate = preserveExistingPasswords
      ? {
          $set: {
            role: 'user',
            isVerified: true,
          },
          $setOnInsert: {
            name: 'Aarav Sen (Demo Customer)',
            email: demoEmail,
            password: demoCustomerPasswordHash,
            phone: '+919830012345',
          },
        }
      : {
          $set: {
            name: 'Aarav Sen (Demo Customer)',
            email: demoEmail,
            password: demoCustomerPasswordHash,
            phone: '+919830012345',
            role: 'user',
            isVerified: true,
          },
        };

    demoCustomer = await User.findOneAndUpdate({ email: demoEmail }, demoUpdate, {
      upsert: true,
      returnDocument: 'after',
    });
  }

  const itemBySlug = {};
  for (const item of SEED_INVENTORY_ITEMS) {
    const updateDoc = resetStock
      ? {
          $set: {
            name: item.name,
            slug: item.slug,
            category: item.category,
            description: item.description,
            pricePaise: item.pricePaise,
            stock: item.stock,
            threshold: item.threshold,
            lowStockAlertSent: false,
            isAvailable: true,
          },
        }
      : {
          $set: {
            name: item.name,
            category: item.category,
            description: item.description,
            pricePaise: item.pricePaise,
          },
          $setOnInsert: {
            slug: item.slug,
            stock: item.stock,
            threshold: item.threshold,
            lowStockAlertSent: false,
            isAvailable: true,
          },
        };

    const doc = await InventoryItem.findOneAndUpdate(
      { slug: item.slug },
      updateDoc,
      { upsert: true, returnDocument: 'after' }
    );
    itemBySlug[item.slug] = doc;
  }

  const signatureVarieties = [
    {
      name: '2X Double Cheese Margherita',
      slug: 'mojo-2x-double-cheese-margherita',
      description:
        'Loaded with 2X fresh buffalo mozzarella, San Marzano marinara, cherry tomatoes & baby basil.',
      category: 'Classics',
      tag: 'Bestseller · 2X Cheese',
      prepMinutes: 20,
      rating: 4.8,
      isVeg: true,
      imageUrl: '/images/pizzas/margherita.jpg',
      base: itemBySlug['base-classic-hand-tossed']._id,
      sauce: itemBySlug['sauce-san-marzano-marinara']._id,
      cheese: itemBySlug['cheese-2x-mozzarella']._id,
      vegetables: [
        itemBySlug['veg-cherry-tomatoes']._id,
        itemBySlug['veg-spinach-basil']._id,
      ],
      surchargePaise: 0,
      isFeatured: true,
    },
    {
      name: '2X Kolkata Makhani Paneer Feast',
      slug: 'mojo-2x-makhani-paneer-feast',
      description:
        'Creamy Makhani fusion sauce topped with paneer-herb cheese, red bell peppers, sweet corn & red onions.',
      category: 'Fusion',
      tag: 'Kolkata Favorite',
      prepMinutes: 22,
      rating: 4.9,
      isVeg: true,
      imageUrl: '/images/pizzas/makhani-paneer.jpg',
      base: itemBySlug['base-garlic-herb-pan']._id,
      sauce: itemBySlug['sauce-makhani-fusion']._id,
      cheese: itemBySlug['cheese-paneer-herb']._id,
      vegetables: [
        itemBySlug['veg-red-bell-peppers']._id,
        itemBySlug['veg-sweet-corn']._id,
        itemBySlug['veg-red-onions']._id,
      ],
      surchargePaise: 0,
      isFeatured: true,
    },
    {
      name: '2X Fiery Peri-Peri Volcano',
      slug: 'mojo-2x-peri-peri-volcano',
      description:
        'Cheese burst crust layered with fiery peri-peri sauce, cheddar blend, jalapenos, bell peppers & olives.',
      category: 'Spicy',
      tag: 'Spicy · 2X Toppings',
      prepMinutes: 24,
      rating: 4.7,
      isVeg: true,
      imageUrl: '/images/pizzas/peri-peri-volcano.jpg',
      base: itemBySlug['base-cheese-burst']._id,
      sauce: itemBySlug['sauce-peri-peri']._id,
      cheese: itemBySlug['cheese-cheddar-mozzarella']._id,
      vegetables: [
        itemBySlug['veg-jalapenos']._id,
        itemBySlug['veg-red-bell-peppers']._id,
        itemBySlug['veg-black-olives']._id,
      ],
      surchargePaise: 0,
      isFeatured: true,
    },
    {
      name: '2X Truffle Mushroom & Gouda',
      slug: 'mojo-2x-truffle-mushroom-gouda',
      description:
        'Thin artisan crust with fresh basil pesto, smoked gouda, garlic button mushrooms & baby spinach.',
      category: 'Gourmet',
      tag: 'Chef Special',
      prepMinutes: 23,
      rating: 4.8,
      isVeg: true,
      imageUrl: '/images/pizzas/truffle-mushroom.jpg',
      base: itemBySlug['base-thin-crispy']._id,
      sauce: itemBySlug['sauce-basil-pesto']._id,
      cheese: itemBySlug['cheese-gouda-provolone']._id,
      vegetables: [
        itemBySlug['veg-button-mushrooms']._id,
        itemBySlug['veg-spinach-basil']._id,
        itemBySlug['veg-black-olives']._id,
      ],
      surchargePaise: 0,
      isFeatured: true,
    },
    {
      name: '2X Smoky Chipotle Corn & Jalapeno',
      slug: 'mojo-2x-chipotle-corn-jalapeno',
      description:
        'Whole wheat multigrain base with smoky chipotle BBQ glaze, cheddar-mozzarella, sweet corn & jalapenos.',
      category: 'Spicy',
      tag: 'Smoky Crunch',
      prepMinutes: 21,
      rating: 4.6,
      isVeg: true,
      imageUrl: '/images/pizzas/chipotle-corn.jpg',
      base: itemBySlug['base-multigrain']._id,
      sauce: itemBySlug['sauce-chipotle-bbq']._id,
      cheese: itemBySlug['cheese-cheddar-mozzarella']._id,
      vegetables: [
        itemBySlug['veg-sweet-corn']._id,
        itemBySlug['veg-jalapenos']._id,
        itemBySlug['veg-red-onions']._id,
      ],
      surchargePaise: 0,
      isFeatured: true,
    },
    {
      name: '2X Golden Corn & Cheese Burst',
      slug: 'mojo-2x-golden-corn-cheese-burst',
      description:
        'Molten cheese burst crust loaded with San Marzano marinara, double mozzarella, golden corn & roasted peppers.',
      category: 'Classics',
      tag: 'Kids & Family Hit',
      prepMinutes: 22,
      rating: 4.8,
      isVeg: true,
      imageUrl: '/images/pizzas/golden-corn-burst.jpg',
      base: itemBySlug['base-cheese-burst']._id,
      sauce: itemBySlug['sauce-san-marzano-marinara']._id,
      cheese: itemBySlug['cheese-2x-mozzarella']._id,
      vegetables: [
        itemBySlug['veg-sweet-corn']._id,
        itemBySlug['veg-red-bell-peppers']._id,
      ],
      surchargePaise: 0,
      isFeatured: true,
    },
    {
      name: '2X Pesto Garden Medley',
      slug: 'mojo-2x-pesto-garden-medley',
      description:
        'Multigrain crust brushed with basil pesto, fresh mozzarella, cherry tomatoes, spinach, olives & mushrooms.',
      category: 'Gourmet',
      tag: 'Garden Fresh',
      prepMinutes: 20,
      rating: 4.7,
      isVeg: true,
      imageUrl: '/images/pizzas/pesto-garden.jpg',
      base: itemBySlug['base-multigrain']._id,
      sauce: itemBySlug['sauce-basil-pesto']._id,
      cheese: itemBySlug['cheese-2x-mozzarella']._id,
      vegetables: [
        itemBySlug['veg-cherry-tomatoes']._id,
        itemBySlug['veg-spinach-basil']._id,
        itemBySlug['veg-black-olives']._id,
        itemBySlug['veg-button-mushrooms']._id,
      ],
      surchargePaise: 0,
      isFeatured: true,
    },
    {
      name: '2X Garlic Pan BBQ Paneer',
      slug: 'mojo-2x-garlic-pan-bbq-paneer',
      description:
        'Garlic herb pan crust layered with smoky chipotle BBQ drizzle, herb paneer cheese, red onions & bell peppers.',
      category: 'Fusion',
      tag: '2X Paneer',
      prepMinutes: 24,
      rating: 4.8,
      isVeg: true,
      imageUrl: '/images/pizzas/bbq-paneer.jpg',
      base: itemBySlug['base-garlic-herb-pan']._id,
      sauce: itemBySlug['sauce-chipotle-bbq']._id,
      cheese: itemBySlug['cheese-paneer-herb']._id,
      vegetables: [
        itemBySlug['veg-red-onions']._id,
        itemBySlug['veg-red-bell-peppers']._id,
        itemBySlug['veg-sweet-corn']._id,
      ],
      surchargePaise: 0,
      isFeatured: true,
    },
  ];

  const seededVarieties = [];
  for (const variety of signatureVarieties) {
    const doc = await PizzaVariety.findOneAndUpdate(
      { slug: variety.slug },
      { $set: variety },
      { upsert: true, returnDocument: 'after' }
    );
    seededVarieties.push(doc);
  }

  // Seed one sample paid order idempotently in non-production (or when SEED_DEMO_DATA=true)
  if (shouldSeedDemo && demoCustomer) {
    const sampleBase = itemBySlug['base-garlic-herb-pan'];
    const sampleSauce = itemBySlug['sauce-makhani-fusion'];
    const sampleCheese = itemBySlug['cheese-paneer-herb'];
    const sampleVeg1 = itemBySlug['veg-red-bell-peppers'];
    const sampleVeg2 = itemBySlug['veg-sweet-corn'];
    const sampleUnitPaise =
      sampleBase.pricePaise +
      sampleSauce.pricePaise +
      sampleCheese.pricePaise +
      sampleVeg1.pricePaise +
      sampleVeg2.pricePaise;

    await Order.findOneAndUpdate(
      { orderNumber: 'MOJO-DEMO-1001' },
      {
        $setOnInsert: {
          orderNumber: 'MOJO-DEMO-1001',
          user: demoCustomer._id,
          items: [
            {
              itemType: 'signature',
              varietyId: seededVarieties[1]?._id || null,
              title: '2X Kolkata Makhani Paneer Feast',
              base: {
                itemId: sampleBase._id,
                name: sampleBase.name,
                pricePaise: sampleBase.pricePaise,
              },
              sauce: {
                itemId: sampleSauce._id,
                name: sampleSauce.name,
                pricePaise: sampleSauce.pricePaise,
              },
              cheese: {
                itemId: sampleCheese._id,
                name: sampleCheese.name,
                pricePaise: sampleCheese.pricePaise,
              },
              vegetables: [
                {
                  itemId: sampleVeg1._id,
                  name: sampleVeg1.name,
                  pricePaise: sampleVeg1.pricePaise,
                },
                {
                  itemId: sampleVeg2._id,
                  name: sampleVeg2.name,
                  pricePaise: sampleVeg2.pricePaise,
                },
              ],
              surchargePaise: 0,
              quantity: 1,
              unitPricePaise: sampleUnitPaise,
              lineTotalPaise: sampleUnitPaise,
            },
          ],
          serviceType: 'Delivery',
          deliveryAddress: '1 Ground Floor, 8, A/8, Jessore Rd, Kolkata 700080',
          notes: 'Demo seeded order for kitchen & live tracker walkthrough',
          totalPaise: sampleUnitPaise,
          currency: 'INR',
          paymentProvider: 'stripe_sandbox',
          paymentStatus: 'paid',
          inventoryDeducted: true,
          orderStatus: 'In Kitchen',
          stripeSessionId: 'cs_demo_seed_1001',
          stripePaymentIntentId: 'pi_demo_seed_1001',
          paymentMethod: 'sandbox_card',
          adminApproved: true,
          approvedAt: new Date(),
          kitchenToken: 'TKN-1001',
          receiptNumber: 'RCPT-DEMO-1001',
          paidAt: new Date(),
        },
      },
      { upsert: true, returnDocument: 'after' }
    );
  }

  return {
    adminId: admin._id.toString(),
    demoCustomerId: demoCustomer ? demoCustomer._id.toString() : null,
    inventoryCount: Object.keys(itemBySlug).length,
    varietyCount: seededVarieties.length,
  };
}

const isDirectExecution =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  (async () => {
    try {
      await connectDB();
      const summary = await seedDatabase();
      console.log('Seed completed successfully:', summary);
      await disconnectDB();
      process.exit(0);
    } catch (error) {
      console.error('Seed failed:', error);
      await disconnectDB();
      process.exit(1);
    }
  })();
}

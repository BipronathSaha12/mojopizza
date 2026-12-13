import cron from 'node-cron';
import env from '../config/env.js';
import InventoryItem from '../models/InventoryItem.js';
import { sendLowStockAlertEmail } from '../services/emailService.js';

export async function runLowStockCheck() {
  const lowStockItems = await InventoryItem.find({
    $expr: { $lt: ['$stock', '$threshold'] },
    lowStockAlertSent: false,
  })
    .sort({ category: 1, stock: 1 })
    .lean();

  if (lowStockItems.length === 0) {
    return { alertedCount: 0, items: [] };
  }

  await sendLowStockAlertEmail({ items: lowStockItems });

  const ids = lowStockItems.map((item) => item._id);
  await InventoryItem.updateMany(
    { _id: { $in: ids } },
    { $set: { lowStockAlertSent: true } }
  );

  return { alertedCount: lowStockItems.length, items: lowStockItems };
}

export function startLowStockCron() {
  const schedule = cron.validate(env.lowStockCronSchedule)
    ? env.lowStockCronSchedule
    : '*/15 * * * *';

  const task = cron.schedule(schedule, async () => {
    try {
      const result = await runLowStockCheck();
      if (result.alertedCount > 0 && env.nodeEnv !== 'test') {
        console.info(
          `[LowStockCron] Sent alert for ${result.alertedCount} item(s).`
        );
      }
    } catch (err) {
      console.error('[LowStockCron] Error checking low stock:', err.message);
    }
  });

  return task;
}

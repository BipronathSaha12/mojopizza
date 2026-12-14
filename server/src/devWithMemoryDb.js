import http from 'http';
import env from './config/env.js';
import { disconnectDB } from './config/db.js';
import { connectLocalOrMemoryDb } from './config/devDb.js';
import { logMailStartupStatus } from './config/mail.js';
import { createApp } from './app.js';
import { initSocketServer } from './sockets/index.js';
import { startLowStockCron } from './jobs/lowStockCron.js';
import Order from './models/Order.js';
import WebhookEvent from './models/WebhookEvent.js';
import { seedDatabase } from './seeds/seedAdminAndInventory.js';

async function bootstrap() {
  const { memoryServer } = await connectLocalOrMemoryDb();
  const seedSummary = await seedDatabase();
  await Promise.all([Order.syncIndexes(), WebhookEvent.syncIndexes()]);
  console.log('[Seed] Database ready:', seedSummary);
  await logMailStartupStatus();

  const app = createApp();
  const httpServer = http.createServer(app);

  const io = initSocketServer(httpServer);
  app.set('io', io);

  const cronTask = startLowStockCron();

  httpServer.listen(env.port, () => {
    console.log(
      `MOJO Pizza - 2X Toppings API listening on http://localhost:${env.port} (${env.nodeEnv})`
    );
  });

  const shutdown = async (signal) => {
    console.log(`\nReceived ${signal}. Shutting down gracefully...`);
    cronTask?.stop();
    io.close();
    httpServer.close(async () => {
      await disconnectDB();
      await memoryServer?.stop();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('Failed to start standalone dev server:', err);
  process.exit(1);
});

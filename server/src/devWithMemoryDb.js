import fs from 'fs';
import path from 'path';
import http from 'http';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import env from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { logMailStartupStatus } from './config/mail.js';
import { createApp } from './app.js';
import { initSocketServer } from './sockets/index.js';
import { startLowStockCron } from './jobs/lowStockCron.js';
import { seedDatabase } from './seeds/seedAdminAndInventory.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const LOCAL_MONGO_DATA_DIR = path.resolve(__dirname, '../.mongo-data');

async function connectLocalOrMemoryDb() {
  try {
    mongoose.set('strictQuery', true);
    await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 2000 });
    console.log(`[DB] Connected to local MongoDB at ${env.mongoUri}`);
    return { memoryServer: null };
  } catch {
    console.log(
      '[DB] No local MongoDB daemon detected on port 27017. Starting persistent embedded MongoDB for local dev...'
    );
    fs.mkdirSync(LOCAL_MONGO_DATA_DIR, { recursive: true });
    let memoryServer;
    try {
      memoryServer = await MongoMemoryServer.create({
        instance: {
          dbPath: LOCAL_MONGO_DATA_DIR,
          storageEngine: 'wiredTiger',
        },
      });
    } catch {
      memoryServer = await MongoMemoryServer.create();
    }
    await connectDB(memoryServer.getUri('pizzaburg_wari'));
    console.log(`[DB] Connected to persistent embedded MongoDB (${LOCAL_MONGO_DATA_DIR}).`);
    return { memoryServer };
  }
}

async function bootstrap() {
  const { memoryServer } = await connectLocalOrMemoryDb();
  const seedSummary = await seedDatabase();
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

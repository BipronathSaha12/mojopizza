import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import env from './env.js';
import { connectDB } from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const LOCAL_MONGO_DATA_DIR = path.resolve(__dirname, '../../.mongo-data');

/**
 * Connects to a local/configured MongoDB instance if reachable; otherwise starts
 * a persistent embedded MongoDB instance backed by server/.mongo-data.
 */
export async function connectLocalOrMemoryDb() {
  try {
    mongoose.set('strictQuery', true);
    await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 1500 });
    console.log(`[DB] Connected to MongoDB at ${env.mongoUri}`);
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

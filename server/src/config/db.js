import dns from 'node:dns';
import mongoose from 'mongoose';
import env from './env.js';

let listenersAttached = false;

export async function connectDB(uri = env.mongoUri) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  mongoose.set('strictQuery', true);

  if (!listenersAttached) {
    listenersAttached = true;
    mongoose.connection.on('error', (err) => {
      console.error('[DB] MongoDB connection error:', err.message);
    });
    mongoose.connection.on('disconnected', () => {
      if (env.nodeEnv !== 'test') {
        console.warn('[DB] MongoDB disconnected.');
      }
    });
  }

  const connectOptions = {
    maxPoolSize: env.mongoMaxPoolSize,
    minPoolSize: env.mongoMinPoolSize,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
    maxIdleTimeMS: 30000,
    retryWrites: true,
    w: 'majority',
  };

  try {
    await mongoose.connect(uri, connectOptions);
  } catch (err) {
    const isSrvRefused =
      uri.startsWith('mongodb+srv://') &&
      err?.code === 'ECONNREFUSED' &&
      err?.syscall === 'querySrv';

    if (!isSrvRefused) {
      throw err;
    }

    // Windows local/ISP DNS resolvers often refuse _mongodb._tcp SRV queries; fall back to public resolvers
    console.warn(
      '[DB] Local DNS refused MongoDB SRV lookup; retrying with public DNS resolvers (1.1.1.1, 8.8.8.8)...'
    );
    dns.setServers(['1.1.1.1', '8.8.8.8']);
    await mongoose.connect(uri, connectOptions);
  }

  return mongoose.connection;
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

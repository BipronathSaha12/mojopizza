import bcrypt from 'bcryptjs';
import path from 'path';
import { fileURLToPath } from 'url';
import env from '../config/env.js';
import { disconnectDB } from '../config/db.js';
import { connectLocalOrMemoryDb } from '../config/devDb.js';
import User from '../models/User.js';

export const DEFAULT_TEST_USER_COUNT = 50;
export const DEFAULT_TEST_USER_PASSWORD =
  process.env.TEST_USER_SEED_PASSWORD || 'TestUser@Mojo2026!';

const FIRST_NAMES = [
  'Aarav',
  'Ananya',
  'Rohan',
  'Priya',
  'Vikram',
  'Sneha',
  'Arjun',
  'Meera',
  'Kabir',
  'Ishita',
];

const LAST_NAMES = [
  'Sen',
  'Das',
  'Roy',
  'Bose',
  'Ghosh',
  'Chatterjee',
  'Banerjee',
  'Mukherjee',
  'Dutta',
  'Saha',
];

/**
 * Builds deterministic, realistic test customer records for QA and load testing.
 */
export function buildTestUserRecords(count = DEFAULT_TEST_USER_COUNT, passwordHash) {
  const users = [];
  for (let i = 1; i <= count; i += 1) {
    const padded = String(i).padStart(2, '0');
    const first = FIRST_NAMES[(i - 1) % FIRST_NAMES.length];
    const last = LAST_NAMES[Math.floor((i - 1) / FIRST_NAMES.length) % LAST_NAMES.length];
    users.push({
      name: `${first} ${last} (Test ${padded})`,
      email: `testuser${padded}@mojopizza.test`,
      password: passwordHash,
      phone: `+91983001${String(i).padStart(4, '0')}`,
      role: 'user',
      isVerified: true,
    });
  }
  return users;
}

/**
 * Idempotently seeds N verified customer accounts for testing.
 * Blocked in production unless ALLOW_TEST_USER_SEED=true is explicitly set.
 */
export async function seedTestUsers({
  count = DEFAULT_TEST_USER_COUNT,
  password = DEFAULT_TEST_USER_PASSWORD,
  allowInProduction = process.env.ALLOW_TEST_USER_SEED === 'true',
} = {}) {
  if (env.nodeEnv === 'production' && !allowInProduction) {
    throw new Error(
      'Refusing to seed test users in production (set ALLOW_TEST_USER_SEED=true to override).'
    );
  }

  const total = Math.max(1, Math.min(500, Number(count) || DEFAULT_TEST_USER_COUNT));
  const passwordHash = await bcrypt.hash(password, 12);
  const records = buildTestUserRecords(total, passwordHash);

  const operations = records.map((user) => ({
    updateOne: {
      filter: { email: user.email },
      update: {
        $set: {
          name: user.name,
          email: user.email,
          password: user.password,
          phone: user.phone,
          role: 'user',
          isVerified: true,
        },
        $unset: {
          verificationTokenHash: '',
          verificationTokenExpires: '',
        },
      },
      upsert: true,
    },
  }));

  const result = await User.bulkWrite(operations, { ordered: false });

  return {
    requestedCount: total,
    insertedCount: result.upsertedCount || 0,
    modifiedCount: result.modifiedCount || 0,
    matchedCount: result.matchedCount || 0,
    emailRange: `testuser01@mojopizza.test .. testuser${String(total).padStart(2, '0')}@mojopizza.test`,
  };
}

const isDirectExecution =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  (async () => {
    let memoryServer = null;
    try {
      const conn = await connectLocalOrMemoryDb();
      memoryServer = conn.memoryServer;
      const argCount = Number.parseInt(process.argv[2], 10);
      const summary = await seedTestUsers({
        count: Number.isFinite(argCount) && argCount > 0 ? argCount : DEFAULT_TEST_USER_COUNT,
      });
      console.log('Test users seeded successfully:', summary);
      await disconnectDB();
      await memoryServer?.stop();
      process.exit(0);
    } catch (error) {
      console.error('Failed to seed test users:', error);
      await disconnectDB();
      await memoryServer?.stop();
      process.exit(1);
    }
  })();
}

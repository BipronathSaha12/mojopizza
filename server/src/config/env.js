import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function cleanEnvValue(value, fallback = '') {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) return fallback;
  return trimmed.replace(/^(['"])(.*)\1$/, '$2').trim();
}

const rawClientUrls = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((u) => u.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/pizzaburg_wari',
  mongoMaxPoolSize: Number(process.env.MONGO_MAX_POOL_SIZE) || 100,
  mongoMinPoolSize: Number(process.env.MONGO_MIN_POOL_SIZE) || 5,
  clientUrl: rawClientUrls[0] || 'http://localhost:5173',
  clientOrigins: rawClientUrls.length ? rawClientUrls : ['http://localhost:5173'],
  jwtSecret:
    process.env.JWT_SECRET ||
    (process.env.NODE_ENV === 'production'
      ? ''
      : 'dev_only_fallback_jwt_secret_change_in_production_64chars'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  stripeSecretKey: process.env.STRIPE_SECRET_KEY || 'sk_test_replace_me',
  stripePublishableKey: process.env.STRIPE_PUBLISHABLE_KEY || 'pk_test_replace_me',
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || 'whsec_replace_me',
  mailProvider: cleanEnvValue(process.env.MAIL_PROVIDER, 'auto').toLowerCase(),
  resendApiKey: cleanEnvValue(process.env.RESEND_API_KEY),
  brevoApiKey: cleanEnvValue(process.env.BREVO_API_KEY),
  smtpService: cleanEnvValue(process.env.SMTP_SERVICE),
  smtpHost: cleanEnvValue(process.env.SMTP_HOST, 'smtp.ethereal.email'),
  smtpPort: Number(process.env.SMTP_PORT) || 587,
  smtpSecure: process.env.SMTP_SECURE === 'true',
  smtpUser: cleanEnvValue(process.env.SMTP_USER),
  smtpPass: cleanEnvValue(process.env.SMTP_PASS),
  emailFrom: cleanEnvValue(
    process.env.EMAIL_FROM,
    'MOJO Pizza - 2X Toppings <no-reply@mojopizza.local>'
  ),
  emailCooldownSeconds: Number(process.env.EMAIL_COOLDOWN_SECONDS ?? 60),
  autoVerifyWhenNoMail: process.env.AUTO_VERIFY_WHEN_NO_MAIL === 'true',
  autoSeedOnBoot: process.env.AUTO_SEED_ON_BOOT !== 'false',
  seedDemoData:
    process.env.NODE_ENV !== 'production' || process.env.SEED_DEMO_DATA === 'true',
  adminAlertEmail: process.env.ADMIN_ALERT_EMAIL || 'admin@pizzaburgwari.com',
  lowStockCronSchedule: process.env.LOW_STOCK_CRON_SCHEDULE || '*/15 * * * *',
  optionsCacheTtlMs: Math.max(0, Number(process.env.OPTIONS_CACHE_TTL_MS ?? 0) || 0),
  adminSeedEmail: process.env.ADMIN_SEED_EMAIL || 'admin@pizzaburgwari.com',
  adminSeedPassword: process.env.ADMIN_SEED_PASSWORD || 'Admin@Wari2026!',
  demoCustomerEmail:
    process.env.DEMO_CUSTOMER_EMAIL || 'customer@mojopizza.demo',
  demoCustomerPassword:
    process.env.DEMO_CUSTOMER_PASSWORD || 'Customer@Mojo2026!',
};

if (env.nodeEnv === 'production') {
  if (
    !env.jwtSecret ||
    env.jwtSecret.length < 32 ||
    env.jwtSecret.includes('replace_with') ||
    env.jwtSecret.includes('dev_only_fallback')
  ) {
    throw new Error(
      'Production boot aborted: JWT_SECRET must be a strong secret (>= 32 chars) and not a placeholder.'
    );
  }

  const validStripeKey =
    /^(sk|rk)_(live|test)_[A-Za-z0-9]+/.test(env.stripeSecretKey) &&
    !env.stripeSecretKey.includes('replace_me');

  if (!validStripeKey) {
    throw new Error(
      'Production boot aborted: STRIPE_SECRET_KEY must be a valid Stripe secret key and not a placeholder.'
    );
  }

  const validWebhookSecret =
    env.stripeWebhookSecret.startsWith('whsec_') &&
    env.stripeWebhookSecret.length >= 16 &&
    !env.stripeWebhookSecret.includes('replace_me');

  if (!validWebhookSecret) {
    throw new Error(
      'Production boot aborted: STRIPE_WEBHOOK_SECRET must be a valid whsec_ secret in production.'
    );
  }
}

export default env;

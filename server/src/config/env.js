import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const rawClientUrls = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((u) => u.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/pizzaburg_wari',
  clientUrl: rawClientUrls[0] || 'http://localhost:5173',
  clientOrigins: rawClientUrls.length ? rawClientUrls : ['http://localhost:5173'],
  jwtSecret:
    process.env.JWT_SECRET ||
    (process.env.NODE_ENV === 'production'
      ? ''
      : 'dev_only_fallback_jwt_secret_change_in_production_64chars'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || 'rzp_test_replace_me',
  razorpayKeySecret:
    process.env.RAZORPAY_KEY_SECRET || 'replace_with_razorpay_test_secret',
  razorpayWebhookSecret:
    process.env.RAZORPAY_WEBHOOK_SECRET || 'replace_with_razorpay_webhook_secret',
  mailProvider: (process.env.MAIL_PROVIDER || 'auto').toLowerCase(),
  resendApiKey: process.env.RESEND_API_KEY || '',
  smtpHost: process.env.SMTP_HOST || 'smtp.ethereal.email',
  smtpPort: Number(process.env.SMTP_PORT) || 587,
  smtpSecure: process.env.SMTP_SECURE === 'true',
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
  emailFrom:
    process.env.EMAIL_FROM ||
    '"MOJO Pizza - 2X Toppings" <no-reply@mojopizza.local>',
  emailCooldownSeconds: Number(process.env.EMAIL_COOLDOWN_SECONDS ?? 60),
  adminAlertEmail: process.env.ADMIN_ALERT_EMAIL || 'admin@pizzaburgwari.com',
  lowStockCronSchedule: process.env.LOW_STOCK_CRON_SCHEDULE || '*/15 * * * *',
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

  const hasRazorpayKeys =
    Boolean(env.razorpayKeyId) &&
    !env.razorpayKeyId.includes('replace_me') &&
    Boolean(env.razorpayKeySecret) &&
    !env.razorpayKeySecret.includes('replace_with');

  if (
    hasRazorpayKeys &&
    (!env.razorpayWebhookSecret ||
      env.razorpayWebhookSecret.length < 16 ||
      env.razorpayWebhookSecret.includes('replace_with'))
  ) {
    throw new Error(
      'Production boot aborted: RAZORPAY_WEBHOOK_SECRET must be configured and not a placeholder when Razorpay is enabled.'
    );
  }
}

export default env;

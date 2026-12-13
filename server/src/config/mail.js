import nodemailer from 'nodemailer';
import env from './env.js';

let cachedTransporter = null;
let cachedTransportMode = null;

export function isResendConfigured() {
  return (
    Boolean(env.resendApiKey) &&
    !env.resendApiKey.includes('replace_with')
  );
}

export function isSmtpConfigured() {
  return (
    Boolean(env.smtpUser) &&
    Boolean(env.smtpPass) &&
    !env.smtpUser.includes('replace_with') &&
    !env.smtpPass.includes('replace_with')
  );
}

export function isRealEmailConfigured() {
  if (env.mailProvider === 'resend') return isResendConfigured();
  if (env.mailProvider === 'smtp') return isSmtpConfigured();
  if (env.mailProvider === 'ethereal' || env.mailProvider === 'json') return false;
  return isResendConfigured() || isSmtpConfigured();
}

export function resolveMailProvider() {
  if (env.mailProvider === 'resend' && isResendConfigured()) return 'resend';
  if (env.mailProvider === 'smtp' && isSmtpConfigured()) return 'smtp';
  if (env.mailProvider === 'json') return 'json';

  if (env.mailProvider === 'auto') {
    if (isResendConfigured()) return 'resend';
    if (isSmtpConfigured()) return 'smtp';
  }

  return env.nodeEnv === 'development' ? 'ethereal' : 'json';
}

export async function getMailTransporter() {
  const provider = resolveMailProvider();

  if (provider === 'resend') {
    return { transporter: null, mode: 'resend' };
  }

  if (cachedTransporter && cachedTransportMode === provider) {
    return { transporter: cachedTransporter, mode: cachedTransportMode };
  }

  if (provider === 'smtp') {
    // Pooled SMTP prevents opening a fresh TLS handshake for every user request under load
    cachedTransporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpSecure,
      pool: true,
      maxConnections: 5,
      maxMessages: 100,
      rateDelta: 1000,
      rateLimit: 10,
      auth: {
        user: env.smtpUser,
        pass: env.smtpPass,
      },
    });
    cachedTransportMode = 'smtp';
    return { transporter: cachedTransporter, mode: cachedTransportMode };
  }

  if (provider === 'ethereal') {
    try {
      const testAccount = await nodemailer.createTestAccount();
      cachedTransporter = nodemailer.createTransport({
        host: testAccount.smtp.host,
        port: testAccount.smtp.port,
        secure: testAccount.smtp.secure,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass,
        },
      });
      cachedTransportMode = 'ethereal';
      console.info(
        `[Mail] No production mail provider configured. Using temporary Ethereal inbox (${testAccount.user}).`
      );
      return { transporter: cachedTransporter, mode: cachedTransportMode };
    } catch {
      // Offline fallback to local JSON transport
    }
  }

  cachedTransporter = nodemailer.createTransport({
    jsonTransport: true,
  });
  cachedTransportMode = 'json';
  return { transporter: cachedTransporter, mode: cachedTransportMode };
}

export async function logMailStartupStatus() {
  const provider = resolveMailProvider();

  if (provider === 'resend') {
    console.info('[Mail] Transactional email ready via Resend HTTPS API.');
    return;
  }

  if (provider === 'smtp') {
    try {
      const { transporter } = await getMailTransporter();
      await transporter.verify();
      console.info(
        `[Mail] Pooled SMTP verified (${env.smtpHost}:${env.smtpPort} as ${env.smtpUser}).`
      );
    } catch (err) {
      console.error(`[Mail] SMTP verification failed: ${err.message}`);
    }
    return;
  }

  console.warn(
    '[Mail] Production mail provider NOT configured (set RESEND_API_KEY or SMTP_USER/SMTP_PASS in server/.env). Emails will NOT reach real user inboxes.'
  );
}

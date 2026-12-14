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

export function isBrevoConfigured() {
  return (
    Boolean(env.brevoApiKey) &&
    !env.brevoApiKey.includes('replace_with')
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
  if (env.mailProvider === 'brevo') return isBrevoConfigured();
  if (env.mailProvider === 'smtp') return isSmtpConfigured();
  if (
    env.mailProvider === 'ethereal' ||
    env.mailProvider === 'json' ||
    env.mailProvider === 'none'
  ) {
    return false;
  }
  return isResendConfigured() || isBrevoConfigured() || isSmtpConfigured();
}

export function resolveMailProvider() {
  if (env.mailProvider === 'resend' && isResendConfigured()) return 'resend';
  if (env.mailProvider === 'brevo' && isBrevoConfigured()) return 'brevo';
  if (env.mailProvider === 'smtp' && isSmtpConfigured()) return 'smtp';
  if (env.mailProvider === 'json' || env.mailProvider === 'none') return 'json';

  if (env.mailProvider === 'auto') {
    if (isResendConfigured()) return 'resend';
    if (isBrevoConfigured()) return 'brevo';
    if (isSmtpConfigured()) return 'smtp';
  }

  return env.nodeEnv === 'development' ? 'ethereal' : 'json';
}

export async function getMailTransporter() {
  const provider = resolveMailProvider();

  if (provider === 'resend' || provider === 'brevo') {
    return { transporter: null, mode: provider };
  }

  if (cachedTransporter && cachedTransportMode === provider) {
    return { transporter: cachedTransporter, mode: cachedTransportMode };
  }

  if (provider === 'smtp') {
    const isGmail =
      env.smtpService.toLowerCase() === 'gmail' ||
      env.smtpHost.toLowerCase().includes('gmail');
    const smtpPass = isGmail ? env.smtpPass.replace(/\s+/g, '') : env.smtpPass;

    // Pooled SMTP prevents opening a fresh TLS handshake for every user request under load
    cachedTransporter = nodemailer.createTransport({
      ...(env.smtpService
        ? { service: env.smtpService }
        : {
          host: env.smtpHost,
          port: env.smtpPort,
          secure: env.smtpSecure,
        }),
      pool: true,
      maxConnections: 5,
      maxMessages: 100,
      rateDelta: 1000,
      rateLimit: 10,
      connectionTimeout: 6000,
      greetingTimeout: 6000,
      socketTimeout: 10000,
      auth: {
        user: env.smtpUser,
        pass: smtpPass,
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

  if (provider === 'brevo') {
    console.info('[Mail] Transactional email ready via Brevo HTTPS API (port 443).');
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
      console.error(
        `[Mail] SMTP verification failed (${err.message}). If deploying on Render Free Tier where outbound SMTP ports 587/465 are blocked, use BREVO_API_KEY or RESEND_API_KEY over HTTPS.`
      );
    }
    return;
  }

  if (env.nodeEnv === 'production' && env.autoVerifyWhenNoMail) {
    console.info(
      `[Mail] No external mail provider configured (MAIL_PROVIDER=${env.mailProvider}); AUTO_VERIFY_WHEN_NO_MAIL=true is active for immediate customer activation.`
    );
    return;
  }

  console.warn(
    '[Mail] Production mail provider NOT configured (set BREVO_API_KEY, RESEND_API_KEY, or SMTP_USER/SMTP_PASS).'
  );
}

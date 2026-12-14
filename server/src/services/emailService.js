import nodemailer from 'nodemailer';
import env from '../config/env.js';
import { getMailTransporter, isRealEmailConfigured } from '../config/mail.js';

const STORE_FOOTER = `
  <hr style="border:none;border-top:1px solid #eadcd0;margin:24px 0;" />
  <p style="font-size:12px;color:#6b5b53;margin:0;">
    <strong>MOJO Pizza - 2X Toppings</strong><br/>
    1 Ground Floor, 8, A/8, Jessore Rd, K.B.Sarani, Shibrenu Apartment, Ward Number 21, Kolkata, North Dumdum, West Bengal 700080, India<br/>
    Open Daily: 11:00 AM – 2:00 AM | Phone: +918068172526
  </p>
`;

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseSenderAddress(rawFrom) {
  const str = String(rawFrom || '').trim();
  const match = str.match(/^(.*?)\s*<([^>]+)>$/);
  if (match) {
    return {
      name: match[1].replace(/^["']|["']$/g, '').trim() || 'MOJO Pizza - 2X Toppings',
      email: match[2].trim(),
    };
  }
  return {
    name: 'MOJO Pizza - 2X Toppings',
    email: str || 'no-reply@mojopizza.local',
  };
}

async function sendViaResend({ to, subject, html, text }) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: env.emailFrom,
      to: Array.isArray(to) ? to : [to],
      subject,
      html,
      text,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    let detail = errText;
    try {
      const parsed = JSON.parse(errText);
      detail = parsed?.message || errText;
    } catch {
      // keep raw text
    }
    const error = new Error(`Resend API error (${response.status}): ${detail}`);
    error.retryable = response.status === 429 || response.status >= 500;
    throw error;
  }

  const data = await response.json();
  return {
    messageId: data.id,
    transport: 'resend',
    previewUrl: null,
  };
}

async function sendViaBrevo({ to, subject, html, text }) {
  const sender = parseSenderAddress(env.emailFrom);
  const recipients = (Array.isArray(to) ? to : [to]).map((email) => ({ email }));

  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': env.brevoApiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      sender,
      to: recipients,
      subject,
      htmlContent: html,
      textContent: text,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    const error = new Error(`Brevo API error (${response.status}): ${errText}`);
    error.retryable = response.status === 429 || response.status >= 500;
    throw error;
  }

  const data = await response.json();
  return {
    messageId: data.messageId || `brevo_${Date.now()}`,
    transport: 'brevo',
    previewUrl: null,
  };
}

function isTransientMailError(err) {
  if (err?.retryable) return true;
  const code = String(err?.code || '');
  return ['ETIMEDOUT', 'ECONNRESET', 'ESOCKET', 'EAI_AGAIN', 'ECONNREFUSED'].includes(
    code
  );
}

async function withRetries(fn, maxAttempts = 3) {
  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (!isTransientMailError(err) || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 250 * 2 ** (attempt - 1)));
    }
  }
  throw lastError;
}

async function dispatchMail({ to, subject, html, text }) {
  const { transporter, mode } = await getMailTransporter();

  if (mode === 'resend') {
    return withRetries(() => sendViaResend({ to, subject, html, text }));
  }

  if (mode === 'brevo') {
    return withRetries(() => sendViaBrevo({ to, subject, html, text }));
  }

  const info = await withRetries(
    () =>
      transporter.sendMail({
        from: env.emailFrom,
        to,
        subject,
        text,
        html,
      }),
    mode === 'smtp' ? 2 : 3
  );

  const previewUrl =
    mode === 'ethereal' ? nodemailer.getTestMessageUrl(info) || null : null;

  if (!isRealEmailConfigured() && env.nodeEnv === 'development') {
    console.info(`[Mail Dev Preview] To: ${to} | Subject: ${subject}`);
    if (previewUrl) {
      console.info(`[Mail Ethereal Inbox] ${previewUrl}`);
    }
  }

  return {
    messageId: info.messageId,
    transport: mode,
    previewUrl,
  };
}

export async function sendVerificationEmail({ to, name, rawToken }) {
  const verifyUrl = `${env.clientUrl}/verify-email/${rawToken}`;
  const safeName = escapeHtml(name);
  const safeVerifyUrl = escapeHtml(verifyUrl);
  const html = `
    <div style="font-family:'Segoe UI',Arial,sans-serif;background:#fdf8f2;padding:24px;color:#1f1715;">
      <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #eadcd0;border-radius:12px;padding:28px;">
        <h2 style="color:#b91c1c;margin-top:0;">Welcome to MOJO Pizza - 2X Toppings, ${safeName}!</h2>
        <p>Please verify your email address to activate your account and start ordering custom 2X-topping pizzas.</p>
        <p style="margin:24px 0;">
          <a href="${safeVerifyUrl}" style="background:#b91c1c;color:#ffffff;padding:12px 22px;text-decoration:none;border-radius:8px;font-weight:600;display:inline-block;">
            Verify Email Address
          </a>
        </p>
        <p style="font-size:13px;color:#6b5b53;">Or copy this link into your browser:<br/>${safeVerifyUrl}</p>
        <p style="font-size:13px;color:#6b5b53;">This link expires in 24 hours.</p>
        ${STORE_FOOTER}
      </div>
    </div>
  `;

  const delivery = await dispatchMail({
    to,
    subject: 'Verify your MOJO Pizza - 2X Toppings account',
    text: `Hello ${name}, verify your account at: ${verifyUrl}`,
    html,
  });

  if (!isRealEmailConfigured() && env.nodeEnv === 'development') {
    console.info(`[Mail Dev Link] Verify URL: ${verifyUrl}`);
  }
  return delivery;
}

export async function sendPasswordResetEmail({ to, name, rawToken }) {
  const resetUrl = `${env.clientUrl}/reset-password/${rawToken}`;
  const safeName = escapeHtml(name);
  const safeResetUrl = escapeHtml(resetUrl);
  const html = `
    <div style="font-family:'Segoe UI',Arial,sans-serif;background:#fdf8f2;padding:24px;color:#1f1715;">
      <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #eadcd0;border-radius:12px;padding:28px;">
        <h2 style="color:#b91c1c;margin-top:0;">Password Reset Request</h2>
        <p>Hi ${safeName}, we received a request to reset your MOJO Pizza - 2X Toppings password.</p>
        <p style="margin:24px 0;">
          <a href="${safeResetUrl}" style="background:#c2410c;color:#ffffff;padding:12px 22px;text-decoration:none;border-radius:8px;font-weight:600;display:inline-block;">
            Reset Password
          </a>
        </p>
        <p style="font-size:13px;color:#6b5b53;">This link expires in 30 minutes. If you did not request this, you can safely ignore this email.</p>
        ${STORE_FOOTER}
      </div>
    </div>
  `;

  const delivery = await dispatchMail({
    to,
    subject: 'Reset your MOJO Pizza - 2X Toppings password',
    text: `Reset your password within 30 minutes: ${resetUrl}`,
    html,
  });

  if (!isRealEmailConfigured() && env.nodeEnv === 'development') {
    console.info(`[Mail Dev Link] Reset URL: ${resetUrl}`);
  }
  return delivery;
}

export async function sendLowStockAlertEmail({ items }) {
  const rows = items
    .map(
      (item) => `
      <tr>
        <td style="padding:8px 12px;border-bottom:1px solid #eadcd0;">${escapeHtml(item.name)}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #eadcd0;text-transform:capitalize;">${escapeHtml(item.category)}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #eadcd0;color:#b91c1c;font-weight:700;">${Number(item.stock)}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #eadcd0;">${Number(item.threshold)}</td>
      </tr>
    `
    )
    .join('');

  const html = `
    <div style="font-family:'Segoe UI',Arial,sans-serif;background:#fdf8f2;padding:24px;color:#1f1715;">
      <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #eadcd0;border-radius:12px;padding:28px;">
        <h2 style="color:#b91c1c;margin-top:0;">Low-Stock Kitchen Alert — MOJO Pizza - 2X Toppings</h2>
        <p>The following ${items.length} inventory item(s) have fallen below their configured threshold and require restocking:</p>
        <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px;">
          <thead>
            <tr style="background:#faf1e6;text-align:left;">
              <th style="padding:10px 12px;">Ingredient</th>
              <th style="padding:10px 12px;">Category</th>
              <th style="padding:10px 12px;">Current Stock</th>
              <th style="padding:10px 12px;">Threshold</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
        <p style="font-size:13px;color:#6b5b53;">Once you restock an item to or above its threshold in the Admin Portal, alerts for that item will automatically re-arm.</p>
        ${STORE_FOOTER}
      </div>
    </div>
  `;

  const textSummary = items
    .map((i) => `- ${i.name} (${i.category}): stock=${i.stock}, threshold=${i.threshold}`)
    .join('\n');

  return dispatchMail({
    to: env.adminAlertEmail,
    subject: `[Low Stock Alert] ${items.length} ingredient(s) below threshold — MOJO Pizza - 2X Toppings`,
    text: `Low stock items:\n${textSummary}`,
    html,
  });
}

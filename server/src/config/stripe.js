import Stripe from 'stripe';
import env from './env.js';

let stripeInstance = null;

export function isStripeConfigured() {
  return (
    /^(sk|rk)_(live|test)_[A-Za-z0-9]+/.test(env.stripeSecretKey) &&
    !env.stripeSecretKey.includes('replace_me')
  );
}

export function isStripeWebhookConfigured() {
  return (
    Boolean(env.stripeWebhookSecret) &&
    env.stripeWebhookSecret.startsWith('whsec_') &&
    !env.stripeWebhookSecret.includes('replace_me')
  );
}

export function getStripeClient() {
  if (!isStripeConfigured()) {
    return null;
  }
  if (!stripeInstance) {
    stripeInstance = new Stripe(env.stripeSecretKey, {
      maxNetworkRetries: 3,
      timeout: 15000,
    });
  }
  return stripeInstance;
}

export function constructStripeEvent(rawBody, signatureHeader) {
  return Stripe.webhooks.constructEvent(
    rawBody,
    signatureHeader,
    env.stripeWebhookSecret
  );
}

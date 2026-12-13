import Razorpay from 'razorpay';
import env from './env.js';

let razorpayInstance = null;

export function isRazorpayConfigured() {
  return (
    Boolean(env.razorpayKeyId) &&
    Boolean(env.razorpayKeySecret) &&
    !env.razorpayKeyId.includes('replace_me') &&
    !env.razorpayKeySecret.includes('replace_with')
  );
}

export function getRazorpayClient() {
  if (!isRazorpayConfigured()) {
    return null;
  }
  if (!razorpayInstance) {
    razorpayInstance = new Razorpay({
      key_id: env.razorpayKeyId,
      key_secret: env.razorpayKeySecret,
    });
  }
  return razorpayInstance;
}

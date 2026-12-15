import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { io as ioClient } from 'socket.io-client';
import Stripe from 'stripe';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_automated_verification_64_characters_long';
process.env.STRIPE_SECRET_KEY = 'sk_test_replace_me';
process.env.STRIPE_PUBLISHABLE_KEY = 'pk_test_replace_me';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_secret_for_automated_suite_123456';
process.env.ADMIN_SEED_EMAIL = 'admin@pizzaburgwari.com';
process.env.ADMIN_SEED_PASSWORD = 'Admin@Wari2026!';
process.env.MAIL_PROVIDER = 'json';
process.env.RESEND_API_KEY = 'replace_with_resend_api_key';
process.env.BREVO_API_KEY = 'replace_with_brevo_api_key';
process.env.SMTP_USER = 'replace_with_smtp_user';
process.env.SMTP_PASS = 'replace_with_smtp_pass';

const { default: env } = await import('../src/config/env.js');
const { connectDB, disconnectDB } = await import('../src/config/db.js');
const { createApp } = await import('../src/app.js');
const { initSocketServer } = await import('../src/sockets/index.js');
const { seedDatabase } = await import('../src/seeds/seedAdminAndInventory.js');
const { seedTestUsers } = await import('../src/seeds/seedTestUsers.js');
const { runLowStockCheck } = await import('../src/jobs/lowStockCron.js');
const { default: User } = await import('../src/models/User.js');
const { default: InventoryItem } = await import('../src/models/InventoryItem.js');
const { default: Order } = await import('../src/models/Order.js');
const { generateVerificationToken, hashToken } = await import('../src/utils/tokenUtils.js');

let mongoServer;
let httpServer;
let io;
let baseUrl;

async function apiFetch(path, { method = 'GET', token, body, headers = {} } = {}) {
  const reqHeaders = { ...headers };
  if (token) reqHeaders.Authorization = `Bearer ${token}`;
  if (body !== undefined && !reqHeaders['Content-Type']) {
    reqHeaders['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: reqHeaders,
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  const json = await res.json();
  return { status: res.status, json };
}

describe('MOJO Pizza - 2X Toppings Backend Integration & Security Suite', () => {
  before(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDB(mongoServer.getUri());
    const app = createApp();
    httpServer = http.createServer(app);
    io = initSocketServer(httpServer);
    app.set('io', io);
    await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    const addr = httpServer.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    io?.close();
    httpServer?.closeAllConnections?.();
    await new Promise((resolve) => httpServer?.close(resolve));
    await disconnectDB();
    await mongoServer?.stop();
  });

  it('seeds admin, 5 bases, 5 sauces, 4 cheeses, 8 vegetables & varieties idempotently', async () => {
    const first = await seedDatabase({ resetStock: true });
    const second = await seedDatabase({ preserveExistingPasswords: true });
    assert.equal(first.inventoryCount, 22);
    assert.equal(second.inventoryCount, 22);
    assert.equal(second.varietyCount, 8);
    assert.ok(second.demoCustomerId);

    // Demo customer can sign in immediately and see pre-seeded demo order
    const demoLogin = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: {
        email: 'customer@mojopizza.demo',
        password: 'Customer@Mojo2026!',
      },
    });
    assert.equal(demoLogin.status, 200);
    const demoOrders = await apiFetch('/api/orders/my-orders', {
      token: demoLogin.json.data.token,
    });
    assert.equal(demoOrders.status, 200);
    assert.equal(demoOrders.json.data.orders[0].orderNumber, 'MOJO-DEMO-1001');

    const { status, json } = await apiFetch('/api/inventory/options');
    assert.equal(status, 200);
    assert.equal(json.data.grouped.base.length, 5);
    assert.equal(json.data.grouped.sauce.length, 5);
    assert.equal(json.data.grouped.cheese.length, 4);
    assert.equal(json.data.grouped.vegetable.length, 8);
    assert.equal(json.data.varieties.length, 8);
    assert.equal(json.data.grouped.base[0].stock, 30);
    assert.equal(json.data.grouped.base[0].threshold, 20);
  });

  it('enforces registration role=user, email verification, RBAC isolation, and password reset', async () => {
    // Attempt privilege escalation on register
    const reg = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Aarav Sen',
        email: 'aarav@example.com',
        password: 'Password123!',
        role: 'admin',
      },
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.json.data.user.role, 'user');

    // Unverified login rejected
    const unverifiedLogin = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { email: 'aarav@example.com', password: 'Password123!' },
    });
    assert.equal(unverifiedLogin.status, 403);

    // Immediate resend within 60s cooldown returns 429; after clearing timestamp it succeeds
    const cooldownRes = await apiFetch('/api/auth/resend-verification', {
      method: 'POST',
      body: { email: 'aarav@example.com' },
    });
    assert.equal(cooldownRes.status, 429);

    await User.updateOne(
      { email: 'aarav@example.com' },
      { $unset: { lastVerificationEmailSentAt: 1 } }
    );
    const resendRes = await apiFetch('/api/auth/resend-verification', {
      method: 'POST',
      body: { email: 'aarav@example.com' },
    });
    assert.equal(resendRes.status, 200);
    assert.equal(resendRes.json.data.delivery.transport, 'json');

    // Verify with valid token
    const { rawToken, tokenHash, expiresAt } = generateVerificationToken();
    await User.updateOne(
      { email: 'aarav@example.com' },
      { verificationTokenHash: tokenHash, verificationTokenExpires: expiresAt }
    );
    const verified = await apiFetch(`/api/auth/verify/${rawToken}`);
    assert.equal(verified.status, 200);

    // Generic error on wrong password
    const badLogin = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { email: 'aarav@example.com', password: 'WrongPassword!' },
    });
    assert.equal(badLogin.status, 401);
    assert.equal(badLogin.json.message, 'Invalid email or password.');

    // Customer cannot login via admin portal
    const customerAsAdmin = await apiFetch('/api/auth/admin/login', {
      method: 'POST',
      body: { email: 'aarav@example.com', password: 'Password123!' },
    });
    assert.equal(customerAsAdmin.status, 403);

    // Customer cannot hit admin endpoints
    const userLogin = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { email: 'aarav@example.com', password: 'Password123!' },
    });
    assert.equal(userLogin.status, 200);
    const userToken = userLogin.json.data.token;

    const adminAttempt = await apiFetch('/api/admin/inventory', { token: userToken });
    assert.equal(adminAttempt.status, 403);

    // Forgot & reset password (also verify 60s cooldown suppresses duplicate sends cleanly without leaking in response)
    const forgot = await apiFetch('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: 'aarav@example.com' },
    });
    assert.equal(forgot.status, 200);
    const userAfterFirstForgot = await User.findOne({ email: 'aarav@example.com' }).select(
      '+resetPasswordTokenHash'
    );

    const forgotRepeat = await apiFetch('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: 'aarav@example.com' },
    });
    assert.equal(forgotRepeat.status, 200);
    const userAfterRepeatForgot = await User.findOne({ email: 'aarav@example.com' }).select(
      '+resetPasswordTokenHash'
    );
    assert.equal(
      userAfterRepeatForgot.resetPasswordTokenHash,
      userAfterFirstForgot.resetPasswordTokenHash
    );

    const resetToken = generateVerificationToken(15 * 60 * 1000);
    await User.updateOne(
      { email: 'aarav@example.com' },
      {
        resetPasswordTokenHash: resetToken.tokenHash,
        resetPasswordExpires: resetToken.expiresAt,
      }
    );
    const resetRes = await apiFetch(`/api/auth/reset-password/${resetToken.rawToken}`, {
      method: 'POST',
      body: { password: 'NewPassword456!' },
    });
    assert.equal(resetRes.status, 200);

    // Old password rejected, new password works
    const oldPwdLogin = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { email: 'aarav@example.com', password: 'Password123!' },
    });
    assert.equal(oldPwdLogin.status, 401);

    // Single-use reset token fails second time
    const replayReset = await apiFetch(`/api/auth/reset-password/${resetToken.rawToken}`, {
      method: 'POST',
      body: { password: 'AnotherPassword!' },
    });
    assert.equal(replayReset.status, 400);
  });

  it('computes server-side paise total, verifies HMAC, deduplicates webhook, prevents IDOR, and updates stock + sockets', async () => {
    const userLogin = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { email: 'aarav@example.com', password: 'NewPassword456!' },
    });
    const userToken = userLogin.json.data.token;

    // Create second user for IDOR & socket ownership tests
    await User.create({
      name: 'Other Customer',
      email: 'other@example.com',
      password: 'Password123!',
      role: 'user',
      isVerified: true,
    });
    const otherLogin = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { email: 'other@example.com', password: 'Password123!' },
    });
    const otherToken = otherLogin.json.data.token;

    const adminLogin = await apiFetch('/api/auth/admin/login', {
      method: 'POST',
      body: {
        email: process.env.ADMIN_SEED_EMAIL,
        password: process.env.ADMIN_SEED_PASSWORD,
      },
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.json.data.token;

    const { json: optJson } = await apiFetch('/api/inventory/options');
    const base = optJson.data.grouped.base[0];
    const sauce = optJson.data.grouped.sauce[0];
    const cheese = optJson.data.grouped.cheese[0];
    const veg1 = optJson.data.grouped.vegetable[0];
    const veg2 = optJson.data.grouped.vegetable[1];

    const expectedUnitPaise =
      base.pricePaise + sauce.pricePaise + cheese.pricePaise + veg1.pricePaise + veg2.pricePaise;
    const expectedTotalPaise = expectedUnitPaise * 2;

    const checkout = await apiFetch('/api/orders/create-checkout', {
      method: 'POST',
      token: userToken,
      body: {
        items: [
          {
            itemType: 'custom',
            baseId: base._id,
            sauceId: sauce._id,
            cheeseId: cheese._id,
            vegetableIds: [veg1._id, veg2._id],
            quantity: 2,
          },
        ],
        serviceType: 'Delivery',
        deliveryAddress: '22 Jessore Rd, North Dumdum, Kolkata 700080',
        notes: 'Extra crispy please',
      },
    });
    assert.equal(checkout.status, 201);
    const order = checkout.json.data.order;
    assert.equal(order.totalPaise, expectedTotalPaise);
    assert.equal(order.paymentStatus, 'pending');

    // IDOR check: other user cannot view or verify Aarav's order
    const idorGet = await apiFetch(`/api/orders/${order._id}`, { token: otherToken });
    assert.equal(idorGet.status, 404);

    // Invalid Stripe session ID format rejected by Zod validator
    const badFormatVerify = await apiFetch('/api/payments/verify', {
      method: 'POST',
      token: userToken,
      body: {
        orderId: order._id,
        sessionId: 'invalid_session_id',
      },
    });
    assert.equal(badFormatVerify.status, 400);

    // Mismatched Stripe session ID rejected even with valid format
    const mismatchVerify = await apiFetch('/api/payments/verify', {
      method: 'POST',
      token: userToken,
      body: {
        orderId: order._id,
        sessionId: 'cs_test_wrong_session_12345678',
      },
    });
    assert.equal(mismatchVerify.status, 400);

    // Failed checkout flow cannot be replayed/verified later
    const failCheckout = await apiFetch('/api/orders/create-checkout', {
      method: 'POST',
      token: userToken,
      body: {
        items: [
          {
            itemType: 'custom',
            baseId: base._id,
            sauceId: sauce._id,
            cheeseId: cheese._id,
            vegetableIds: [],
            quantity: 1,
          },
        ],
        serviceType: 'Takeaway',
      },
    });
    assert.equal(failCheckout.status, 201);
    const failedOrder = failCheckout.json.data.order;
    const markFailRes = await apiFetch('/api/payments/mark-failed', {
      method: 'POST',
      token: userToken,
      body: { orderId: failedOrder._id, reason: 'Card declined in test' },
    });
    assert.equal(markFailRes.status, 200);
    assert.equal(markFailRes.json.data.order.paymentStatus, 'failed');

    const verifyFailedRes = await apiFetch('/api/payments/verify', {
      method: 'POST',
      token: userToken,
      body: {
        orderId: failedOrder._id,
        sessionId: failedOrder.stripeSessionId,
      },
    });
    assert.equal(verifyFailedRes.status, 409);

    // Local dev-simulate endpoint must be blocked (403) outside NODE_ENV=development
    const devSimBlocked = await apiFetch('/api/payments/dev-simulate', {
      method: 'POST',
      token: userToken,
      body: { orderId: order._id, outcome: 'success', method: 'card' },
    });
    assert.equal(devSimBlocked.status, 403);

    // Forged Stripe webhook signature rejected
    const forgedWebhookBody = JSON.stringify({
      id: 'evt_forged_001',
      type: 'checkout.session.completed',
      data: { object: { id: order.stripeSessionId } },
    });
    const forgedWhRes = await apiFetch('/api/payments/webhook', {
      method: 'POST',
      body: forgedWebhookBody,
      headers: {
        'Content-Type': 'application/json',
        'Stripe-Signature': 't=123456,v1=' + '0'.repeat(64),
      },
    });
    assert.equal(forgedWhRes.status, 400);

    // Connect sockets for admin, owner, and attacker
    const unauthSocket = ioClient(baseUrl, { autoConnect: true, reconnection: false });
    await new Promise((resolve) => {
      unauthSocket.on('connect_error', (err) => {
        assert.match(err.message, /Unauthorized/);
        unauthSocket.close();
        resolve();
      });
    });

    const ownerSocket = ioClient(baseUrl, { auth: { token: userToken } });
    const otherSocket = ioClient(baseUrl, { auth: { token: otherToken } });
    const adminSocket = ioClient(baseUrl, { auth: { token: adminToken } });

    try {
      await Promise.all([
        new Promise((r) => ownerSocket.on('connect', r)),
        new Promise((r) => otherSocket.on('connect', r)),
        new Promise((r) => adminSocket.on('connect', r)),
      ]);

      const otherJoinAck = await new Promise((resolve) =>
        otherSocket.emit('order:join', { orderId: order._id }, resolve)
      );
      assert.equal(otherJoinAck.success, false);

      const ownerJoinAck = await new Promise((resolve) =>
        ownerSocket.emit('order:join', { orderId: order._id }, resolve)
      );
      assert.equal(ownerJoinAck.success, true);

      const adminNewOrderPromise = new Promise((resolve) =>
        adminSocket.once('admin:newOrder', resolve)
      );

      // Valid signed Stripe webhook confirms paid order, deducts stock, and broadcasts socket
      const validWebhookPayload = JSON.stringify({
        id: 'evt_test_completed_001',
        type: 'checkout.session.completed',
        data: {
          object: {
            id: order.stripeSessionId,
            payment_status: 'paid',
            amount_total: order.totalPaise,
            currency: 'inr',
            payment_intent: 'pi_test_valid_001',
            payment_method_types: ['card'],
          },
        },
      });
      const validStripeSig = Stripe.webhooks.generateTestHeaderString({
        payload: validWebhookPayload,
        secret: process.env.STRIPE_WEBHOOK_SECRET,
      });

      const whConfirmRes = await apiFetch('/api/payments/webhook', {
        method: 'POST',
        body: validWebhookPayload,
        headers: {
          'Content-Type': 'application/json',
          'Stripe-Signature': validStripeSig,
        },
      });
      assert.equal(whConfirmRes.status, 200, JSON.stringify(whConfirmRes.json));
      assert.equal(whConfirmRes.json.processed, true);

      const confirmedOrder = await Order.findById(order._id).lean();
      assert.equal(confirmedOrder.paymentStatus, 'paid');
      assert.equal(confirmedOrder.inventoryDeducted, true);
      assert.equal(confirmedOrder.stripePaymentIntentId, 'pi_test_valid_001');
      assert.equal(confirmedOrder.adminApproved, false);
      assert.ok(confirmedOrder.receiptNumber?.startsWith('RCPT-'));

      const adminNewOrderEvent = await adminNewOrderPromise;
      assert.equal(adminNewOrderEvent.order.orderNumber, order.orderNumber);

      // Admin approves paid order -> issues kitchenToken & receipt via Socket.io
      const approveSocketPromise = new Promise((resolve) =>
        ownerSocket.once('order:statusUpdated', resolve)
      );
      const approveRes = await apiFetch(`/api/admin/orders/${order._id}/approve`, {
        method: 'PATCH',
        token: adminToken,
      });
      assert.equal(approveRes.status, 200);
      assert.equal(approveRes.json.data.order.adminApproved, true);
      assert.ok(approveRes.json.data.order.kitchenToken?.startsWith('TKN-'));
      const approveSocketEvent = await approveSocketPromise;
      assert.equal(approveSocketEvent.adminApproved, true);
      assert.equal(
        approveSocketEvent.kitchenToken,
        approveRes.json.data.order.kitchenToken
      );

      // Review rejected before order reaches Delivered
      const earlyReview = await apiFetch(`/api/orders/${order._id}/review`, {
        method: 'POST',
        token: userToken,
        body: { rating: 5, comment: 'Too early review!' },
      });
      assert.equal(earlyReview.status, 400);

      // Verify stock decremented by 2
      const updatedBase = await InventoryItem.findById(base._id);
      assert.equal(updatedBase.stock, 28);

      // Exact duplicate Stripe event ID deduplicated in O(1) without double-deducting stock
      const dupEventSig = Stripe.webhooks.generateTestHeaderString({
        payload: validWebhookPayload,
        secret: process.env.STRIPE_WEBHOOK_SECRET,
      });
      const dupEventRes = await apiFetch('/api/payments/webhook', {
        method: 'POST',
        body: validWebhookPayload,
        headers: {
          'Content-Type': 'application/json',
          'Stripe-Signature': dupEventSig,
        },
      });
      assert.equal(dupEventRes.status, 200);
      assert.equal(dupEventRes.json.deduplicated, true);
      assert.equal(dupEventRes.json.processed, false);

      // Even a fresh event ID for the same session must NOT double-deduct stock
      const secondEventPayload = JSON.stringify({
        id: 'evt_test_completed_002',
        type: 'checkout.session.completed',
        data: {
          object: {
            id: order.stripeSessionId,
            payment_status: 'paid',
            amount_total: order.totalPaise,
            currency: 'inr',
            payment_intent: 'pi_test_valid_001',
          },
        },
      });
      const secondEventSig = Stripe.webhooks.generateTestHeaderString({
        payload: secondEventPayload,
        secret: process.env.STRIPE_WEBHOOK_SECRET,
      });
      const secondEventRes = await apiFetch('/api/payments/webhook', {
        method: 'POST',
        body: secondEventPayload,
        headers: {
          'Content-Type': 'application/json',
          'Stripe-Signature': secondEventSig,
        },
      });
      assert.equal(secondEventRes.status, 200);
      assert.equal(secondEventRes.json.processed, false);
      const baseAfterWebhook = await InventoryItem.findById(base._id);
      assert.equal(baseAfterWebhook.stock, 28);

      // Webhook currency mismatch must be rejected
      const badCurrencyWebhook = JSON.stringify({
        id: 'evt_test_bad_currency_003',
        type: 'checkout.session.completed',
        data: {
          object: {
            id: order.stripeSessionId,
            payment_status: 'paid',
            amount_total: order.totalPaise,
            currency: 'usd',
            payment_intent: 'pi_test_valid_003',
          },
        },
      });
      const badCurrencySig = Stripe.webhooks.generateTestHeaderString({
        payload: badCurrencyWebhook,
        secret: process.env.STRIPE_WEBHOOK_SECRET,
      });
      const badCurrencyRes = await apiFetch('/api/payments/webhook', {
        method: 'POST',
        body: badCurrencyWebhook,
        headers: {
          'Content-Type': 'application/json',
          'Stripe-Signature': badCurrencySig,
        },
      });
      assert.equal(badCurrencyRes.status, 400);

      // Expired checkout session marks pending order failed
      const expCheckout = await apiFetch('/api/orders/create-checkout', {
        method: 'POST',
        token: userToken,
        body: {
          items: [
            {
              itemType: 'custom',
              baseId: base._id,
              sauceId: sauce._id,
              cheeseId: cheese._id,
              vegetableIds: [],
              quantity: 1,
            },
          ],
          serviceType: 'Takeaway',
        },
      });
      assert.equal(expCheckout.status, 201);
      const expOrder = expCheckout.json.data.order;
      const expiredPayload = JSON.stringify({
        id: 'evt_test_expired_004',
        type: 'checkout.session.expired',
        data: { object: { id: expOrder.stripeSessionId } },
      });
      const expiredSig = Stripe.webhooks.generateTestHeaderString({
        payload: expiredPayload,
        secret: process.env.STRIPE_WEBHOOK_SECRET,
      });
      const expWhRes = await apiFetch('/api/payments/webhook', {
        method: 'POST',
        body: expiredPayload,
        headers: {
          'Content-Type': 'application/json',
          'Stripe-Signature': expiredSig,
        },
      });
      assert.equal(expWhRes.status, 200);
      const expOrderAfter = await Order.findById(expOrder._id).lean();
      assert.equal(expOrderAfter.paymentStatus, 'failed');

      // Concurrent stock exhaustion after checkout triggers automatic refund state cleanly
      await InventoryItem.updateOne({ _id: base._id }, { $set: { stock: 1 } });
      const raceCheckout = await apiFetch('/api/orders/create-checkout', {
        method: 'POST',
        token: userToken,
        body: {
          items: [
            {
              itemType: 'custom',
              baseId: base._id,
              sauceId: sauce._id,
              cheeseId: cheese._id,
              vegetableIds: [],
              quantity: 1,
            },
          ],
          serviceType: 'Takeaway',
        },
      });
      assert.equal(raceCheckout.status, 201);
      const raceOrder = raceCheckout.json.data.order;
      // Simulate another buyer consuming the last unit before webhook arrives
      await InventoryItem.updateOne({ _id: base._id }, { $set: { stock: 0 } });
      const racePayload = JSON.stringify({
        id: 'evt_test_stock_race_005',
        type: 'checkout.session.completed',
        data: {
          object: {
            id: raceOrder.stripeSessionId,
            payment_status: 'paid',
            amount_total: raceOrder.totalPaise,
            currency: 'inr',
            payment_intent: 'pi_test_race_005',
          },
        },
      });
      const raceSig = Stripe.webhooks.generateTestHeaderString({
        payload: racePayload,
        secret: process.env.STRIPE_WEBHOOK_SECRET,
      });
      const raceWhRes = await apiFetch('/api/payments/webhook', {
        method: 'POST',
        body: racePayload,
        headers: {
          'Content-Type': 'application/json',
          'Stripe-Signature': raceSig,
        },
      });
      assert.equal(raceWhRes.status, 200);
      assert.equal(raceWhRes.json.refunded, true);
      const raceOrderAfter = await Order.findById(raceOrder._id).lean();
      assert.equal(raceOrderAfter.paymentStatus, 'refunded');
      await InventoryItem.updateOne({ _id: base._id }, { $set: { stock: 28 } });

      // Admin query operator injection attempt must not bypass filter validation
      const adminFilterRes = await apiFetch(
        '/api/admin/orders?status[$ne]=Order%20Received',
        { token: adminToken }
      );
      assert.equal(adminFilterRes.status, 200);
      assert.ok(adminFilterRes.json.data.orders.length >= 1);

      // Real-time status update broadcast
      const statusPromise = new Promise((resolve) =>
        ownerSocket.once('order:statusUpdated', resolve)
      );
      const statusUpdateRes = await apiFetch(`/api/admin/orders/${order._id}/status`, {
        method: 'PATCH',
        token: adminToken,
        body: { orderStatus: 'In Kitchen' },
      });
      assert.equal(statusUpdateRes.status, 200);
      const socketStatusEvent = await statusPromise;
      assert.equal(socketStatusEvent.orderStatus, 'In Kitchen');

      // Deliver order -> Green signal + unlock customer review
      const deliveredSocketPromise = new Promise((resolve) =>
        ownerSocket.once('order:statusUpdated', resolve)
      );
      const deliverRes = await apiFetch(`/api/admin/orders/${order._id}/status`, {
        method: 'PATCH',
        token: adminToken,
        body: { orderStatus: 'Delivered' },
      });
      assert.equal(deliverRes.status, 200);
      assert.ok(deliverRes.json.data.order.deliveredAt);
      const deliveredSocketEvent = await deliveredSocketPromise;
      assert.equal(deliveredSocketEvent.orderStatus, 'Delivered');

      // Submit review & verify duplicate blocked + public listing returns it
      const reviewRes = await apiFetch(`/api/orders/${order._id}/review`, {
        method: 'POST',
        token: userToken,
        body: { rating: 5, comment: 'Hot, cheesy 2X toppings and super fast!' },
      });
      assert.equal(reviewRes.status, 201);
      assert.equal(reviewRes.json.data.order.review.rating, 5);

      const dupReviewRes = await apiFetch(`/api/orders/${order._id}/review`, {
        method: 'POST',
        token: userToken,
        body: { rating: 4, comment: 'Duplicate attempt' },
      });
      assert.equal(dupReviewRes.status, 409);

      const publicReviews = await apiFetch('/api/reviews');
      assert.equal(publicReviews.status, 200);
      assert.equal(publicReviews.json.data.reviews.length, 1);
      assert.equal(publicReviews.json.data.reviews[0].rating, 5);
    } finally {
      ownerSocket.close();
      otherSocket.close();
      adminSocket.close();
    }

    // Low-stock cron alert & spam guard + reset
    await apiFetch(`/api/admin/inventory/${base._id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { stock: 12 },
    });
    const alert1 = await runLowStockCheck();
    assert.equal(alert1.alertedCount, 1);

    const alert2 = await runLowStockCheck();
    assert.equal(alert2.alertedCount, 0);

    // Restock resets lowStockAlertSent to false
    const restockRes = await apiFetch(`/api/admin/inventory/${base._id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { stock: 25 },
    });
    assert.equal(restockRes.status, 200);
    assert.equal(restockRes.json.data.item.lowStockAlertSent, false);
  });

  it('idempotently seeds 50 verified test users with strict customer RBAC isolation', async () => {
    const firstRun = await seedTestUsers({ count: 50 });
    assert.equal(firstRun.requestedCount, 50);
    assert.equal(firstRun.insertedCount, 50);

    const secondRun = await seedTestUsers({ count: 50 });
    assert.equal(secondRun.insertedCount, 0);
    assert.equal(secondRun.matchedCount, 50);

    const testUserCount = await User.countDocuments({
      email: { $regex: /^testuser\d+@mojopizza\.test$/ },
    });
    assert.equal(testUserCount, 50);

    for (const email of ['testuser01@mojopizza.test', 'testuser50@mojopizza.test']) {
      const loginRes = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: { email, password: 'TestUser@Mojo2026!' },
      });
      assert.equal(loginRes.status, 200);
      assert.equal(loginRes.json.data.user.role, 'user');
      assert.equal(loginRes.json.data.user.isVerified, true);

      const adminCheck = await apiFetch('/api/admin/inventory', {
        token: loginRes.json.data.token,
      });
      assert.equal(adminCheck.status, 403);
    }
  });

  it('auto-verifies new signups and existing unverified users on valid login in Option A production mode', async () => {
    const prevNodeEnv = env.nodeEnv;
    const prevMailProvider = env.mailProvider;
    const prevAutoVerify = env.autoVerifyWhenNoMail;

    try {
      env.nodeEnv = 'production';
      env.mailProvider = 'none';
      env.autoVerifyWhenNoMail = true;

      // 1. New customer registration activates immediately without mail delivery
      const regRes = await apiFetch('/api/auth/register', {
        method: 'POST',
        body: {
          name: 'Option A User',
          email: 'optiona.new@example.com',
          password: 'Password123!',
        },
      });
      assert.equal(regRes.status, 201);
      assert.equal(regRes.json.data.autoVerified, true);
      assert.equal(regRes.json.data.user.isVerified, true);

      // 2. Legacy unverified user with wrong password stays unverified (401)
      await User.create({
        name: 'Legacy Unverified',
        email: 'legacy.unverified@example.com',
        password: 'Password123!',
        role: 'user',
        isVerified: false,
      });

      const wrongPassRes = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: {
          email: 'legacy.unverified@example.com',
          password: 'WrongPassword!',
        },
      });
      assert.equal(wrongPassRes.status, 401);
      const stillUnverified = await User.findOne({
        email: 'legacy.unverified@example.com',
      });
      assert.equal(stillUnverified.isVerified, false);

      // 3. Legacy unverified user with valid password activates and signs in immediately
      const legacyLogin = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: {
          email: 'legacy.unverified@example.com',
          password: 'Password123!',
        },
      });
      assert.equal(legacyLogin.status, 200);
      assert.equal(legacyLogin.json.data.user.isVerified, true);
      assert.ok(legacyLogin.json.data.token);

      // 4. Health capabilities reflect Option A mode while mail is disabled
      const prodHealth = await apiFetch('/api/health');
      assert.equal(prodHealth.status, 200);
      assert.equal(prodHealth.json.capabilities.passwordResetEnabled, false);
      assert.equal(prodHealth.json.capabilities.autoVerifyWhenNoMail, true);
    } finally {
      env.nodeEnv = prevNodeEnv;
      env.mailProvider = prevMailProvider;
      env.autoVerifyWhenNoMail = prevAutoVerify;
    }
  });

  it('returns 200 on /api/health when DB is connected and 503 when disconnected', async () => {
    const okHealth = await apiFetch('/api/health');
    assert.equal(okHealth.status, 200);
    assert.equal(okHealth.json.success, true);
    assert.equal(okHealth.json.db, 'connected');
    assert.equal(okHealth.json.capabilities.passwordResetEnabled, true);

    try {
      await disconnectDB();
      const downHealth = await apiFetch('/api/health');
      assert.equal(downHealth.status, 503);
      assert.equal(downHealth.json.success, false);
      assert.equal(downHealth.json.db, 'disconnected');
    } finally {
      await connectDB(mongoServer.getUri());
    }
  });

  it('atomically applies restockDelta alongside concurrent stock deductions and resets lowStockAlertSent', async () => {
    const adminLogin = await apiFetch('/api/auth/admin/login', {
      method: 'POST',
      body: {
        email: process.env.ADMIN_SEED_EMAIL,
        password: process.env.ADMIN_SEED_PASSWORD,
      },
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.json.data.token;

    const invRes = await apiFetch('/api/admin/inventory', { token: adminToken });
    assert.equal(invRes.status, 200);
    const target = invRes.json.data.items[0];

    await InventoryItem.updateOne(
      { _id: target._id },
      { $set: { stock: 10, threshold: 20, lowStockAlertSent: true } }
    );

    const conflictRes = await apiFetch(`/api/admin/inventory/${target._id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { stock: 25, restockDelta: 15 },
    });
    assert.equal(conflictRes.status, 400);

    const [restockRes] = await Promise.all([
      apiFetch(`/api/admin/inventory/${target._id}`, {
        method: 'PATCH',
        token: adminToken,
        body: { restockDelta: 15 },
      }),
      InventoryItem.findOneAndUpdate(
        { _id: target._id, stock: { $gte: 2 } },
        { $inc: { stock: -2 } },
        { returnDocument: 'after' }
      ),
    ]);
    assert.equal(restockRes.status, 200);

    const finalItem = await InventoryItem.findById(target._id);
    assert.equal(finalItem.stock, 23);
    assert.equal(finalItem.lowStockAlertSent, false);
  });

  it('returns live stock across simulated instances on /api/inventory/options without stale process cache', async () => {
    const first = await apiFetch('/api/inventory/options');
    assert.equal(first.status, 200);
    assert.equal(first.json.cached, false);

    const firstBase = first.json.data.grouped.base[0];
    const originalStock = firstBase.stock;

    // Simulate another backend instance updating stock directly in MongoDB without invalidating this process's cache
    await InventoryItem.updateOne(
      { _id: firstBase._id },
      { $set: { stock: originalStock + 5 } }
    );

    try {
      const second = await apiFetch('/api/inventory/options');
      assert.equal(second.status, 200);
      assert.equal(second.json.cached, false);
      const updatedBase = second.json.data.grouped.base.find(
        (b) => b._id === firstBase._id
      );
      assert.equal(updatedBase.stock, originalStock + 5);
    } finally {
      await InventoryItem.updateOne(
        { _id: firstBase._id },
        { $set: { stock: originalStock } }
      );
    }
  });
});

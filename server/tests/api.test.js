import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { io as ioClient } from 'socket.io-client';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_automated_verification_64_characters_long';
process.env.RAZORPAY_KEY_ID = 'rzp_test_replace_me';
process.env.RAZORPAY_KEY_SECRET = 'test_razorpay_secret_123456';
process.env.RAZORPAY_WEBHOOK_SECRET = 'test_webhook_secret_654321';
process.env.ADMIN_SEED_EMAIL = 'admin@pizzaburgwari.com';
process.env.ADMIN_SEED_PASSWORD = 'Admin@Wari2026!';
process.env.SMTP_USER = 'replace_with_smtp_user';
process.env.SMTP_PASS = 'replace_with_smtp_pass';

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
    const second = await seedDatabase();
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

    // Invalid payment ID format rejected by Zod validator
    const badFormatVerify = await apiFetch('/api/payments/verify', {
      method: 'POST',
      token: userToken,
      body: {
        orderId: order._id,
        razorpay_payment_id: 'invalid_id',
        razorpay_signature: '0'.repeat(64),
      },
    });
    assert.equal(badFormatVerify.status, 400);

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

    const replayFailedSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`${failedOrder.razorpayOrderId}|pay_test_failed_01`)
      .digest('hex');
    const verifyFailedRes = await apiFetch('/api/payments/verify', {
      method: 'POST',
      token: userToken,
      body: {
        orderId: failedOrder._id,
        razorpay_payment_id: 'pay_test_failed_01',
        razorpay_signature: replayFailedSig,
      },
    });
    assert.equal(verifyFailedRes.status, 409);

    // Local dev-simulate endpoint must be blocked (403) outside NODE_ENV=development
    const devSimBlocked = await apiFetch('/api/payments/dev-simulate', {
      method: 'POST',
      token: userToken,
      body: { orderId: order._id, outcome: 'success', method: 'upi' },
    });
    assert.equal(devSimBlocked.status, 403);

    // Forged signature rejected
    const forgedVerify = await apiFetch('/api/payments/verify', {
      method: 'POST',
      token: userToken,
      body: {
        orderId: order._id,
        razorpay_payment_id: 'pay_test_001',
        razorpay_signature: '0'.repeat(64),
      },
    });
    assert.equal(forgedVerify.status, 400);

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

      // Valid HMAC-SHA256 payment verification
      const validSig = crypto
        .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
        .update(`${order.razorpayOrderId}|pay_test_valid_001`)
        .digest('hex');

      const verifyRes = await apiFetch('/api/payments/verify', {
        method: 'POST',
        token: userToken,
        body: {
          orderId: order._id,
          razorpay_payment_id: 'pay_test_valid_001',
          razorpay_signature: validSig,
        },
      });
      assert.equal(verifyRes.status, 200, JSON.stringify(verifyRes.json));
      assert.equal(verifyRes.json.data.order.paymentStatus, 'paid');
      assert.equal(verifyRes.json.data.order.inventoryDeducted, true);
      assert.equal(verifyRes.json.data.order.adminApproved, false);
      assert.ok(verifyRes.json.data.order.receiptNumber?.startsWith('RCPT-'));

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

      // Duplicate webhook must NOT double-deduct stock
      const webhookBody = JSON.stringify({
        event: 'payment.captured',
        payload: {
          payment: {
            entity: {
              id: 'pay_test_valid_001',
              order_id: order.razorpayOrderId,
            },
          },
        },
      });
      const webhookSig = crypto
        .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
        .update(webhookBody)
        .digest('hex');

      const whRes = await apiFetch('/api/payments/webhook', {
        method: 'POST',
        body: webhookBody,
        headers: {
          'Content-Type': 'application/json',
          'X-Razorpay-Signature': webhookSig,
        },
      });
      assert.equal(whRes.status, 200);
      assert.equal(whRes.json.processed, false);
      const baseAfterWebhook = await InventoryItem.findById(base._id);
      assert.equal(baseAfterWebhook.stock, 28);

      // Webhook currency mismatch must be rejected
      const badCurrencyWebhook = JSON.stringify({
        event: 'payment.captured',
        payload: {
          payment: {
            entity: {
              id: 'pay_test_valid_002',
              order_id: order.razorpayOrderId,
              amount: order.totalPaise,
              currency: 'USD',
            },
          },
        },
      });
      const badCurrencySig = crypto
        .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
        .update(badCurrencyWebhook)
        .digest('hex');
      const badCurrencyRes = await apiFetch('/api/payments/webhook', {
        method: 'POST',
        body: badCurrencyWebhook,
        headers: {
          'Content-Type': 'application/json',
          'X-Razorpay-Signature': badCurrencySig,
        },
      });
      assert.equal(badCurrencyRes.status, 400);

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
});

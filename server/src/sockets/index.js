import mongoose from 'mongoose';
import { Server } from 'socket.io';
import env from '../config/env.js';
import Order from '../models/Order.js';
import User from '../models/User.js';
import { verifyAuthToken } from '../utils/tokenUtils.js';

export function initSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: env.clientOrigins,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const authToken = socket.handshake.auth?.token;
      const headerAuth = socket.handshake.headers?.authorization;
      const bearerToken =
        typeof headerAuth === 'string' && headerAuth.startsWith('Bearer ')
          ? headerAuth.slice(7).trim()
          : '';
      const token = authToken || bearerToken;

      if (!token) {
        return next(new Error('Unauthorized: Authentication token required'));
      }

      const decoded = verifyAuthToken(token);
      const user = await User.findById(decoded.sub).select('name email role isVerified');
      if (!user || !user.isVerified) {
        return next(new Error('Unauthorized: Invalid user session'));
      }

      socket.user = {
        id: user._id.toString(),
        role: user.role,
        email: user.email,
        name: user.name,
      };
      return next();
    } catch {
      return next(new Error('Unauthorized: Invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    if (socket.user.role === 'admin') {
      socket.join('admin:orders');
    }

    socket.on('order:join', async (payload, ack) => {
      try {
        const orderId =
          typeof payload === 'string' ? payload : payload?.orderId;

        if (!orderId || !mongoose.isValidObjectId(orderId)) {
          const errRes = { success: false, message: 'Invalid order ID' };
          if (typeof ack === 'function') ack(errRes);
          return;
        }

        const order = await Order.findById(orderId).select('user').lean();
        if (!order) {
          const errRes = { success: false, message: 'Order not found' };
          if (typeof ack === 'function') ack(errRes);
          return;
        }

        const isOwner = order.user.toString() === socket.user.id;
        const isAdmin = socket.user.role === 'admin';
        if (!isOwner && !isAdmin) {
          const errRes = {
            success: false,
            message: 'Access denied: You do not own this order',
          };
          if (typeof ack === 'function') ack(errRes);
          return;
        }

        const room = `order:${orderId}`;
        await socket.join(room);
        if (typeof ack === 'function') {
          ack({ success: true, room });
        }
      } catch {
        if (typeof ack === 'function') {
          ack({ success: false, message: 'Failed to join order room' });
        }
      }
    });

    socket.on('order:leave', async (payload) => {
      const orderId = typeof payload === 'string' ? payload : payload?.orderId;
      if (orderId && mongoose.isValidObjectId(orderId)) {
        await socket.leave(`order:${orderId}`);
      }
    });
  });

  return io;
}

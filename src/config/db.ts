import mongoose from 'mongoose';
import { env } from './env.js';

/**
 * Trạng thái kết nối DB, dùng để /health-check trả về nhanh mà không query.
 */
let isConnected = false;

const isProd = env.NODE_ENV === 'production';

mongoose.connection.on('connected', () => {
  isConnected = true;
  console.info('✅ [DB] MongoDB đã kết nối');
});

mongoose.connection.on('error', (err) => {
  isConnected = false;
  console.error('❌ [DB] Lỗi kết nối MongoDB:', err.message);
});

mongoose.connection.on('disconnected', () => {
  isConnected = false;
  console.warn('⚠️ [DB] MongoDB đã ngắt kết nối');
});

/**
 * Kết nối MongoDB. Dùng `bufferCommands: false` để lỗi truy vấn khi chưa kết nối
 * được bắn ra ngay thay vì treo (hang) vô hạn.
 */
export async function connectDB(): Promise<void> {
  if (mongoose.connection.readyState >= 1) return;

  mongoose.set('strictQuery', true);

  await mongoose.connect(env.MONGODB_URI, {
    serverSelectionTimeoutMS: 10000,
    autoIndex: !isProd,
  });
}

export async function disconnectDB(): Promise<void> {
  await mongoose.disconnect();
}

export function isDBConnected(): boolean {
  return isConnected;
}

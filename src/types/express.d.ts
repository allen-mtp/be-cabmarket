import 'express';

/**
 * Mở rộng Request của Express để mang theo user đã xác thực.
 * Auth middleware sẽ gán `req.user`, các controller/service đọc được an toàn kiểu.
 */
declare module 'express' {
  interface Request {
    user?: {
      id: string;
      email: string;
    };
  }
}

export {};

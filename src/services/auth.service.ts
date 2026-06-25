import { userRepository } from '../repositories/user.repository.js';
import { ApiError } from '../utils/ApiError.js';
import { signToken } from '../utils/jwt.js';
import type { AuthResult, UserDocument } from '../types/index.js';
import type { RegisterInput, LoginInput } from '../schemas/auth.schema.js';

/**
 * AuthService — toàn bộ logic nghiệp vụ xác thực.
 * Không biết về Request/Response (đó là việc controller), chỉ nhận input thuần.
 */
export const authService = {
  async register(input: RegisterInput): Promise<AuthResult> {
    // Kiểm tra trùng email trước khi tạo. Race-condition hiếm, nhưng unique index
    // ở DB là lớp phòng vệ cuối cùng (errorMiddleware bắt code 11000).
    const exists = await userRepository.existsByEmail(input.email);
    if (exists) {
      throw ApiError.conflict('Email đã được đăng ký');
    }

    const user = await userRepository.create(input);
    return toAuthResult(user);
  },

  async login(input: LoginInput): Promise<AuthResult> {
    // Phải select password (mặc định bị ẩn) để so sánh hash.
    const user = await userRepository.findByEmail(input.email, true);
    if (!user) {
      // Thông báo chung để không lộ email nào tồn tại (chống enumeration).
      throw ApiError.unauthorized('Email hoặc mật khẩu không đúng');
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const minutes = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000);
      throw ApiError.unauthorized(`Tài khoản tạm khóa. Thử lại sau ${minutes} phút.`);
    }

    const ok = await user.comparePassword(input.password);
    if (!ok) {
      const id = String(user._id);
      await userRepository.incrementLoginAttempts(id);
      throw ApiError.unauthorized('Email hoặc mật khẩu không đúng');
    }

    await userRepository.resetLoginAttempts(String(user._id));
    return toAuthResult(user);
  },
};

/**
 * Đóng gói user document thành AuthResult { user, token }.
 * Tách riêng để register/login dùng chung, dễ đổi định dạng token sau này.
 */
function toAuthResult(user: UserDocument): AuthResult {
  const token = signToken({ sub: String(user._id), email: user.email });
  return {
    user: { id: String(user._id), email: user.email, name: user.name },
    token,
  };
}

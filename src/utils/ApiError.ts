/**
 * ApiError — Lớp lỗi chuẩn hóa dùng trong toàn app.
 * Mọi lỗi business/HTTP đều được ném dưới dạng ApiError để Global Error Handler
 * trả về response đồng nhất: { success, message, code, details? }.
 *
 * Việc chuẩn hóa kiểu lỗi giúp controller/service không cần try-catch từng trường hợp,
 * chỉ cần `throw new ApiError(...)` rồi để asyncHandler + errorMiddleware lo phần còn lại.
 */
export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: Record<string, unknown>;
  public readonly isOperational: boolean;

  constructor(
    statusCode: number,
    message: string,
    options?: {
      code?: string;
      details?: Record<string, unknown>;
      isOperational?: boolean;
    },
  ) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = options?.code ?? this.defaultCode(statusCode);
    this.details = options?.details;
    // Lỗi "operational" là lỗi dự kiến (validation, not found, auth...) — không crash app.
    this.isOperational = options?.isOperational ?? true;

    // Giữ stack trace chuẩn (V8)
    Error.captureStackTrace?.(this, this.constructor);
  }

  private defaultCode(status: number): string {
    return `HTTP_${status}`;
  }

  // ── Các factory method tiện lợi ──────────────────────────
  static badRequest(msg = 'Yêu cầu không hợp lệ', details?: Record<string, unknown>): ApiError {
    return new ApiError(400, msg, { code: 'BAD_REQUEST', details });
  }

  static unauthorized(msg = 'Không được xác thực', details?: Record<string, unknown>): ApiError {
    return new ApiError(401, msg, { code: 'UNAUTHORIZED', details });
  }

  static forbidden(msg = 'Không có quyền truy cập'): ApiError {
    return new ApiError(403, msg, { code: 'FORBIDDEN' });
  }

  static notFound(msg = 'Không tìm thấy tài nguyên'): ApiError {
    return new ApiError(404, msg, { code: 'NOT_FOUND' });
  }

  static conflict(msg = 'Tài nguyên đã tồn tại', details?: Record<string, unknown>): ApiError {
    return new ApiError(409, msg, { code: 'CONFLICT', details });
  }

  static unprocessable(msg = 'Dữ liệu không hợp lệ', details?: Record<string, unknown>): ApiError {
    return new ApiError(422, msg, { code: 'VALIDATION_ERROR', details });
  }

  static internal(msg = 'Lỗi máy chủ nội bộ'): ApiError {
    return new ApiError(500, msg, { code: 'INTERNAL_ERROR', isOperational: false });
  }
}

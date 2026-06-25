# CabMarket Backend

Backend API cho ứng dụng quản lý chi tiêu (tập trung **Tiền Taxi** và **Tiền Đi Chợ**) theo từng tháng.

Tech stack: **Node.js + Express + MongoDB (Mongoose) + TypeScript**.

## Kiến trúc

Áp dụng pattern **Controller → Service → Repository** (phiên bản đơn giản của Clean Architecture),
phân tách rõ trách nhiệm để dễ test, dễ bảo trì:

```
src/
├── config/            # Cấu hình env (zod validate) & kết nối DB
│   ├── env.ts
│   └── db.ts
├── models/            # Mongoose Schema & model (User, Transaction)
├── repositories/      # Lớp truy xuất dữ liệu (chứa MỌI thao tác DB + aggregation)
├── services/          # Lớp business logic (không biết về HTTP)
├── controllers/       # Lớp điều phối Request/Response (không chứa logic)
├── routes/            # Định nghĩa endpoint
├── middlewares/       # auth (JWT), validate (zod), error handler, 404
├── schemas/           # Zod schema validate input
├── utils/             # ApiError, asyncHandler, jwt, response, date, logger
├── types/             # Type dùng chung + augmentation Express Request
├── app.ts             # Tạo & cấu hình Express app (không start server)
└── index.ts           # Entry point: connect DB + start HTTP server + graceful shutdown
```

**Luồng xử lý 1 request:**

```
HTTP Request
  → Router
  → Middleware (cors, helmet, rate-limit, auth, validate)
  → Controller  (lấy userId từ req.user, gọi service)
  → Service     (business logic: lọc, tính dashboard, quyền)
  → Repository  (Mongoose query / aggregation)
  → DB
  ← Service trả plain data
  ← Controller format response (sendSuccess / sendPaginated)
  ← Lỗi (nếu có) → errorMiddleware → JSON đồng nhất
```

## Cài đặt

```bash
# 1. Cài dependencies
npm install

# 2. Tạo file .env từ template
cp .env.example .env
#    → Đổi JWT_SECRET, MONGODB_URI cho phù hợp

# 3. Đảm bảo MongoDB đang chạy (mặc định mongodb://127.0.0.1:27017/cabmarket)

# 4. Chạy dev (tsx watch, auto-reload)
npm run dev

# 5. Build & chạy production
npm run build
npm start
```

Server chạy tại `http://localhost:8000`, API base: `http://localhost:8000/api`
(khớp với `NEXT_PUBLIC_API_URL` của frontend).

## Scripts

| Script | Mô tả |
|---|---|
| `npm run dev` | Chạy dev với hot-reload (tsx watch) |
| `npm run build` | Build TypeScript → `dist/` |
| `npm start` | Chạy bản build production |
| `npm run typecheck` | Kiểm tra kiểu (no emit) |
| `npm run lint` | ESLint + Prettier (0 warning) |
| `npm run lint:fix` | Tự động sửa lỗi format |

## Biến môi trường (.env)

| Biến | Mặc định | Mô tả |
|---|---|---|
| `NODE_ENV` | development | development / test / production |
| `PORT` | 8000 | Port server |
| `CLIENT_URL` | http://localhost:3000 | Origin frontend (CORS), phân cách `,` nếu nhiều |
| `MONGODB_URI` | mongodb://127.0.0.1:27017/cabmarket | Connection string MongoDB |
| `JWT_SECRET` | — | Secret ký JWT (≥ 16 ký tự) |
| `JWT_EXPIRES_IN` | 7d | Thời hạn token |
| `BCRYPT_SALT_ROUNDS` | 10 | Salt rounds cho bcrypt |
| `RATE_LIMIT_WINDOW_MS` | 900000 | Cửa sổ rate limit (ms) |
| `RATE_LIMIT_MAX` | 300 | Số request tối đa / cửa sổ |

## API Endpoints

### Auth (public)

#### `POST /api/auth/register`
Đăng ký tài khoản. Password được hash bằng bcrypt trước khi lưu.

```jsonc
// Request body
{ "name": "Allen", "email": "allen@test.com", "password": "secret123" }

// 201 Response
{
  "success": true,
  "data": {
    "user": { "id": "6a3b...", "email": "allen@test.com", "name": "Allen" },
    "token": "eyJhbGc..."   // JWT, frontend lưu vào localStorage["auth_token"]
  }
}
```

#### `POST /api/auth/login`
```jsonc
// Request body
{ "email": "allen@test.com", "password": "secret123" }

// 200 Response: cùng shape như register
```

### Transactions (cần JWT: `Authorization: Bearer <token>`)

#### `POST /api/transactions` — Thêm chi tiêu
Validate bằng Zod (amount nguyên dương, category enum, date hợp lệ, note ≤ 255).
```jsonc
// Request body
{ "amount": 50000, "category": "taxi", "date": "2026-06-24", "note": "Grab đi làm" }

// 201 Response
{
  "success": true,
  "data": {
    "id": "6a3b...", "amount": 50000, "category": "taxi",
    "note": "Grab đi làm", "date": "2026-06-24T00:00:00.000Z",
    "createdAt": "...", "updatedAt": "..."
  }
}
```

#### `GET /api/transactions` — Danh sách (lọc theo tháng/năm + phân trang)
| Query | Kiểu | Mặc định | Mô tả |
|---|---|---|---|
| `month` | number (1-12) | tháng hiện tại nếu có `year` | Lọc theo tháng |
| `year` | number | năm hiện tại nếu có `month` | Lọc theo năm |
| `category` | `taxi` \| `market` \| `all` | — | Lọc theo danh mục |
| `page` | number ≥ 1 | 1 | Trang hiện tại |
| `limit` | number 1-100 | 20 | Số item / trang |

```jsonc
// 200 Response
{
  "success": true,
  "data": [ /* Transaction[] */ ],
  "meta": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 }
}
```

#### `GET /api/transactions/dashboard` — Dữ liệu biểu đồ / tổng quan
> Đây là phiên bản nâng cấp của `/summary` (yêu cầu gốc): ngoài tổng tháng hiện tại
> chia theo category, còn trả về **so sánh 6 tháng gần nhất** để frontend vẽ biểu đồ.

```jsonc
// 200 Response
{
  "success": true,
  "data": {
    "summary": {
      "totalThisMonth": 170000,
      "taxiThisMonth": 50000,
      "marketThisMonth": 120000,
      "lastMonthTotal": 80000,
      "taxiPercentage": 29.41,
      "marketPercentage": 70.59
    },
    "monthlyComparison": [
      { "month": "2026-01", "monthLabel": "Tháng 1", "taxi": 0, "market": 0, "total": 0 }
      // ... 6 tháng gần nhất, cũ → mới
    ]
  }
}
```

#### `DELETE /api/transactions/:id` — Xóa giao dịch
- `204 No Content` khi thành công.
- `400` nếu id không phải ObjectId hợp lệ.
- `404` nếu không tồn tại hoặc **không thuộc user** (bảo mật: không leak sự tồn tại).

## Format lỗi (Global Error Handler)

Mọi lỗi đều trả JSON đồng nhất, khớp với shape `ApiError` mà frontend (`src/lib/api.ts`) expect:

```jsonc
{
  "success": false,
  "message": "Dữ liệu không hợp lệ",
  "code": "VALIDATION_ERROR",
  "details": { "amount": ["Số tiền phải lớn hơn 0"] }   // có thể có
}
```

Các `code` phổ biến: `BAD_REQUEST`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`,
`CONFLICT`, `VALIDATION_ERROR`, `RATE_LIMITED`, `HTTP_xxx`, `INTERNAL_ERROR`.

## Bảo mật

- **Password**: hash bằng bcrypt (`select: false` — mặc định query không trả password).
- **JWT**: mọi route `/transactions` đều qua `auth` middleware; userId lấy từ token,
  **không bao giờ** tin userId từ body/query (chống vertical privilege escalation).
- **Cô lập dữ liệu**: user A không thể xem/xóa transaction của user B
  (mọi query/delete đều gắn `userId` từ token).
- **Helmet** (HTTP security headers), **CORS** whitelist, **rate limiting**,
  **express-mongo-sanitize** (chống NoSQL injection), **HPP** (chống HTTP param pollution).
- **Graceful shutdown**: bắt SIGINT/SIGTERM, đóng server + DB an toàn.

## Lưu ý thiết kế

- Field ghi chú dùng tên **`note`** (không phải `description`) để khớp đúng contract
  frontend (`src/types/index.ts` & `src/lib/validations/transaction.ts`).
- Response Transaction dùng `id` (không phải `_id`), `date`/`createdAt`/`updatedAt`
  là ISO string — được xử lý bởi `toJSON` transform trong model.
- Dashboard tính tháng theo **giờ địa phương** (`Asia/Ho_Chi_Minh`) bằng `$dateToParts`
  trong aggregation để không bị lệch ngày do UTC offset.
- Aggregation pipeline **cast thủ công** `userId` string → `ObjectId` (Mongoose
  không auto-cast trong aggregation như `find`).

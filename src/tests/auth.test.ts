import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createTestApp } from './test-app.js';
import { extractCookie } from './helpers.js';

const app = createTestApp();

describe('Auth API', () => {
  const user = {
    name: 'Test User',
    email: 'test@cabmarket.com',
    password: 'Password1',
  };

  let cookie = '';

  describe('POST /api/auth/register', () => {
    it('nên tạo tài khoản mới thành công', async () => {
      const res = await request(app).post('/api/auth/register').send(user).expect(201);

      expect(res.body.success).toBe(true);
      expect(res.body.data.user).toHaveProperty('id');
      expect(res.body.data.user.email).toBe(user.email);
      expect(res.body.data.user.name).toBe(user.name);

      cookie = extractCookie(res);
      expect(cookie).toBeTruthy();
    });

    it('nên từ chối email đã tồn tại', async () => {
      await request(app).post('/api/auth/register').send(user).expect(201);

      const res = await request(app).post('/api/auth/register').send(user).expect(409);

      expect(res.body.success).toBe(false);
      expect(res.body.code).toBe('CONFLICT');
    });

    it('nên từ chối mật khẩu yếu', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ name: 'Weak', email: 'weak@test.com', password: 'short' })
        .expect(422);

      expect(res.body.success).toBe(false);
    });

    it('nên từ chối email không hợp lệ', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ name: 'Bad', email: 'not-an-email', password: 'Password1' })
        .expect(422);

      expect(res.body.success).toBe(false);
    });

    it('nên từ chối thiếu tên', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ email: 'notest@test.com', password: 'Password1' })
        .expect(422);

      expect(res.body.success).toBe(false);
    });
  });

  describe('POST /api/auth/login', () => {
    it('nên đăng nhập thành công với email/password đúng', async () => {
      const reg = await request(app).post('/api/auth/register').send(user).expect(201);

      expect(extractCookie(reg)).toBeTruthy();

      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: user.email, password: user.password })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.user.email).toBe(user.email);
      expect(extractCookie(res)).toBeTruthy();
    });

    it('nên từ chối sai mật khẩu', async () => {
      await request(app).post('/api/auth/register').send(user).expect(201);

      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: user.email, password: 'WrongPass1' })
        .expect(401);

      expect(res.body.success).toBe(false);
    });

    it('nên từ chối email không tồn tại', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'nobody@test.com', password: 'Password1' })
        .expect(401);

      expect(res.body.success).toBe(false);
    });
  });

  describe('GET /api/auth/me', () => {
    it('nên trả về user khi có cookie hợp lệ', async () => {
      const res = await request(app).get('/api/auth/me').set('Cookie', cookie).expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.user.email).toBe(user.email);
    });

    it('nên từ chối khi không có cookie', async () => {
      const res = await request(app).get('/api/auth/me').expect(401);

      expect(res.body.success).toBe(false);
    });
  });

  describe('POST /api/auth/logout', () => {
    it('nên xóa cookie khi logout', async () => {
      const res = await request(app).post('/api/auth/logout').set('Cookie', cookie).expect(200);

      expect(res.body.success).toBe(true);

      const clearCookie = extractCookie(res);
      expect(clearCookie).toContain('cabmarket_token=;');
    });
  });
});

import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createTestApp } from './test-app.js';
import { extractCookie } from './helpers.js';

const app = createTestApp();

describe('Transactions API', () => {
  let cookie = '';
  let txId = '';

  beforeEach(async () => {
    const reg = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Tx User', email: 'tx@test.com', password: 'Password1' });

    cookie = extractCookie(reg);
    expect(cookie).toBeTruthy();

    await request(app)
      .put('/api/members')
      .set('Cookie', cookie)
      .send({ members: ['A', 'B', 'C'] });
  });

  describe('POST /api/transactions', () => {
    it('nên tạo giao dịch taxi thành công', async () => {
      const res = await request(app)
        .post('/api/transactions')
        .set('Cookie', cookie)
        .send({
          amount: 30000,
          category: 'taxi',
          date: '2025-06-25',
          payer: 'A',
          participants: ['A', 'B'],
          session: 'sang',
        })
        .expect(201);

      expect(res.body.success).toBe(true);
      expect(res.body.data.amount).toBe(30000);
      expect(res.body.data.category).toBe('taxi');
      txId = res.body.data.id;
    });

    it('nên tạo giao dịch market thành công', async () => {
      const res = await request(app)
        .post('/api/transactions')
        .set('Cookie', cookie)
        .send({
          amount: 50000,
          category: 'market',
          date: '2025-06-25',
          payer: 'B',
          participants: ['A', 'B', 'C'],
          note: 'Mua đồ ăn',
        })
        .expect(201);

      expect(res.body.success).toBe(true);
      expect(res.body.data.category).toBe('market');
      expect(res.body.data.note).toBe('Mua đồ ăn');
    });

    it('nên từ chối taxi thiếu session', async () => {
      const res = await request(app)
        .post('/api/transactions')
        .set('Cookie', cookie)
        .send({
          amount: 30000,
          category: 'taxi',
          date: '2025-06-25',
          payer: 'A',
          participants: ['A', 'B'],
        })
        .expect(422);

      expect(res.body.success).toBe(false);
    });

    it('nên từ chối market thiếu note', async () => {
      const res = await request(app)
        .post('/api/transactions')
        .set('Cookie', cookie)
        .send({
          amount: 50000,
          category: 'market',
          date: '2025-06-25',
          payer: 'B',
          participants: ['A', 'B', 'C'],
        })
        .expect(422);

      expect(res.body.success).toBe(false);
    });

    it('nên từ chối tiền âm', async () => {
      const res = await request(app)
        .post('/api/transactions')
        .set('Cookie', cookie)
        .send({
          amount: -1000,
          category: 'taxi',
          date: '2025-06-25',
          payer: 'A',
          participants: ['A'],
          session: 'sang',
        })
        .expect(422);

      expect(res.body.success).toBe(false);
    });

    it('nên từ chối không có người đi', async () => {
      const res = await request(app)
        .post('/api/transactions')
        .set('Cookie', cookie)
        .send({
          amount: 30000,
          category: 'taxi',
          date: '2025-06-25',
          payer: 'A',
          participants: [],
          session: 'sang',
        })
        .expect(422);

      expect(res.body.success).toBe(false);
    });
  });

  describe('GET /api/transactions', () => {
    beforeEach(async () => {
      const res = await request(app)
        .post('/api/transactions')
        .set('Cookie', cookie)
        .send({
          amount: 40000,
          category: 'taxi',
          date: '2025-06-25',
          payer: 'A',
          participants: ['A', 'B'],
          session: 'chieu',
        });
      txId = res.body.data.id;
    });

    it('nên lấy danh sách giao dịch', async () => {
      const res = await request(app)
        .get('/api/transactions')
        .set('Cookie', cookie)
        .query({ month: 6, year: 2025 })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.length).toBeGreaterThanOrEqual(1);
      expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
    });

    it('nên lọc theo category', async () => {
      const res = await request(app)
        .get('/api/transactions')
        .set('Cookie', cookie)
        .query({ category: 'taxi' })
        .expect(200);

      expect(res.body.data.every((t: { category: string }) => t.category === 'taxi')).toBe(true);
    });
  });

  describe('PUT /api/transactions/:id', () => {
    beforeEach(async () => {
      const res = await request(app)
        .post('/api/transactions')
        .set('Cookie', cookie)
        .send({
          amount: 40000,
          category: 'taxi',
          date: '2025-06-25',
          payer: 'A',
          participants: ['A', 'B'],
          session: 'sang',
        });
      txId = res.body.data.id;
    });

    it('nên cập nhật giao dịch thành công', async () => {
      const res = await request(app)
        .put(`/api/transactions/${txId}`)
        .set('Cookie', cookie)
        .send({
          amount: 50000,
          category: 'taxi',
          date: '2025-06-25',
          payer: 'B',
          participants: ['B', 'C'],
          session: 'chieu',
        })
        .expect(200);

      expect(res.body.data.amount).toBe(50000);
      expect(res.body.data.payer).toBe('B');
    });

    it('nên từ chối cập nhật giao dịch với ID sai định dạng', async () => {
      await request(app)
        .put('/api/transactions/invalid-id')
        .set('Cookie', cookie)
        .send({
          amount: 50000,
          category: 'taxi',
          date: '2025-06-25',
          payer: 'B',
          participants: ['B', 'C'],
          session: 'sang',
        })
        .expect(400);
    });
  });

  describe('DELETE /api/transactions/:id', () => {
    beforeEach(async () => {
      const res = await request(app)
        .post('/api/transactions')
        .set('Cookie', cookie)
        .send({
          amount: 40000,
          category: 'taxi',
          date: '2025-06-25',
          payer: 'A',
          participants: ['A', 'B'],
          session: 'sang',
        });
      txId = res.body.data.id;
    });

    it('nên xóa giao dịch thành công', async () => {
      await request(app).delete(`/api/transactions/${txId}`).set('Cookie', cookie).expect(204);

      const res = await request(app).get('/api/transactions').set('Cookie', cookie).expect(200);

      expect(res.body.data.length).toBe(0);
    });
  });

  describe('GET /api/transactions/dashboard', () => {
    beforeEach(async () => {
      await request(app)
        .post('/api/transactions')
        .set('Cookie', cookie)
        .send({
          amount: 100000,
          category: 'taxi',
          date: '2025-06-15',
          payer: 'A',
          participants: ['A', 'B'],
          session: 'sang',
        });

      await request(app)
        .post('/api/transactions')
        .set('Cookie', cookie)
        .send({
          amount: 50000,
          category: 'market',
          date: '2025-06-20',
          payer: 'B',
          participants: ['A', 'B', 'C'],
          note: 'Mua nước',
        });
    });

    it('nên trả về dữ liệu dashboard', async () => {
      const res = await request(app)
        .get('/api/transactions/dashboard')
        .set('Cookie', cookie)
        .query({ month: 6, year: 2025 })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.summary).toHaveProperty('totalThisMonth');
      expect(res.body.data.summary.taxiThisMonth).toBe(100000);
      expect(res.body.data.summary.marketThisMonth).toBe(50000);
    });
  });
});

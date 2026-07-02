import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createTestApp } from './test-app.js';
import { extractCookie } from './helpers.js';

const app = createTestApp();

describe('Members API', () => {
  let cookie = '';

  beforeEach(async () => {
    const reg = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Member User', email: `member${Date.now()}@test.com`, password: 'Password1' });

    cookie = extractCookie(reg);
    expect(cookie).toBeTruthy();
  });

  describe('PUT /api/members', () => {
    it('nên cập nhật danh sách thành viên', async () => {
      const res = await request(app)
        .put('/api/members')
        .set('Cookie', cookie)
        .send({ members: ['An', 'Bình', 'Châu'] })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.members).toEqual(['An', 'Bình', 'Châu']);
    });

    it('nên loại bỏ trùng lặp (case-insensitive)', async () => {
      const res = await request(app)
        .put('/api/members')
        .set('Cookie', cookie)
        .send({ members: ['An', 'an', 'AN'] })
        .expect(200);

      expect(res.body.data.members.length).toBe(1);
      expect(res.body.data.members[0]).toBe('An');
    });

    it('nên từ chối tên rỗng trong mảng', async () => {
      const res = await request(app)
        .put('/api/members')
        .set('Cookie', cookie)
        .send({ members: ['An', ''] })
        .expect(422);

      expect(res.body.success).toBe(false);
    });
  });

  describe('GET /api/members', () => {
    it('nên trả về danh sách thành viên', async () => {
      await request(app)
        .put('/api/members')
        .set('Cookie', cookie)
        .send({ members: ['An', 'Bình'] });

      const res = await request(app).get('/api/members').set('Cookie', cookie).expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.members).toEqual(['An', 'Bình']);
    });

    it('nên trả về mảng rỗng khi chưa cài đặt', async () => {
      const res = await request(app).get('/api/members').set('Cookie', cookie).expect(200);

      expect(res.body.data.members).toEqual([]);
    });
  });

  describe('GET /api/members/balances', () => {
    beforeEach(async () => {
      await request(app)
        .put('/api/members')
        .set('Cookie', cookie)
        .send({ members: ['A', 'B'] });

      await request(app)
        .post('/api/transactions')
        .set('Cookie', cookie)
        .send({
          amount: 30000,
          category: 'taxi',
          date: '2025-06-25',
          payer: 'A',
          participants: ['A', 'B'],
          session: 'sang',
        });
    });

    it('nên tính toán công nợ đúng', async () => {
      const res = await request(app).get('/api/members/balances').set('Cookie', cookie).expect(200);

      expect(res.body.success).toBe(true);
      const balances: Array<{ name: string; loan: number; lent: number; balance: number }> =
        res.body.data.balances;

      expect(balances.length).toBeGreaterThanOrEqual(1);
      const b = balances.find((x) => x.name === 'B');
      expect(b).toBeDefined();
      expect(b!.loan).toBe(15000);
      expect(b!.balance).toBe(-15000);
    });
  });

  describe('PUT /api/members/settle', () => {
    beforeEach(async () => {
      await request(app)
        .put('/api/members')
        .set('Cookie', cookie)
        .send({ members: ['A', 'B'] });

      await request(app)
        .post('/api/transactions')
        .set('Cookie', cookie)
        .send({
          amount: 30000,
          category: 'taxi',
          date: '2025-06-25',
          payer: 'A',
          participants: ['A', 'B'],
          session: 'sang',
        });
    });

    it('nên đánh dấu đã trả cho 1 thành viên', async () => {
      const res = await request(app)
        .put('/api/members/settle')
        .set('Cookie', cookie)
        .send({ name: 'B' })
        .expect(200);

      const balances: Array<{ name: string; balance: number }> = res.body.data.balances;
      const b = balances.find((x) => x.name === 'B');
      expect(b).toBeDefined();
      expect(b!.balance).toBe(0);
    });
  });

  describe('GET /api/members/spending', () => {
    beforeEach(async () => {
      await request(app)
        .put('/api/members')
        .set('Cookie', cookie)
        .send({ members: ['A', 'B', 'C'] });

      await request(app)
        .post('/api/transactions')
        .set('Cookie', cookie)
        .send({
          amount: 100000,
          category: 'taxi',
          date: '2025-06-15',
          payer: 'A',
          participants: ['A', 'B', 'C'],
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
          participants: ['A', 'B'],
          note: 'Mua đồ',
        });
    });

    it('nên tính chi tiêu theo người, bao gồm tổng toàn thời gian', async () => {
      const res = await request(app)
        .get('/api/members/spending')
        .set('Cookie', cookie)
        .query({ month: 6, year: 2025 })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.total).toBeGreaterThan(0);
      expect(res.body.data.allTimeTotal).toBeGreaterThanOrEqual(res.body.data.total);

      const items: Array<{ name: string; amount: number }> = res.body.data.items;
      const consumerA = items.find((i: { name: string }) => i.name === 'A');
      expect(consumerA).toBeDefined();
      // A tham gia 2 giao dịch: taxi 100k/3=33333.33 + market 50k/2=25000 = 58333.33
      expect(consumerA!.amount).toBe(58333);

      const allTimeItems: Array<{ name: string; amount: number }> = res.body.data.allTimeItems;
      expect(allTimeItems.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('Auth required', () => {
    it('nên từ chối truy cập members khi không đăng nhập', async () => {
      await request(app).get('/api/members').expect(401);
    });

    it('nên từ chối truy cập balances khi không đăng nhập', async () => {
      await request(app).get('/api/members/balances').expect(401);
    });
  });
});

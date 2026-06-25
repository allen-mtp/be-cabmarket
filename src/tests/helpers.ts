import type { Response } from 'supertest';

export function extractCookie(res: Response): string {
  const cookies = res.headers['set-cookie'];
  if (!cookies) return '';
  if (Array.isArray(cookies)) {
    const tokenCookie = cookies.find((c) => c?.startsWith('cabmarket_token='));
    return tokenCookie ?? cookies[0] ?? '';
  }
  return String(cookies);
}

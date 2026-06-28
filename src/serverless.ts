import { createApp } from './app.js';

const app = createApp();

export default async function handler(req: any, res: any) {
  return new Promise<void>((resolve, reject) => {
    app(req, res, (err: any) => {
      if (err) reject(err);
      else resolve();
    });
  });
}
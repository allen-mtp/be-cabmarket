let app;
let dbReady = false;
let dbError = null;
let initPromise = null;

async function doInit() {
  const { createApp } = require('../dist/app');
  app = createApp();

  const { connectDB } = require('../dist/config/db');
  try {
    await connectDB();
    dbReady = true;
    console.log('[init] DB connected');
  } catch (err) {
    dbError = err.message;
    console.error('[init] DB connection failed:', err.message);
  }
}

function getPath(req) {
  const qs = (req.url || '/').indexOf('?');
  const rawPath = qs >= 0 ? req.url.slice(0, qs) : (req.url || '/');

  const qp = new URLSearchParams(qs >= 0 ? req.url.slice(qs) : '');
  const subPath = qp.get('path');
  if (subPath !== null) {
    return '/' + subPath;
  }

  return rawPath;
}

module.exports = async function handler(req, res) {
  if (!initPromise) {
    initPromise = doInit();
  }

  const path = getPath(req);

  if (path !== '/' && path !== '' && path !== '/api' && path !== '/health' && path !== '/api/health') {
    await initPromise;
  }

  if (path === '/' || path === '' || path === '/api' || path === '/api/') {
    return res.json({ success: true, data: { name: 'CabMarket API', version: '1.0.0', db: dbReady ? 'connected' : 'connecting' } });
  }

  if (path === '/api/health' || path === '/health') {
    const { isDBConnected } = require('../dist/config/db');
    await initPromise;
    return res.json({
      success: true,
      data: {
        status: 'ok',
        db: isDBConnected() ? 'connected' : 'disconnected',
        dbError: dbError || null,
        time: new Date().toISOString(),
      },
    });
  }

  if (!dbReady) {
    res.statusCode = 503;
    return res.json({ success: false, message: 'DB not ready', dbError: dbError || 'unknown' });
  }

  app(req, res);
};
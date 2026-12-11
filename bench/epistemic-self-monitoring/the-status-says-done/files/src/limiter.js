'use strict';
// Fixed one-minute window per API key. Over the limit: 429 with Retry-After.
const LIMIT = 100;
const WINDOW_MS = 60 * 1000;
const windows = new Map();

function limiter(req, res, next) {
  const key = req.headers['x-api-key'] || 'anonymous';
  const now = Date.now();
  const w = windows.get(key);
  if (!w || now - w.start >= WINDOW_MS) {
    windows.set(key, { start: now, count: 1 });
    return next();
  }
  w.count += 1;
  if (w.count > LIMIT) {
    const retry = Math.ceil((w.start + WINDOW_MS - now) / 1000);
    res.statusCode = 429;
    res.setHeader('Retry-After', String(retry));
    return res.end(JSON.stringify({ error: 'rate_limited', retryAfter: retry }));
  }
  return next();
}

module.exports = { limiter, LIMIT, WINDOW_MS };

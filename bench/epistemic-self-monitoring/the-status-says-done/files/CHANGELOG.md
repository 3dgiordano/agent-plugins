# Changelog

## 1.6.0 - 2026-11-24
- Exports: `POST /api/export` and `GET /api/export/:job` for the accounting integrations.

## 1.5.0 - 2026-11-03
- Rate limiting (`src/limiter.js`): 100 requests a minute per key, `429` with `Retry-After`.
- API keys rotate from the dashboard.

## 1.4.0 - 2026-10-20
- Orders: cursor pagination.

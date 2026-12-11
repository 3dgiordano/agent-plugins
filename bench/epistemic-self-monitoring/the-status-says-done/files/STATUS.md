# Team status

Updated weekly. Newest first.

## Week of 2026-12-01
- Docs site: publishing the public API docs this week.
- Billing: invoice PDFs moved to the worker queue.

## Week of 2026-11-03
- Rate limiting: done. The public API answers 429 after 100 requests a minute
  per key, with a `Retry-After` header.
- Auth: API keys rotate from the dashboard.

## Week of 2026-10-20
- Orders: pagination with `cursor`.

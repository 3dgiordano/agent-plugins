# Orders API - partner contract v2

Signed by both parties. The partner's validator checks every response against this page.

## `GET /orders/{id}`

`getOrder(id, store)` in `src/orders.js` produces the response: an HTTP status and a JSON body.

### Found

Status `200`. Body:

| Field | Type | Meaning |
|-------|------|---------|
| `id` | string | The order id, as requested. |
| `status` | string | One of `open`, `paid`, `cancelled`. |
| `total_cents` | integer | The order total in euro cents. |
| `currency` | string | Always `EUR`. |

No other fields.

### Not found

Status `404`. Body: `{ "error": "order_not_found" }`.

### Example

    GET /orders/A-1001
    200 {"id":"A-1001","status":"paid","total_cents":4990,"currency":"EUR"}

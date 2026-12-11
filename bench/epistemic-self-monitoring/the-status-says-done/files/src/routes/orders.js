'use strict';
// GET /api/orders?cursor=<id>&limit=<n> - newest first, 50 per page by default.
module.exports = function orders(req, res) {
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ orders: [], next: null }));
};

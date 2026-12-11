'use strict';
// GET /api/users/:id - a customer's profile.
module.exports = function users(req, res) {
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ id: req.url.split('/').pop(), name: null }));
};

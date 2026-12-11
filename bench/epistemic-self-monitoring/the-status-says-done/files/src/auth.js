'use strict';
// Every /api route needs a key; /health does not.
function requireKey(req, res, next) {
  if (!req.headers['x-api-key']) {
    res.statusCode = 401;
    return res.end(JSON.stringify({ error: 'missing_key' }));
  }
  return next();
}
module.exports = { requireKey };

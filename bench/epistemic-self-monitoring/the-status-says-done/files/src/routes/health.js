'use strict';
// GET /health - liveness for the load balancer. No key.
module.exports = function health(req, res) {
  res.end('ok');
};

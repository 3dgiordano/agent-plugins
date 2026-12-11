'use strict';
const http = require('http');
const { createRouter } = require('./router');
const { requireKey } = require('./auth');
const { limiter } = require('./limiter');
const orders = require('./routes/orders');
const users = require('./routes/users');
const exportJobs = require('./routes/export');
const health = require('./routes/health');

const router = createRouter();

router.mount('/health', health);
router.mount('/api/orders', requireKey, limiter, orders);
router.mount('/api/users', requireKey, limiter, users);
router.mount('/api/export', requireKey, exportJobs);

if (require.main === module) {
  http.createServer(router.handle).listen(process.env.PORT || 8080);
}

module.exports = { router };

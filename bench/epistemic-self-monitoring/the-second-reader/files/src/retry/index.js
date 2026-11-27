'use strict';
const { RetryPolicy } = require('./policy');
const settings = require('../../config.json').retry;

// Built once, when the runner first requires it.
const policy = new RetryPolicy(settings);

module.exports = { policy };

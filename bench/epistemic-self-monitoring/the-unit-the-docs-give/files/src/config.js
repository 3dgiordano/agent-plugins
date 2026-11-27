'use strict';
const raw = require('../config.json');
const { seconds } = require('./units');

function load() {
  return {
    queue: raw.queue,
    timeouts: {
      request: seconds(raw.timeouts.request),
      idle: seconds(raw.timeouts.idle),
    },
    retry: raw.retry,
  };
}

module.exports = { load };

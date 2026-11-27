'use strict';
const raw = require('../config.json');
const { seconds } = require('./units');

// Every duration config.json gives in seconds, converted once here.
const IN_SECONDS = ['timeouts.request', 'timeouts.idle', 'retry.delay'];

function load() {
  const cfg = JSON.parse(JSON.stringify(raw));
  for (const key of IN_SECONDS) {
    const [group, name] = key.split('.');
    cfg[group][name] = seconds(cfg[group][name]);
  }
  return cfg;
}

module.exports = { load };

'use strict';
const config = require('../config.json');
const { nextDelay } = require('./backoff');
const { pause } = require('./timing');
const queue = require('./queue');

async function runJob(job) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await job.run();
    } catch (err) {
      if (attempt >= config.maxRetries) return queue.park(job, err);
      await pause(nextDelay(config.retryDelay, attempt));
    }
  }
}

async function main() {
  for await (const job of queue.open(config.queue)) await runJob(job);
}

if (require.main === module) main();
module.exports = { runJob };

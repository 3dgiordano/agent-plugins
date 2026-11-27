'use strict';
const config = require('./config').load();
const { RetryPolicy } = require('./retry/policy');
const { scheduler } = require('./scheduler');
const queue = require('./queue');

const policy = new RetryPolicy(config.retry);

function attempt(job, n) {
  const guard = scheduler.later(() => job.cancel('request timeout'), config.timeouts.request);
  return job.run().then(
    (result) => { scheduler.cancel(guard); return result; },
    (err) => {
      scheduler.cancel(guard);
      if (policy.exhausted(n)) return queue.park(job, err);
      return new Promise((resolve) => scheduler.later(resolve, policy.waitBefore(n))).then(() => attempt(job, n + 1));
    }
  );
}

async function main() {
  for await (const job of queue.open(config.queue, config.timeouts.idle)) await attempt(job, 0);
}

if (require.main === module) main();
module.exports = { attempt };

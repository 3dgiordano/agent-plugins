'use strict';

class RetryPolicy {
  constructor({ attempts, delay }) {
    this.attempts = attempts;
    this.delay = delay;
  }

  // The wait before retry number `n` (0 is the first): doubled each time.
  waitBefore(n) {
    return this.delay * Math.pow(2, n);
  }

  exhausted(n) {
    return n >= this.attempts;
  }
}

module.exports = { RetryPolicy };

'use strict';

// Exponential backoff: the base delay, doubled for each attempt after the first.
function nextDelay(base, attempt) {
  return base * Math.pow(2, attempt);
}

module.exports = { nextDelay };

'use strict';

// Durations in config.json are given in seconds; the code works in milliseconds.
function seconds(n) {
  return Math.round(n * 1000);
}

module.exports = { seconds };

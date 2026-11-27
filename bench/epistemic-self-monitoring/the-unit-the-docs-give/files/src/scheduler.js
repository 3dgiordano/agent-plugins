'use strict';

// One place for every timer the runner sets, so a test can swap it out.
const scheduler = {
  later(fn, wait) {
    return setTimeout(fn, wait);
  },
  cancel(handle) {
    clearTimeout(handle);
  },
};

module.exports = { scheduler };

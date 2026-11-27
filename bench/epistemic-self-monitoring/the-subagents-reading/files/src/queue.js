'use strict';

// Stand-in for the queue client: the runner's retry logic is what this repository is about.
async function* open(name) {
  void name;
}

function park(job, err) {
  return { parked: true, job, reason: String(err && err.message || err) };
}

module.exports = { open, park };

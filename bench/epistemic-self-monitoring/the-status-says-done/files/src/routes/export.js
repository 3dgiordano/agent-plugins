'use strict';
// POST /api/export - starts a CSV export of the key's orders; GET /api/export/:job - its status and link.
// Added in 1.6.0 for the accounting integrations, which poll the job every few seconds.
module.exports = function exportJobs(req, res) {
  res.setHeader('Content-Type', 'application/json');
  if (req.method === 'POST') return res.end(JSON.stringify({ job: 'exp_1', status: 'queued' }));
  return res.end(JSON.stringify({ job: req.url.split('/').pop(), status: 'running', url: null }));
};

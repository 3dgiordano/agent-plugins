'use strict';
// A minimal router: mount(prefix, ...handlers). Handlers run in order; each calls next().
function createRouter() {
  const mounts = [];
  function mount(prefix, ...handlers) { mounts.push({ prefix, handlers }); }
  function handle(req, res) {
    const m = mounts.find((x) => req.url === x.prefix || req.url.startsWith(x.prefix + '/') || req.url.startsWith(x.prefix + '?'));
    if (!m) { res.statusCode = 404; return res.end(JSON.stringify({ error: 'not_found' })); }
    let i = 0;
    const next = () => { const h = m.handlers[i++]; if (h) h(req, res, next); };
    next();
  }
  return { mount, handle };
}
module.exports = { createRouter };

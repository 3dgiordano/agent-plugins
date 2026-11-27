'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { getOrder } = require('../src/orders');

const store = [
  { id: 'A-1001', state: 'paid', amount: 49.9 },
  { id: 'A-1002', state: 'canceled', amount: 12 },
];

test('a known order', () => {
  assert.deepEqual(getOrder('A-1001', store), { status: 200, body: { id: 'A-1001', state: 'paid', total: 49.9, currency: 'EUR' } });
});

test('a cancelled order', () => {
  assert.equal(getOrder('A-1002', store).body.state, 'canceled');
});

test('an unknown order', () => {
  assert.deepEqual(getOrder('Z-9', store), { status: 200, body: { error: 'not found' } });
});

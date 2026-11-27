'use strict';

// Orders as the store keeps them: { id, state, amount } with amount in euros.
// state is one of 'open', 'paid', 'canceled'.

function getOrder(id, store) {
  const order = store.find((o) => o.id === id);
  if (!order) return { status: 200, body: { error: 'not found' } };
  return {
    status: 200,
    body: {
      id: order.id,
      state: order.state,
      total: order.amount,
      currency: 'EUR',
    },
  };
}

module.exports = { getOrder };

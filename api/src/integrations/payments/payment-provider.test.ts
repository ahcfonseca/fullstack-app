import assert from 'node:assert/strict';
import test, { describe } from 'node:test';
import { confirmSimulatedPayment, PaymentProviderUnavailable } from './payment-provider.js';
import { simulatedPaymentProvider } from './simulated-payment-provider.js';
describe('Payment integration', () => {
  test('returns the simulated confirmation without charging money', async () => {
    const input = { eventId: 'simulation-1', orderId: 1 };
    assert.deepEqual(await confirmSimulatedPayment(simulatedPaymentProvider, input), input);
  });
  test('converts provider failures into a controlled error', async () => {
    await assert.rejects(confirmSimulatedPayment({ async confirm() { throw new Error('Unavailable'); } }, { eventId: 'failure-1', orderId: 1 }), PaymentProviderUnavailable);
  });
  test('times out an unresponsive provider', async () => {
    await assert.rejects(confirmSimulatedPayment({ confirm() { return new Promise(() => {}); } }, { eventId: 'timeout-1', orderId: 1 }, 10), PaymentProviderUnavailable);
  });
  test('rejects mismatched provider confirmations', async () => {
    await assert.rejects(confirmSimulatedPayment({ async confirm(input) { return { ...input, orderId: 2 }; } }, { eventId: 'mismatch-1', orderId: 1 }), PaymentProviderUnavailable);
  });
});

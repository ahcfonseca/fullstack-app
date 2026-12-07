import type { PaymentProvider } from './payment-provider.js';
export const simulatedPaymentProvider: PaymentProvider = {
  async confirm(input, signal) {
    signal.throwIfAborted();
    return { ...input };
  },
};

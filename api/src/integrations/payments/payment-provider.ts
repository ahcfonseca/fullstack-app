export type PaymentConfirmation = { eventId: string; orderId: number };
export interface PaymentProvider {
  confirm(input: PaymentConfirmation, signal: AbortSignal): Promise<PaymentConfirmation>;
}
export class PaymentProviderUnavailable extends Error {
  constructor() { super('Payment simulation unavailable. Please try again.'); }
}
export async function confirmSimulatedPayment(
  provider: PaymentProvider,
  input: PaymentConfirmation,
  timeoutMs = 2000,
): Promise<PaymentConfirmation> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => { controller.abort(); reject(new PaymentProviderUnavailable()); }, timeoutMs);
    });
    const confirmation = await Promise.race([provider.confirm(input, controller.signal), timeout]);
    if (confirmation.eventId !== input.eventId || confirmation.orderId !== input.orderId) throw new PaymentProviderUnavailable();
    return confirmation;
  } catch { throw new PaymentProviderUnavailable(); }
  finally { if (timer) clearTimeout(timer); }
}

import { after, before, mock } from 'node:test';

let restoreLogs: (() => void) | undefined;

before(() => {
    if (process.env.TEST_LOGS === '1') return;

    const info = mock.method(console, 'info', () => {});
    const error = mock.method(console, 'error', () => {});

    restoreLogs = () => {
        error.mock.restore();
        info.mock.restore();
    };
});

after(() => restoreLogs?.());

import '../config/env.test.js';
import '../database/migrations.test.js';
import '../modules/products/products.test.js';
import '../modules/auth/auth.test.js';
import '../modules/users/users.test.js';
import '../modules/orders/orders.test.js';
import '../modules/orders/order-worker.test.js';
import '../modules/payments/payments.test.js';
import '../app.test.js';
import '../integrations/payments/payment-provider.test.js';
import '../modules/ecommerce.test.js';
import '../observability/trace-attributes.test.js';
import '../observability/trace-exporter.test.js';
import '../observability/tracing.integration.test.js';

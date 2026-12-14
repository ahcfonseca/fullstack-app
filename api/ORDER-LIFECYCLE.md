# Order lifecycle and background processing

## States and stock

Order state and payment state are separate. Existing orders are `placed`; payment is `pending` or `paid`.

| Transition | Preconditions | Stock effect |
| --- | --- | --- |
| Checkout → placed | All products available; sufficient stock | Deduct quantities in ascending product ID order |
| Placed → paid | Active order; reservation absent or still valid | None; reserved stock becomes consumed stock |
| Placed → cancelled | Owner authenticated; payment pending | Restore all quantities |
| Placed → expired | Pending payment; enabled reservation deadline reached | Restore all quantities |
| Cancelled → cancelled | Same authenticated owner | None; repeated cancellation returns 204 |

Paid orders cannot be cancelled. Cancelled/expired orders cannot be paid. An expired reservation cannot be paid even if the worker has not released its stock yet. The database also rejects final order states combined with `paid` payment status. Historical items, totals, purchase prices, and checkout idempotency records are retained.

The API exposes `POST /orders/:id/cancel`; missing/foreign orders return 404, invalid IDs return 400, missing sessions return 401, and incompatible states return 409. Details and history include `orderStatus` and nullable `reservationExpiresAt`.

Cancellation and expiration lock the order before updating products. Payment uses a conditional update that rechecks the order state/deadline after waiting for concurrent updates. All stock changes, final state changes, and event insertion share one transaction. Any failure rolls the transaction back. Product locks follow ascending IDs, including when restoring inactive products; restoration does not reactivate a product.

## Optional timed reservations

Reservations are **off by default**. Checkout still deducts stock immediately, and unpaid stock remains deducted until payment or cancellation. Existing orders are not assigned deadlines retroactively.

To use timed reservations locally, add to `api/.env` and restart the API:

```dotenv
ORDER_RESERVATIONS_ENABLED=1
```

New orders then reserve stock for 15 minutes. Start the worker in a separate terminal in `api`:

```powershell
npm.cmd run worker:dev
```

The worker polls once per second and processes bounded batches (up to 20 expirations and 20 outbox events per cycle). It uses `FOR UPDATE SKIP LOCKED`, so multiple worker processes can share a database without claiming the same task. Stopping the process leaves durable work in PostgreSQL. Restarting resumes it. Existing reservations still expire if the API flag is later disabled.

One cycle, useful for a scheduler or smoke check:

```powershell
npm.cmd run worker:dev -- --once
```

The command targets the database in `.env`. Use a separate environment explicitly for isolated test data; never point diagnostic or failure-injection scripts at production.

## Transactional outbox and audit consumer

Checkout, payment, cancellation, and expiration enqueue `placed`, `paid`, `cancelled`, or `expired` in `order_outbox` within the business transaction. `(order_id, event_type)` is unique. Failed business transactions do not publish an event, and idempotent replays do not duplicate it.

The background consumer writes `order_audit_events`, keyed by outbox event ID, and marks the event processed in the same PostgreSQL transaction. The audit stores technical order IDs, event type, occurrence time, and recording time; it contains no credentials or email contents. The durable outbox is the immediate transition record; the audit projection is asynchronous.

The implemented consumer has only database effects. Its task savepoint rolls those effects back before recording a retry. Failed tasks use exponential delays of 1, 2, 4, and 8 seconds; the fifth failure marks the event dead. Error storage uses the fixed `TASK_FAILED` code, not exception contents. Process interruption before commit rolls the transaction back; the event remains eligible for another worker. Unique audit IDs deduplicate redelivery.

Inspect failures with read-only SQL:

```sql
SELECT id, order_id, event_type, attempts, available_at, dead_at, last_error_code
FROM order_outbox
WHERE processed_at IS NULL
ORDER BY id;

SELECT order_id, event_type, occurred_at, recorded_at
FROM order_audit_events
ORDER BY occurred_at, event_id;
```

After investigating and fixing the cause, reschedule a specific dead event:

```powershell
npm.cmd run worker:dev -- --retry 42
```

Only dead, unprocessed events are reset. Processed events cannot be replayed by this command. Consumers with future external effects must use an external idempotency key or equivalent deduplication; the current database guarantees do not make arbitrary network effects exactly once.

## Deployment and limits

Apply migrations 016–018 before deploying the API/frontend. Deploy the API before the frontend because the frontend requires the new response fields. Reservations must remain disabled until a worker or reliable recurring scheduler is running against the same database. Vercel Functions do not host this persistent worker; the command rejects `VERCEL=1`. A compiled worker can run on a separate Node host using `npm run build`, then `npm run worker:start`, with environment variables supplied by that host and PostgreSQL TLS verification configured for the database. No worker host or production reservation flag has been provisioned by these changes.

Audit processing also requires a worker, even when timed reservations are disabled; events remain durable while it is stopped. Monitor pending/dead events and worker logs. A reservation restoration failure (for example, integer overflow after an administrative stock adjustment) rolls back expiration and requires data investigation; failed expiration blocks that worker cycle until corrected. It never silently discards the reservation or partially restores stock.

Payments remain simulated. Duplicate events are accepted for the same order; an event reused for another order is rejected. Late confirmation after cancellation/expiration is rejected and its event insert rolls back. Retrying the same event resolves an uncertain simulated confirmation. There is no external payment provider, signed provider webhook, real refund, shipment, or notification delivery. Those features are outside this implementation.

## Verification

API coverage includes ownership/authentication/ID checks, repeated/concurrent cancellation, payment/cancellation races, expired reservations, cancellation/expiration races, stock rollback, inactive products, outbox atomicity, concurrent consumers, retries, dead-event replay, deduplication, and worker restart/interruption recovery. Tests alter deadlines directly rather than waiting 15 minutes.

Browser coverage includes confirmation/keep-order, restored stock, retained history after reload, unavailable cancellation on paid/expired orders, and payment winning while a confirmation is open. The full API/browser suites use isolated test databases.

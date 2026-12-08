# Security and Technical Audit

- Date: 2026-12-03
- Scope: `backend/src`, `backend/database/schema.sql`, `backend/tests`, and the payment/auth paths in `frontend/src`
- Method: code inspection. The application was not executed against a live database or payment gateway during the audit.
- Status: Phase 1 (test isolation, config, transaction wrapper) and Phase 2 (append-only payment attempts, webhook state machine, amount checks, bill guards) implemented. F1 authentication work remains open.

## Severity legend

- P0: exploitable now, or causes silent loss or corruption of money.
- P1: high risk or blocks safe operation at scale.
- P2: value-add and hardening.

---

## P0 findings

### F1. Every student account is takeable with public data

`backend/src/modules/siswa/siswa.service.js:45-52` sets `username = nisn` and `password = hash(nisn)`. NISN appears on invoices and receipts and is known to classmates. `backend/src/modules/auth/auth.routes.js:8` has no rate limit, and `backend/src/modules/auth/auth.service.js:19-26` has no lockout.

Impact: any student can log in as another student, read bills and personal data, and start payments in their name.

Required fix: one-time activation password, forced first-login reset, per-IP and per-account throttling, lockout after repeated failures.

### F2. Webhook has no state machine, no idempotency, and no replay window

`backend/src/modules/transaksi/transaksi.service.js:236-323` performs an unconditional `UPDATE ... SET transaction_status = ?`. `backend/src/modules/transaksi/transaksi.query.js:136-170` has no `WHERE transaction_status = 'PENDING'` guard.

Concrete failures:

- Out-of-order delivery: a late `expire` after `settlement` flips the transaction to `EXPIRE` while the bill stays `LUNAS`. `backend/src/modules/dashboard/dashboard.query.js:11` then under-reports revenue.
- Duplicate concurrent settlement: both requests pass, both overwrite `paid_at`, no dedupe.
- Replay: `backend/src/services/payment/signature.service.js:3-29` signs only static fields, with no timestamp or nonce. A captured notification stays valid forever. Replaying `settlement` after a refund re-marks the bill `LUNAS`.
- Signature scope: Midtrans does not sign `transaction_status` or `fraud_status`, so a captured valid payload can be replayed with a mutated status when `order_id`, `status_code`, and `gross_amount` stay the same. This is locked by a test in `backend/tests/webhook-fixtures.test.js`.

Required fix: transition allowlist (`PENDING -> SETTLEMENT|EXPIRE|CANCEL`, terminal settlement), conditional update, row lock, dedupe table keyed on provider event identity, stale event rejection, amount and status-code validation.

Status: fixed in Phase 2. `payment_event` deduplicates by SHA-256 event identity, the attempt is updated only through an allowlisted transition, and terminal states cannot be downgraded.

### F3. `order_id` is overwritten in place, so late settlements vanish

`backend/database/schema.sql:211` declares `UNIQUE(tagihan_id)`, which allows one transaction row per bill forever. `backend/src/modules/transaksi/transaksi.query.js:100-134` then rewrites `order_id`, `paid_at`, and `midtrans_response` on retry.

If a student pays a QR that is being superseded, the settlement webhook reaches `findByOrderId` (`backend/src/modules/transaksi/transaksi.service.js:245-255`), finds nothing, and returns 404. Midtrans retries briefly and gives up. Money is captured, the bill is unpaid, and the JSON evidence was already wiped.

Required fix: append-only `payment_attempt` rows, drop `UNIQUE(tagihan_id)`, never mutate `order_id`, mark superseded attempts explicitly.

Status: fixed in Phase 2. `transaksi` was migrated to `payment_attempt`, the unique constraint on `tagihan_id` was dropped, and a superseded attempt can still settle through its original `order_id`.

### F4. Admin can silently rewrite or delete settled records

`backend/src/modules/tagihan/tagihan.service.js:100-168` updates `nominal`, `siswa_id`, and period with no check for `LUNAS` or an existing transaction. `backend/src/modules/tagihan/tagihan.service.js:170-206` deletes with no guard. No actor is recorded and no audit table exists.

Required fix: block edits once a transaction exists, corrections only through credit-note or adjustment entries, audit table with actor and before/after values, soft delete.

Status: fixed in Phase 2 for the financial guard. `tagihan` update and delete return 409 when the bill is `LUNAS` or has any `payment_attempt`. `audit_log` records the actor and snapshots. Soft delete and a correction-entry flow remain future work.

### F5. Webhook never checks the amount actually paid

`backend/src/modules/transaksi/transaksi.service.js:264-289` trusts `status.gross_amount` because it is signed, but never compares it to `transaksi.gross_amount` or `tagihan.nominal`, and never validates `status_code` against `transaction_status`.

Required fix: exact decimal comparison against the stored amount, reject and alert on mismatch.

Status: fixed in Phase 2. `amountsEqual` compares `webhook.gross_amount`, `attempt.gross_amount`, and `tagihan.nominal` as integer cents. A mismatch returns 409, writes `PAYMENT_AMOUNT_MISMATCH` to `audit_log`, and leaves the bill unpaid.

### F6. Charge-before-lock race creates orphan payable orders

`backend/src/modules/transaksi/transaksi.service.js:26-82` reads the bill outside a transaction, calls Midtrans, and only then starts a database transaction. Two concurrent `POST /transaksi` calls both create Snap orders. The losing insert violates `uk_transaksi_tagihan` and returns 500, but the second payable order exists at Midtrans with no local row. Its webhooks 404 forever. An admin editing `nominal` mid-flow produces a charge that no longer matches the bill.

Required fix: lock the bill row (`SELECT ... FOR UPDATE`) or insert a unique intent row before calling the gateway.

Status: fixed in Phase 2. The charge flow locks `tagihan`, reuses an active unexpired attempt, marks older pending attempts `SUPERSEDED`, inserts the new attempt before the gateway call, and persists `FAILED` if the gateway throws.

### F7. No ledger and no audit trail

`transaksi` is mutable, `midtrans_response` is wiped on reuse, there is no status history, no refund journal, and `paid_at` uses application server time (`backend/src/modules/transaksi/transaksi.service.js:282-285`) instead of `settlement_time`. Dispute resolution is impossible.

Required fix: append-only `payment_event` and `ledger_entry` tables, raw notification hash and body retention, no destructive updates.

Status: fixed in Phase 2 for the event and audit trail. `payment_event` keeps the raw payload and outcome, `audit_log` keeps financial state changes, and `paid_at` comes from Midtrans `settlement_time` with `transaction_time` as fallback. A separate double-entry `ledger_entry` table remains future work.

### F8. Tests charge the live Midtrans API

`backend/tests/integration.test.js:267-278` posts to `/transaksi`, which calls `snap.createTransaction`, using the real `.env`. Every run creates real transactions and the suite cannot run offline.

Status: fixed in Phase 1. Tests now install a fake Snap client and use sandbox-prefixed keys.

---

## P1 findings

- CORS wildcard plus localStorage JWT. `backend/src/app.js:16` is `cors()` with no origin. `frontend/src/app/core/auth/auth.service.ts:13,112` stores the token in `localStorage`, 7-day expiry, client-side logout only. Any XSS becomes a 7-day takeover.
- No rate limiting on login, register, or webhook.
- No JWT algorithm pinning. Fixed in Phase 1: `algorithms: ["HS256"]`.
- Open registration at `backend/src/modules/auth/auth.routes.js:7` creates student users with no student record, and the 409 response enumerates usernames.
- No Midtrans timeout or retry policy. `backend/src/services/payment/payment.service.js` awaits the library default and collapses failures into a generic 500.
- No real-time payment status. The student portal requires a manual "check status" click after a full-page redirect.
- Unbounded reads and missing indexes: `tagihan`, `payment_attempt`, and `siswa` list endpoints return whole tables. `tagihan(jatuh_tempo)` and `siswa(user_id)` are not indexed, and `siswa.user_id` is not unique. `payment_attempt(created_at)` and `payment_attempt(settlement_time)` are now indexed.
- No treasurer role. `backend/src/middlewares/role.middleware.js` knows only `ADMIN` and `SISWA`.
- Status semantics: `deny` now maps to `DENY` instead of `CANCEL`. `refund`, `partial_refund`, and `chargeback` still collapse to `CANCEL` and do not reverse the bill. A reversal flow remains future work.
- Database access uses `root` in `.env.example:6`.
- `backend/database/schema.sql` is DROP/CREATE. `backend/scripts/migrate.js` and `backend/database/migrations/` now provide an explicit, repeatable migration path.

---

## Architecture debt, ranked

1. `transaksi.service` mixes ownership checks, gateway calls, persistence, and response shaping. A domain state machine now exists in `backend/src/services/payment/attempt-state.js`; further extraction is still possible.
2. Transaction boilerplate was duplicated across five services. Fixed in Phase 1 with `backend/src/utils/with-transaction.js`.
3. Environment access was scattered. Fixed in Phase 1 with `backend/src/config/index.js`.
4. `payment.service` hardcodes Midtrans and leaks Snap semantics. Introduce a provider interface only after the remaining reconciliation work.
5. Tests assert the happy path only. Phase 2 added concurrency, duplicate, out-of-order, superseded-settlement, and amount-mismatch coverage.

---

## Remediation roadmap

### Phase 0, immediate

1. Rotate `MIDTRANS_SERVER_KEY`, `JWT_SECRET`, and the seeded admin password. Confirm `.env` stays untracked.
2. Guard `tagihan` update and delete when the bill is `LUNAS` or has a transaction. Disable public registration.
3. Replace NISN passwords with a random temporary credential, forced reset, throttling, and lockout.
4. Webhook: transition allowlist, conditional update, row lock, amount and status-code checks, dedupe table, 200 response for already-processed events.
5. Migration: append-only `payment_attempt`, `payment_event`, and `audit_log`. Drop `UNIQUE(tagihan_id)`.
6. Fix the create path with a bill row lock before the gateway call.

### Phase 1, test harness and primitives (done)

- `backend/src/config/index.js`: validated configuration, fail-fast on missing values, and a live-key guard for non-production environments.
- `backend/src/utils/with-transaction.js`: single transaction primitive, used by auth, siswa, tagihan, tahun ajaran, and transaksi services.
- `backend/src/services/payment/midtrans.service.js`: lazy Snap client with a test override.
- `backend/tests/helpers`: environment bootstrap, fake Snap client, and signed webhook fixture builder.
- `backend/tests/webhook-fixtures.test.js`: offline signature, duplicate, tamper, and config-guard coverage.

### Phase 2, financial integrity (done)

- `backend/database/migrations/001_payment_integrity.sql` and `backend/database/schema.sql`: append-only `payment_attempt`, deduplicated `payment_event`, and `audit_log`. Monetary columns are `DECIMAL(15,2)`.
- `backend/src/modules/transaksi/transaksi.service.js`: row-locked charge creation, active attempt reuse, supersede-on-retry, insert-before-gateway, idempotent webhook, status-code validation, exact amount check, and transition allowlist.
- `backend/src/modules/tagihan/tagihan.service.js`: 409 guard for `LUNAS` or any existing attempt, with actor-aware audit entries.
- `backend/src/services/payment/attempt-state.js`, `event-key.js`, `backend/src/utils/money.js`, and `backend/src/utils/datetime.js`: state, dedupe, money, and time primitives.
- Tests: concurrent charge, duplicate event, out-of-order expire, superseded settlement, amount mismatch, and bill mutation guards.

The database-level append-only trigger on `audit_log` is created only when the MySQL server allows it. With binary logging enabled, that requires `SUPER` or `log_bin_trust_function_creators = 1`. When the trigger cannot be created, the table remains append-only because the application exposes only `auditService.record`.

### Phase 3, application hardening

Config validation at the edge, error taxonomy, gateway timeout and retry, CORS allowlist, CSP, httpOnly refresh-token strategy with revocation, `BENDAHARA` role, pagination and indexes, polling then SSE for payment status, refund and reversal flow, soft delete, and a double-entry ledger.

### Phase 4, treasurer value-add

Daily reconciliation report against Midtrans settlement, exception queue for orphans and mismatches, scheduled reminders at H-7, H-3, and H+1, partial payments and waivers, receipt numbering with verification hash, structured logging, mismatch metrics, audit viewer, soft delete and retention.

---

## Phase 2 verification

Run from `backend/`:

```
npm run db:migrate
npm test
```

Expected: the migration applies the financial schema changes, and the suite passes without any request to `api.midtrans.com` or `app.midtrans.com`. The integration suite needs a reachable MySQL instance and the migrated schema.

Last run: 50 tests, 50 pass, 0 fail.

---

## Tracking checklist

- [ ] F1 default NISN password
- [x] F2 webhook state machine and idempotency
- [x] F3 append-only payment attempts
- [x] F8 offline payment tests
- [x] F4 admin edit and delete guards
- [x] F5 amount verification
- [x] F6 create-path row lock
- [x] F7 event log and audit trail
- [x] Centralized config
- [x] Transaction wrapper
- [ ] CORS allowlist and token storage
- [ ] Rate limiting
- [x] JWT algorithm pinning
- [ ] Midtrans timeout and retry
- [ ] Real-time payment status
- [ ] Pagination and remaining indexes
- [ ] Treasurer role
- [ ] Refund, reversal, and double-entry ledger
- [x] Migrations

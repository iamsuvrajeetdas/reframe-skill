# B Pay • Wallet safety review

**Decision on 19 December 2026 — allow the local test-credit demo only.** The user wants to pay with full hands and a phone in a bag. The connector prepares QR payments and shopping reviews for a wearer. It has no bank connection, real UPI support or certified device authentication. The tests support the specific results below. They cannot establish resistance to every attack, production readiness or bank approval.

## What we ran

| Simulation | Observed result | What it establishes |
|---|---|---|
| Automated suite | 69 passed, 0 failed, 0 skipped | Includes 6 extra shopping policy tests and 12 connector and operational tests beyond the previous 51 |
| Ledger benchmark | 1,640 requests, 88 demo wallets, 1,624 snapshots, 0 ledger violations | Balance and receipt checks held under the tested workload. Sixteen replies were intentionally dropped |
| Independent two-worker run | 864 requests, 24 wallets, 48 in flight at peak | 120 stale approvals declined, all 144 attempts over the daily ceiling blocked |
| Restart | 48 replayed confirmations, 48 original receipts across 24 wallets | Every wallet still had exactly two debits and ₹200 left |
| Shopping retries | 40 fictional orders, 320 confirmation requests, 40 debits | Each order debited once. The run used simulated Gemini responses and synthetic images |
| Lost response | ₹500 opening balance, ₹160 paid, ₹340 remaining | On reopening the connector with the existing files, exactly one status request recovered the receipt. No second payment was sent |
| Button handling | Speech overlap, late events, held presses, disconnect, double click and expiry | A double click produced details. A new single after details approved the order |
| Emergency pause | Both QR and shop approvals revoked, funding stopped, receipt lookup remained available | Pause state held across a second database connection. Resuming required new approval |

In the main local run the ledger p95 was 5.34 ms, with a p99 of 11 ms. The process sampled up to 140.55 MiB resident memory across the full benchmark. The raw-button classifier adds 350 ms to distinguish a single release from a double click. None of these numbers measures phone latency, camera-to-receipt time, battery, network settlement or live AI performance.

## Critical before any real debit

1. **Owner and device authority.** In server.mjs lines 28–37 the wallet ID selects a test account. In wallet-bridge.mjs lines 6–11, deviceReady is an injected demo callback. The tests assume a trusted host and cannot establish who clicked. **Impact** — there is no independently proven right to spend a real customer’s funds. Keep the sandbox local. Require authenticated session ownership, pairing with revocation, and partner-verified consent scoped to the reviewed transaction. Recheck immediately before submitting. Verify lost-device revocation with a real paired phone.

2. **Money and finality.** In server.mjs lines 72–105, a local transaction changes test balances and stores a receipt. **Impact** — this receipt cannot establish that a bank credited a merchant. Use a partner sandbox for authorization and payment status, verify provider events through its supported library, reconcile the original reference after uncertainty and test refunds, reversals and disputes. Until then announce demo credits only.

## High priority

3. **Seller trust.** public/delivery.js lines 17–40 checks identity, stock, timing and total against demo records. A production purchase requires current partner-sourced seller identity, serviceability, stock, complete fees and quote validity. The earlier three public web listings produced zero verified offers. Reject unknown sellers even if the platform name is familiar.

4. **Recovery and privacy.** companion-store.mjs lines 1–13 stores minimal pending metadata in local SQLite. public/journal.js lines 1–40 implements a separate encrypted browser journal. Neither establishes device-bound security for a production phone. Use protected native storage and a trusted backend ledger. Verify permissions and recovery on physical devices. Test an offline restart with the phone process terminated, and measure time to first audio. Keep speech, photos, wallet IDs and payment secrets out of operational logs.

5. **What changed after review.** Earlier builds accepted a simulated phone decision above ₹200. The packaged server now refuses all new debits above ₹200 at server.mjs line 89, even with that flag. server.test.mjs lines 66–80 confirms refusal at ₹200.01 and acceptance at ₹200 subject to balance and daily limits. This trades larger purchases for a safe stop until the partner supplies independent approval. Existing older server processes remain separate.

## Where a partner fits

| Published capability | B Pay today | Next integration test |
|---|---|---|
| [Razorpay Agentic Payments](https://razorpay.com/agentic-payments/) describes voice checkout and UPI Reserve Pay with pre-authorized limits | Speech and gesture contract, fixed fictional limits | Ask for sandbox access. Verify supported merchants, authorization, consent expiry, cancellation and status. Confirm whether arbitrary QR transfers are in scope separately |
| [PayU Agentic Commerce](https://docs.payu.in/docs/agentic-commerce) describes user-controlled checkout including passkeys or payment links | Review and refusal logic only | Test one partner checkout with a verified merchant and return a confirmed receipt. Measure whether approval requires handling the phone |
| [OWASP transaction authorization guidance](https://cheatsheetseries.owasp.org/cheatsheets/Transaction_Authorization_Cheat_Sheet.html) calls for server enforcement and acknowledgement of significant payment data | Server checks amount, merchant, expiry and quote. Device and account authentication remain simulated | Demonstrate that only a verified wearer can approve the exact amount and recipient on a fresh authorized device |

These are published features and integration proposals. Neither provider was stress-tested or contacted. No assertion of compliance or competitive performance follows from this comparison.

## Release and incident plan

- Proposed owners are the payments lead for stopping debits, device lead for pairing and voice, support lead for unresolved receipts, and product lead for user outcomes. No named owners have accepted these duties.
- Any wrong payee, duplicate debit, false success, unauthorized payment or private data sent to the model stops new approvals immediately. Preserve status lookup. Investigate the original reference before refund or retry. The local control is described in README.md.
- Count outcomes by version, reason and time bucket. Monitor unresolved payments, duplicate receipts, quote changes, phone handoffs and first-audio latency. Use opaque incident references. Review failures daily during the pilot, turn each confirmed failure into a regression test and require risk sign-off before resuming.
- Require zero critical failures, a partner sandbox and a physical phone trial before expanding. Proposed usability test — at least four of five participants complete the hands-full task correctly without help and median paired completion time improves. This is a pilot gate, not population-level proof.

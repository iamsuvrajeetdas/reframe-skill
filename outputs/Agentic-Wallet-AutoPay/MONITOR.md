# Local wallet health

Call `walletHealth(db, wallet, now)` on the server with the authenticated wallet and a trusted millisecond clock. One SQLite read snapshot covers the ledger, the global pause and this wallet’s test bank tickets. The result includes only aggregate counts, flags, fixed reason codes and guidance. The monitor never submits, resolves or repairs a transaction. Keep write guards in place independently.

| Level | Evidence | Operator response |
| --- | --- | --- |
| stop | `posting_mismatch`, `paused` or `unavailable` | Halt new activity. Check the original receipt, reconcile bookings and restore visibility before resuming. |
| review | `pending_load` or `aging_load` | Inspect the original load using its status flow. Never create a second load as a retry. |
| ok | The test ledger reconciles, no open loads and no pause | No action needed. This check cannot confirm external settlement. |

**Counting rules.** `completedDebits` counts all committed merchant events in this wallet, once per transfer, only after the event history, posting pairs and balances reconcile. Funding and unconfirmed reviews contribute zero. An unreliable count is null. `pendingLoads` includes pending and applying funding tickets. `agingLoads` is the subset at or beyond ticket expiry, even when a credit already posted and its reply was lost. Expiry alone cannot establish payment failure.

Run `node --test monitoring.test.mjs`. Every case blocks release on failure. The checks use fictional wallets, read-only SQLite and a simulated unavailable test bank. The monitor requires a connection outside any existing transaction and reads full wallet history. Run on demand. There is no background polling or external alert service.

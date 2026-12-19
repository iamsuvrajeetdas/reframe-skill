# Agentic Wallet · Local release report
19 December 2026 · Local commit 1637efb · Demo credits only

**Release decision** — Ready for a supervised web demo with fictional credits. The live bank, external merchant settlement, glasses SDK, physical microphone and live price feed remain unverified or disconnected.

## Run the demo

1. Open [Agentic Wallet](http://localhost:4287/?build=1637efb) and unlock the wallet on this Mac. Use **Upload QR** with either supplied PNG or scan it from a second screen.
2. **Fixed amount** shows Station Café and ₹85. **Open amount** asks for a fare for Ramesh Auto. Try “one hundred and sixty rupees.” Say “repeat” immediately after readback or tap Repeat. A single approval and passkey spend demo credits.
3. Ask “How much can I spend?” On a new ₹500 wallet, paying ₹85 and ₹160 leaves ₹255 in the wallet and ₹55 of the ₹300 daily allowance. The remaining daily allowance limits the next payment. Adding credits cannot bypass it.
4. To demonstrate shopping, try it first on a fresh wallet. In **Shop within my wallet**, use the bundled carton photo or say “Find Amul Taaza one litre, fastest and cheapest within a day.” Choose a priority. The two demonstration offers are ₹77 in 45 minutes and ₹80 in 8 minutes. No real checkout occurs.

## Clean build and failure tests

| Test | Result | What it establishes |
|---|---:|---|
| 100 new fares | 692/692 | 66 eligible and 34 over the per-payment ceiling. Each case used a separate wallet. |
| Regression suite | 219/219 | Included in the local score as a single gate. No skips. |
| Browser | 41/41 | 0 external page requests, 0 page errors. Synthetic QR camera, virtual passkey, simulated speech events. |
| Concurrent ledger | 1,640 requests | 88 wallets, 1,624 checked snapshots, zero ledger violations. Local p95 of 8.70 ms for the ledger workload. |
| Restart and replay | 864 requests | All 24 wallets recovered. 48 verified receipts and 48 post-restart replays with no extra debit. |
| QR file verification | 3/3 | Both downloadable QR files and a freshly issued ₹73.25 one-use invoice decoded correctly. |

The first archive missed its carton fixture. The clean rerun installed the locked packages and passed with the fixture included. The critical browser regressions covered inverted codes, mixed codes, failed readback, repeated speech, lost acknowledgments, unaffordable offers and one-use bill replay.

## Per-step trace

One desktop Chrome run on a disposable localhost database took 12.14 seconds. All steps passed with ₹0 billed API cost. Times include browser automation and waits. Memory is browser JavaScript heap in MiB immediately before and after each check. Garbage collection can reduce it. These snapshots exclude native camera buffers and do not measure device RAM, battery, human reaction time or bank latency.

| Check | ms | Heap before | Heap after | Requests to local backend |
|---|---:|---:|---:|---|
| new wallet | 97.49 | 0.59 | 2.65 | /auth/state |
| enrol | 272.13 | 2.65 | 3.12 | /auth/new, /auth/enroll, /api/state |
| UPI camera preview | 351.37 | 2.83 | 4.24 | — |
| camera released after recognition | 9.08 | 4.24 | 4.88 | — |
| UPI cannot enter shopping | 103.19 | 4.88 | 4.25 | — |
| two visible QR codes stop | 83.85 | 4.25 | 5.33 | — |
| static UPI upload and fare | 98.21 | 5.33 | 4.63 | — |
| ambiguous UPI stops | 66.00 | 4.63 | 5.49 | — |
| Paytm link stays closed | 66.30 | 5.49 | 4.78 | — |
| no UPI submit or lookup | 0.49 | 4.78 | 4.80 | — |
| QR capture | 52.75 | 4.80 | 5.71 | — |
| QR approval | 174.63 | 5.71 | 6.09 | /api/prepare, /auth/approve, /api/confirm |
| lock | 126.08 | 6.09 | 6.51 | /auth/lock, /auth/state |
| passkey login | 114.60 | 6.51 | 6.82 | /auth/login, /auth/unlock, /api/state |
| ceiling | 107.69 | 6.82 | 7.07 | /api/prepare |
| speech-only shopping and clarification | 301.31 | 7.07 | 7.82 | /api/health, /api/propose, /api/health |
| agent asks only for missing time | 149.11 | 7.82 | 8.17 | /api/propose |
| cheaper substitute only with permission | 148.97 | 8.17 | 8.65 | /api/propose |
| offline fare saved and rechecked without sending | 233.02 | 8.65 | 9.23 | /api/state, /api/prepare |
| screen QR variants and mixed codes | 213.39 | 9.23 | 9.42 | — |
| URL never activates payment or navigation | 65.23 | 9.53 | 11.13 | — |
| reference photo and fastest day delivery | 199.80 | 11.13 | 8.87 | /api/propose |
| scan, speak, hear the payee and correct the fare | 349.81 | 8.87 | 10.59 | /api/health, /api/prepare, /api/prepare, /api/health |
| voice repeat does not authorize | 63.31 | 10.70 | 11.98 | /api/prepare |
| spoken amount conflict stops fixed review | 66.02 | 11.98 | 9.24 | /api/prepare |
| voice choice discloses both totals and arrival times | 82.89 | 9.24 | 9.43 | /api/propose |
| price and speed require a preference | 150.05 | 9.53 | 9.84 | /api/propose |
| failed readback blocks approval until explicit screen review | 297.62 | 9.84 | 11.37 | /api/health, /api/prepare, /api/health |
| shopping details | 257.55 | 11.37 | 11.59 | /api/propose |
| shop approval | 826.88 | 11.59 | 5.27 | /auth/approve, /api/confirm |
| top up | 229.64 | 5.27 | 5.65 | /auth/approve, /api/fund |
| operator pause | 117.00 | 5.65 | 5.85 | /api/prepare |
| lost result | 336.13 | 5.85 | 6.24 | /api/health, /api/prepare, /auth/approve, /api/confirm |
| reconcile original ID without resending | 53.57 | 6.24 | 6.35 | /api/status |
| single debit counts | 49.27 | 6.35 | 6.43 | /api/health |
| wallet budget before shopping | 243.08 | 6.43 | 6.84 | — |
| offline recall and secret handling | 899.56 | 6.84 | 8.46 | /api/state |
| simulated local speech gates fare approval | 335.19 | 8.46 | 9.11 | /api/health, /api/prepare, /api/prepare |
| one-use POS QR verifies a new amount and cannot be paid twice | 248.03 | 6.39 | 7.03 | /api/prepare, /auth/approve, /api/confirm, /api/prepare |
| open pending dialog reconciles lost reply without another click | 3017.39 | 7.03 | 7.58 | /api/prepare, /auth/approve, /api/confirm, /api/status |
| local only | 0.02 | 7.58 | 7.58 | — |

## Reproduce

Unzip the source on a Mac with Google Chrome and Node 22.22 or newer. Run **node run.mjs fares.json** in the Agentic-Wallet folder. To repeat the exact 100-fare sample, pass the fresh-inputs.json from the evidence archive instead. The command installs missing dependencies, evaluates the ledger and launches an isolated browser session. To demonstrate the local app on another machine use **npm start** after installation.

**Privacy and scope** — The source archive excludes personal credentials, financial records and installed dependencies. Its example image is the public Amul test carton. The evidence archive contains only fresh synthetic input, test traces and local benchmark summaries. Merchant names, delivery times, prices and available stock are demonstration data. A website passkey authorizes the local wallet only. A device-side debit entry cannot prove real merchant settlement.

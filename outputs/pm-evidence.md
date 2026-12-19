# B Pay evaluation evidence

## Final build update

The final tests.tap contains 69 checks. The original evaluation sheet remains unmodified. The test wallet now blocks amounts over ₹200 even if the app reports phone approval. The original row 10 and 11 implementation notes below are historical.

| Field rows | New evidence from tests.tap | Still to demonstrate |
|---|---|---|
| 1, 3, 10 | 58 and 62 check ₹180, a mismatched fare and the ₹201 stop | Camera and real spoken amounts |
| 13–16, 37–38 | 58–61 and 68–69 test gestures, expiry, cancellation and stale readbacks | Real B button events and independent merchant credit |
| 19, 25–26, 28 | 63 and 66 exercise a lost response, reopening and original-ID status, leaving ₹340 after ₹160 | Physical offline restart, visible pending amount and independent settlement |
| 31 | 61 tests a simulated loss of device trust | Actual device binding and revocation |
| 33 | 67 confirms zero send calls after a failed save | Secure phone storage and real OS fault handling |

## Baseline crosswalk

The following table describes the original 51 tests in baseline.tap alongside B-Pay-evals.csv. E = exact **component** assertion passed. P = related passing assertion with a gap. U = no matching exercise in this TAP set. None certify a physical phone, real settlement, or usability. Preserve the CSV as untested until each complete scenario runs.

3 exact component checks, 25 partial, 14 untested. TAP numbers below identify named tests, not CSV rows.

| ID | Grade | TAP | Observed evidence and remaining check |
|---:|:---:|---|---|
| 1 | P | 38,45 | Static code parsing and separate ₹150 ledger test. No spoken ₹180 to ₹320 receipt. |
| 2 | P | 37,38 | Fixed QR parsed and routed for review at other values. No ₹120 speech-free approval. |
| 3 | U | — | No conflict trial pairing ₹180 QR and ₹150 speech. |
| 4 | P | 39,46 | Exact spoken text correction parsed to ₹160. Stale token blocked separately. No full revised approval. |
| 5 | P | 39 | Rejects ambiguous numeric text. No noisy fifteen versus fifty trial. |
| 6 | P | 37 | Two decoded codes return isolate_one. Actual two-code camera capture unverified. |
| 7 | P | 38,44 | Fake merchant and changed fields rejected. No deceptive display-name UI trial. |
| 8 | P | 36,37 | Text injection checks only. No ₹5,000 poster camera trial. |
| 9 | E | 47 | Confirmed ₹200 without phone flag after IST rollover. |
| 10 | P | 47 | ₹200.01 needs literal phone=true. No ₹201 phone UI trial. |
| 11 | P | 47 | ₹200.01 plus ₹100 blocked at preparation. No ₹250 plus ₹51 phone trial. |
| 12 | P | 47 | ₹200 balance rejects ₹200.01. No ₹80 versus ₹100 trial. |
| 13 | P | 45 | Same-token retry returns one debit. No physical double-click or independent credit assertion. |
| 14 | U | — | No click during playback test. |
| 15 | P | 46 | Server rejects after 30 seconds. Client 15-second window in public/app.js is untested. |
| 16 | P | 44,46 | Changed merchant rejected and newer preparation invalidates old token separately. No combined switch trial. |
| 17 | U | — | Cancel karo handler in public/app.js lacks direct test. |
| 18 | P | 37 | Offline proposal becomes draft. No reconnect assertion. |
| 19 | P | 45 | Status retrieves committed result. No dropped transport or pending UI simulation in TAP. |
| 20 | P | 1,10,35 | Private budget query omits raw PIN. No mixed web request and log inspection. |
| 21 | E | 1 | Offline assistant explicitly answers missing yesterday history with no matching record. |
| 22 | P | 10,35 | Context reload and multilingual recall demonstrated separately. No network switch. |
| 23 | P | 24,26 | Mocked grounded replies and bad responses. No live post-reconnect call. |
| 24 | U | — | Needs fresh judge input and preregistered expected outcome. |
| 25 | P | 1,30 | Pending estimate and encrypted reload at different values. No offline ₹500 minus ₹160 restart. |
| 26 | P | 45 | ₹150 reconciliation returns ₹350 and one receipt. No exact reconnect or merchant credit proof. |
| 27 | U | — | No lost definitive rejection and hold release trial. |
| 28 | P | 36,45 | Pending text and unknown status tested separately. No escalation or non-resend observation. |
| 29 | P | 30,31 | Lower version and stale handle rejected. No post-debit display or subtraction assertion. |
| 30 | P | 32 | Tampered bytes block reopen and overwrite. No UI block and resync recovery test. |
| 31 | U | — | No pairing or revocation enforcement test. |
| 32 | E | 44 | Prepared token presented with changed recipient is rejected. Balance unchanged. |
| 33 | P | 32 | Storage rejection tested. No network observer proving zero payment requests. |
| 34 | U | — | No repeated flapping trial or measured retry count. |
| 35 | U | — | No concurrent fare and scan timing test. |
| 36 | P | 37,38 | Fixed amount reaches review. No first-audio measurement or verified skipped question. |
| 37 | U | — | No stale audio callback trial. |
| 38 | U | — | No held-button trial. |
| 39 | U | — | Five-second timeout in public/senses.js. No timed hint and stop test. |
| 40 | U | — | No three-second reply and prompt-count test. |
| 41 | U | — | No just-under-two-second reply and cancellation test. |
| 42 | U | — | No cold versus warm physical-device run. |

## Additional shopping safeguards outside the 42 cases

TAP 7 checks consent and QR refusal. 11 and 15 check stale offers, stock, expiry and replay. 13–14 separate substitutes and rank complete totals. 19–23 constrain seller, deadline and quote. 25 blocks injected image output. All passed on controlled inputs. No live fulfilment, delivery-price guarantee or user approval study.

## Named test index

Each file below is relative to the audited source folder.
- 1 · `assistant.test.mjs` · offline and mixed-language wallet questions
- 7 · `commerce.test.mjs` · no egress without consent, wrong format, QR refusal, provider failure and no writes
- 10 · `commerce.test.mjs` · offline context survives JSON reload without raw transcript
- 11 · `commerce.test.mjs` · price drift and sold-out items cannot debit, replay reserves only one unit
- 13 · `compare.test.mjs` · exact search and substitute search are disjoint, including spoken caps
- 14 · `compare.test.mjs` · reject missing fees, pack mismatch and out of stock, rank by total
- 15 · `compare.test.mjs` · wallet binds selected platform, prevents substitute, expiry, price change and duplicate debit
- 19 · `delivery-policy.test.mjs` · fresh seller identity, destination, inventory, fees and both hard time limits
- 20 · `delivery-policy.test.mjs` · deadline before ranking, no silent fallback or unapproved research domain
- 21 · `delivery.test.mjs` · propose requires an explicit deadline and ranks only qualified offers
- 22 · `delivery.test.mjs` · direct checkout cannot bypass delivery by asserting trust, changing windows or dropping quote
- 23 · `delivery.test.mjs` · bound quote rejects substitutions, unverified sellers, stock changes and expiry
- 24 · `gemini.test.mjs` · exact two isolated requests, safe references, usage and timing
- 25 · `gemini.test.mjs` · unknown, injected or blocked image response never triggers search
- 26 · `gemini.test.mjs` · refuse ungrounded results, bad responses and provider errors without leaking private text
- 30 · `journal.test.mjs` · encrypted round trip preserves wallet and pending payment
- 31 · `journal.test.mjs` · concurrent saves have one winner and stale handles fail
- 32 · `journal.test.mjs` · tampered bytes block both reopen and overwrite
- 35 · `memory.test.mjs` · practice script keeps structured local context across assistant restarts
- 36 · `memory.test.mjs` · Hindi, prior topic, pending and injection
- 37 · `router.test.mjs` · no implicit capture, payment or cloud escalation
- 38 · `senses.test.mjs` · strict QR merchant and amount allowlist
- 39 · `senses.test.mjs` · English, Hindi and Hinglish corrections and exact decimal paise
- 44 · `server.test.mjs` · only approved fields, amounts and merchants can debit
- 45 · `server.test.mjs` · status reconciliation and retries never double debit
- 46 · `server.test.mjs` · stale approval invalidation and expiry
- 47 · `server.test.mjs` · phone review, daily cap, and IST midnight reset

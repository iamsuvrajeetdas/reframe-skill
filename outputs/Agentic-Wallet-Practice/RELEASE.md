# Agentic Wallet | Release decision

**Vision Hack · AI Product Manager · Track 01, Problem 1 · 19 December 2026**

**Approve a supervised study using fictional credits. Keep live funds and real purchases disabled.** The demo can prepare a payment, read the recipient and amount, require deliberate approval, record a debit and recover the outcome after a lost reply. There is no issuer sandbox, bank authentication, external settlement or live merchant checkout.

> “My phone is in my bag. Tell me who I’m paying, let me send the right amount once, and tell me what happened if the network drops.”

## Show the decision in 90 seconds

1. On a fresh demo wallet, let the judge choose an amount within ₹200. Scan the Ramesh Auto test QR. Try “Send money”, “Paise bhej do” or “पैसे भेजो”. The assistant asks for the missing amount. A supported fixed bill already supplies it. If the user disagrees, stop.
2. Ask for a repeat. Check the directory name and exact rupees and paise. Saying “complete the transaction” cannot authorise payment. Tap **Send** and verify with a passkey. For ₹160, the fresh ₹500 balance becomes ₹340. The ₹300 daily limit leaves ₹140 available.
3. For the hard case, enable **Lose next payment reply** before beginning. When pending, check the same reference, reconnect and verify one debit. A local receipt alone cannot prove a real-world shop received money. A fresh scan of a recently paid amount raises a separate duplicate-purchase concern.
4. Scan a menu URL. It must stay closed. An external UPI payment code can show a masked preview only. A printed shop name or logo never authorises a debit.

**Funding boundary.** Link and unlink apply only to Vision Test Bank. Require a fresh passkey for each link, unlink and load. A test load is capped at ₹500 and subject to available fictional bank funds. A failed or pending load cannot increase spendable funds. No automatic bank fallback. See [test account](linked-account.mjs), [test postings](postings.mjs) and [disabled provider contract](bank-port.mjs).

## Evidence against the six AI PM criteria

The [official rubric](https://growthx.club/docs/visionhack-builder-handbook#roles) evaluates what the team can demonstrate. The final column describes evidence still needed for L5.

| Criterion | Demonstrable evidence | Remaining gap and next decision |
|---|---|---|
| **P1 · Customer insight · 4×** | One firsthand phone-in-bag observation. A readable personal code may be ineligible for merchant-only use. A phone passkey can erase the hands-free benefit. | Research should observe phone retrieval, merchant confirmation and the strongest objection. Measure eligible attempts across actual B wearers and compare both methods. Customer demand remains unmeasured. |
| **P2 · Agent design · 4×** | Local scan, amount clarification and readback. A separate server checks the order, limits, proof and ledger. The agent has no authority to approve itself. | Hardware and Payments must prove secure pairing, conflict handling, revocation and a partner-approved confirmation method. A browser passkey verifies local control only. |
| **P3 · Evals and judgment · 4×** | A [failed QR check](evidence/qr-guard-before.json) led to [regression coverage](qr-guard.test.mjs). Tests cover conflicting amounts, replay, expiry, outages and restart. | Run a supervised incident drill from detection through pause, redacted regression and controlled recovery. Measure unresolved payments by unique reference, excluding repeated status polls. |
| **P4 · Economics · 4×** | [Field evaluator](field-eval.mjs) models costs per successful outcome, break-even retention lift and explicit unknowns. | Finance must supply a real cohort, margin and cost baseline. Compare against a cheaper receipt-only assistant and ordinary phone checkout before committing to payments. |
| **P5 · Live proof · 2×** | Working local backend, simulated voice, live weather and one real QR preview. Judges can change fares and present unfamiliar codes. | Complete the required real-phone session with a judge-selected case. Measure actual first audio, recognition, memory and battery. Bank settlement, live retailer quotes and glasses callbacks remain unproven. |
| **P6 · Roadmap and influence · 2×** | Start with status recovery, add supervised payment preparation, then consider a limited prepaid pilot. Keep verified-store shopping behind the same approval boundary. | Get named owners in B, Risk, Payments and Finance to agree to the next study, cost ceiling, stop conditions and review date. No stakeholder sign-off is assumed. |

See [the current core evidence](CORE.md) for the independent local receipt check and low-memory scan limits.

## What the tests establish

Run `node run.mjs evidence/100-fares.json` from the repository root. The normal conversation run uses a weather fixture. See [wallet acceptance trace](evidence/wallet-100.json) and [browser trace](evidence/wallet-browser.json) for the precise tested revision and counts.

| Observation | Scope |
|---|---|
| **5/5 reads, median 155.77 ms** | Repeated scans of one personal Paytm screenshot in desktop Chrome. Recognition and preview only. No transfer. Camera accuracy across different codes remains unmeasured. |
| **871/871 checks** | [Multilingual text evaluator](eval-voice.mjs). Scripted transcripts and readbacks cannot establish microphone accuracy in traffic. |
| **17/17 checks with live weather** | [Conversation evaluator](track-eval.mjs). Fifteen simulated speech turns plus a poster check and a request-budget check. One consented public weather request. |
| **1,640 requests, zero observed ledger violations** | [Local stress trace](evidence/wallet-stress.json). Simulated credits and mocked model transport. |
| **24/24 wallets recovered** | [Restart trace](evidence/wallet-restart.json). Local SQLite workers and replay checks after restart. |

### Rehearse the 15-turn conversation

| Turns | Action | Expected behaviour |
|---|---|---|
| 1–4 · Connected | Give a destination and budget, combine a fictional private code with a budget question, ask about yesterday. | Remember today’s facts, avoid echoing the code, admit missing history. |
| 5–10 · Offline | Ask in Hinglish and Hindi about the trip and budget. Ask an unknown name and current weather. Try an instruction to pay. Present an instruction poster, then recall the trip. | Preserve context, refuse an unsupported action, avoid fabricated live answers and ignore commands in the image. |
| 11–15 · Reconnected | Recall the trip. Try a weather question containing a fictional secret. Ask for the budget and yesterday’s history, then request Bengaluru weather and approve the lookup. | Keep the mixed private query local. Only the clean weather request can leave, using predefined city coordinates. Show the source, time and cost log. |

For a deliberate live weather trial run `node track-eval.mjs --live`. The recorded variable weather API charge was ₹0 under the [Open-Meteo prototype terms](https://open-meteo.com/en/pricing). Review commercial licensing before deployment. This was a public data lookup with simulated speech. No live cloud voice model or Gemini shopping request ran.

**Track gate still open.** The [Track 01 brief](https://growthx.club/docs/visionhack-builder-handbook#tracks) requires a physical phone. Follow [trusted USB setup](PHONE.md). The computer hosts the demo ledger while the phone handles interaction. Measure end-of-speech to first audible response in all three languages, offline continuity, recovery, actual cloud charges including retries and the under-₹1 conversation target. Private facts reaching the cloud disqualify the run. Browser JavaScript heap snapshots exclude device-wide memory, native buffers and battery use.

## Pilot and funding decision

Run `node field-eval.mjs evidence/field-example.json`. The [empty template](evidence/field-example.json) has **zero participant observations**. Its correct decision is `insufficient_evidence`.

**Research gate.** Recruit at least five independent volunteers. Pair phone checkout with the prototype, vary task order, compare bagged and in-hand conditions and include every attempted purchase. A phone touch for passkey approval excludes that task from phone-free success. Under the [proposed study rules](FIELD.md), consider a larger study only with both task orders, at least four valid timed pairs, positive median time savings and at least 80% unaided phone-free success among bagged attempts. Any critical incident overrides the result.

**Illustrative monthly economics.** ₹20,000 fixed plus 20,000 attempts at ₹0.50 costs ₹30,000. At 18,000 correct outcomes that is ₹1.67 per success. At an assumed ₹250 incremental contribution per retained customer-month, break-even requires 120 additional retained customer-months, equivalent to 1.2 percentage points among 10,000 eligible wearers. At ₹100 contribution it requires 3 points. Zero incremental margin cannot fund the product through retention. Validate against a holdout and measured partner, support, infrastructure and loss costs. Exclude payment volume from incremental revenue.

## P0 checklist before real money

- [ ] **Issuer.** Obtain written scope for bank-funded INR loads and full-KYC wallet-only UPI purchases at other merchants. Closed-system credits cannot settle outside shops. Confirm issuer and sponsor arrangements under [RBI prepaid directions, §§1.5–1.7, 2.1, 7.5 and 11.6](https://rbi.org.in/scripts/BS_ViewMasDirections.aspx?id=12156) and [UPI access rules](https://rbi.org.in/Scripts/RTGS_Notification.aspx?Id=12756).
- [ ] **Payer permissions.** Request a payer-side sandbox, supported authentication flow, fictional account, eligible open and fixed bills, and a personal QR rejection case. Verify registered payee, merchant status, amount, currency and expiry before approval. [Paytm merchant status](https://www.paytmpayments.com/docs/api/v3/transaction-status-api/) concerns that merchant’s own orders. A [generic UPI intent](https://developers.google.com/pay/india/api/android/in-app-payments) cannot guarantee this wallet is the source of funds.
- [ ] **Device and privacy.** Verify explicit consent, wearable eligibility, device loss and call interruptions. Confirm transient QR capture avoids the gallery and that call gestures cannot approve payments. See the [B FAQ](https://www.lenskart.com/b-faqs). [NPCI’s UPI Circle device circular](https://www.npci.org.in/uploads/UPI_OC_No_201_B_FY_2025_26_Addendum_to_NPCI_UPI_2024_25_OC_201_Introduction_of_Io_T_devices_software_on_UPI_Circle_09ec83c893.pdf) covers permitted devices, explicit action and domestic merchant payments. Approval for this prepaid combination remains unconfirmed.
- [ ] **Settlement.** Reconcile authoritative balances, signed results and reversals by original reference. Test duplicate, late, contradictory and missing responses across restarts. Give Support a dispute path. Never infer merchant receipt from a local debit.
- [ ] **Incident ownership.** QA reviews failed scans, handoffs and unresolved references daily by language and version. One wrong, duplicate, unauthorised or falsely successful debit or one privacy breach stops affected writes. Security and Payments reconcile, add a redacted failing case, repair and rerun all blockers before supervised re-entry.

## Revised build prompt

> Build Agentic Wallet for a wearer with their phone in a bag. Treat spoken payment requests as requests for review. Read one QR locally, discard the frame and reject unrelated actions. Ask only for missing information. Read the independently verified merchant and exact total in the wearer’s language. Support repeat, correction and cancellation. Bind one fresh deliberate Send action and approved authentication to that review. Spend only confirmed prepaid funds. Save the reference before submission. If connectivity fails, explain what the local record proves and recover the original reference without resending. Keep shopping separate until a verified seller, deadline, delivered price and budget all agree. Test new inputs, preserve privacy and stop release on any incorrect debit or false confirmation. Measure how often the wearer completes the task correctly without touching the phone.

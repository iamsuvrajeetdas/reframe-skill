# B Pay | Product requirements document

**Vision Hack · AI Product Manager · Track 01, Problem 1 · Four-hour prototype**

| Document control | Value |
|---|---|
| Status | Draft for build and evaluation. No live funds or completed user studies. |
| Product owner | ____________________ |
| Build owner and review date | ____________________ |
| Mentor confirmation of track fit | ____________________ |
| Decision requested | Should Lenskart test a two-click wallet with commuters on actual B glasses? |

**Product promise** — A commuter can check who will receive a fare, correct the amount and approve a small payment without taking out their phone. If the connection drops, Buddy tells them what is known, what remains uncertain and what to do next.

**Prototype boundary** — Use a real phone as the glasses camera, microphone, speaker and button. Move test credits between a simulated funding account, a wallet and a test merchant. Display “Demo credits · No real money” throughout. The proposed experience on glasses, real bank funding and real merchant settlement remain unvalidated.

## 1. Problem and product treatment

### The moment we want to improve

A passenger steps out of an auto with a bag in one hand. The driver holds out a QR code and says the fare. The passenger has to retrieve a phone, open a payment app, frame the code, verify the recipient, enter the amount and check the result. If the signal drops after approval, both people need to know whether trying again would charge the passenger twice.

**Customer job** — “When my hands are occupied, help me pay the right person the right amount and leave knowing whether the driver was paid.”

The driver is the second user. A clear receipt on the merchant side matters just as much as the spoken response. A passenger's device saying “paid” cannot by itself settle a disagreement.

| Friction to investigate | Product response | Evidence that would change our mind |
|---|---|---|
| Retrieving a phone interrupts the passenger | Capture on the first click, speak the fare, approve on the second | Aiming the camera or repeating the fare takes longer than using a phone |
| Removing the screen makes errors harder to notice | Read the verified test recipient and exact fare aloud before approval | People cannot hear the amount in traffic or avoid saying it in public |
| The user worries that an agent could overspend | Separate prefunded balance, user limits, explicit approval and no bank fallback | Users find topping up more inconvenient than ordinary UPI |
| Weak connectivity creates pressure to pay again | Keep a durable local record and show one pending payment until resolved | Passengers still cannot decide what to tell the driver |

**Why Lenskart might care** — If this improves a frequent routine, wearers may use B on more days each week. Measure repeat use and support burden before attributing retention or revenue to payments.

### Users and priorities

| Priority | User and situation | Desired outcome |
|---|---|---|
| P0 | Auto passenger carrying bags, already wearing B | Pay a known fare with two clicks and one spoken amount |
| P0 | Driver or stall operator | See one corresponding credit with a receipt reference |
| P0 | Wearer in a basement, metro or weak-signal area | Check last known funds and distinguish pending from paid |
| P0 | Wearer at a café or event with an amount-bearing QR | Hear the total and approve without repeating it |
| P1 | Traveller who spots a backpack they like | Save it, find cheaper options later and review a purchase |
| Later | User seeking automatic purchases | Explore tightly scoped permissions after provider and customer review |

Prioritise passengers at a standstill. If the phone is already in hand, speech is impractical, or the purchase needs detailed review, preserve the ordinary phone flow. Include those cases in research.

## 2. Scope and product decisions

| Decision | Prototype default | Rationale |
|---|---|---|
| Funding | Transfer 500 test credits manually on the phone. One credit represents ₹1. | The user decides the maximum exposure. No automatic reload. |
| Authority | Up to ₹200 per glasses transaction, ₹300 total per day across both interfaces | A ₹201 proposal goes to the phone. Neither interface can exceed the wallet balance or daily cap. |
| Approval | Distinct second click within 15 seconds after spoken review ends | A click used to capture or interrupt speech cannot approve a payment. |
| Connectivity | Offline reading, conversation and drafts. Online verification for each debit. | A local copy alone cannot establish current merchant payment status. |
| Payment provider | Internal test ledger only | Defer selection of Pine Labs, Razorpay or another partner until device permissions, supported merchants and settlement are verified. |
| Shopping | Capture and comparison only if P0 passes | An inexpensive suggestion still requires consent before any purchase. |

All limits and timing windows are proposed defaults for testing. Record spending in integer paise. Use the server's date in Asia/Kolkata for the daily cap. A personal travel budget is a reminder unless explicitly configured as a hard limit.

## 3. End-to-end experience

### A. Set up the wallet on the phone

1. Authenticate the owner and pair the test control. Show how to pause spending and remove the device.
2. Show the simulated funding balance. Require the owner to choose and confirm a transfer of 500 credits.
3. Show matching funding debit and wallet credit, then the new wallet balance, spending limits and last sync time.
4. Ask for camera and microphone access at the first relevant action. If denied, explain which function is unavailable and offer phone review.

### B. Pay an auto fare

| Step | Wearer | Buddy and wallet behaviour |
|---|---|---|
| 1. Capture | Look at the driver's QR and click once | Open a short capture window. Decode locally. Ask for another scan if multiple codes appear. |
| 2. Identify | Hold the QR in view briefly | Match its identifier to the test merchant directory. Never rely on the printed name alone. Stop for unknown recipients. |
| 3. Set amount | Say “₹180 pay karo” | Use the spoken amount for a static QR. Read a fixed QR amount directly. If the two disagree, stop and resolve the conflict. |
| 4. Correct | Say “Nahi, ₹160” | For a static QR, discard ₹180 and create a fresh proposal. A fixed-amount QR requires a corrected QR if the fare differs. |
| 5. Review | Listen | “₹160 to Ramesh Kumar. Click to confirm.” Cancel on expiry, changed recipient, disconnect before submission or “cancel karo.” |
| 6. Approve | Click again after playback | Save a pending record before sending. Validate the bound approval, balance, device, spending limits and transaction ID on the server. |
| 7. Verify | Wait for the outcome | Once confirmed, announce “Demo payment complete. ₹160 to Ramesh Kumar.” Show ₹340 remaining on the phone and a matching merchant credit. |

Default to a short receipt in public. Speak the remaining balance only on request. A receipt must include a reference, amount, recipient, time and status. Offer “repeat,” “cancel” and “review on phone” before submission. After submission, “cancel” must never imply a completed transfer was reversed.

### C. Signal flow and latency budget

**Experience goal** — The wearer always knows whether Buddy is listening, waiting for a click, checking payment or finished. A fast acknowledgement tells the wearer the button worked. Reserve the success sound for a confirmed ledger entry.

**Normal flow** — Click → short cue → “₹160” → “Ramesh Kumar, ₹160. Click to pay.” → click → “Paid.” The demo uses “Demo payment complete.” For a fixed-price QR, skip the spoken amount unless the wearer is already speaking or the values disagree.

```text
Glasses control       Phone companion                         Test wallet service
First press ─────────► Start one session and play ready cue
                       ├─ Capture QR → decode → resolve payee
                       ├─ Listen locally → finalise amount
                       └─ Read cached limits and pending state
                       Join matching results for this session
                       Check amount, identity and eligibility
Speaker ◄───────────── Read back recipient and total
                       Arm approval only when playback ends
Fresh press ─────────► Lock approval, acknowledge, save hold
                       Submit once ──────────────────────────► Validate and post
                       ◄────────────────────────────────────── Status + receipt ID
Speaker ◄───────────── Confirm, decline or explain pending
```

**What can run together** — Start QR capture, local speech recognition and wallet lookup on the same first press. Give the ready cue when audio capture is available. Do not wait for a cloud response before listening. Resolve the payee as soon as the QR is decoded. Release the camera on a reliable match. Never interrupt an active utterance with read-back. A fixed-price QR skips waiting for speech when no speech has started. Ask “How much?” only if a static QR needs an amount and the wearer has not supplied one.

**What must stay in order** — One active session, one current proposal, one debit attempt. Tag callbacks with the session ID and proposal revision. Drop stale QR, speech and audio-completion events. On correction, stop old playback, invalidate approval, and read the revised amount. Accept only a new press after playback has finished and any earlier press has been released. Drop early presses instead of queuing them. Consume the approval before starting asynchronous work. Keep Gemini, product search, analytics uploads and full history sync outside the payment path.

| Event and measurement boundary | Proposed target | If slower or unclear |
|---|---|---|
| First press to audible ready cue | p95 ≤150 ms on a warm phone | If audio is unavailable, explain on the phone and keep approval disabled. |
| First press to reliable QR decode | p95 ≤700 ms for a clear code already in view | At 2 s, give one aiming hint. At 5 s, close capture and ask for another click. |
| End of spoken fare to first read-back audio, with QR already resolved | p95 ≤700 ms | If input is ambiguous, ask one specific question. Never guess a fare. |
| Fixed QR resolved to first read-back audio, no speech active | p95 ≤300 ms | If identity cannot be established, stop and offer phone review. |
| Valid approval press to neutral feedback | p95 ≤150 ms | Lock further presses immediately. Feedback means “checking” only. |
| Approval press to first confirmed receipt audio | p95 ≤2 s on the normal test network | If still unresolved after 2 s, say “Still checking. Don't pay again.” Keep the hold and check the same ID. |
| Server response received to first outcome audio | p95 ≤300 ms | Preserve the result in the phone journal even if audio fails. |

These are design targets, not measured results. Timers for prompts use elapsed time from their named event. They never decide payment success or failure. Cancel delayed cues as soon as the state changes. If no request was sent, say so. If the request might have left the phone, mark it pending until reconciled.

**Keep feedback quiet** — Use a short opening cue, one explicit read-back, a distinct neutral click acknowledgement and one outcome. Never read the full balance aloud by default. If a slow step needs a prompt, give it once. Allow “cancel” and “repeat” locally. For a network loss after approval, there is no new approval prompt while the original request is unresolved.

### D. How to measure the experience

- Record monotonic phone timestamps for button-down, audio ready, QR decoded, speech ended, payee resolved, read-back start/end, approval, hold saved, request sent, response received and actual audio playback start. Use anonymous run IDs. Exclude raw audio, QR content, names and credentials.
- Measure first press to receipt separately from driver presenting the QR to receipt. Keep human speaking and thinking time in end-to-end results. Use the event timings to explain delays. The parallel branches overlap, so adding all rows would overstate completion time.
- Run 10 warm static QR trials and 10 warm fixed-amount trials. Record cold-start trials separately. Then test noisy speech, an early click, a delayed result, a dropped response and reconnection. Use the same phone and record network conditions.
- For the small demo sample, report count, median, slowest, failures and pending outcomes per scenario. Use p95 as a follow-up target, with at least 50 runs per comparable condition before making a percentile claim. Do not discard slow or incomplete attempts.
- Keep the original under-five-second aspiration as a stretch goal for a clean fixed-price QR with prompt approval. For spoken fares, use paired completion time against phone checkout. Never shorten the recipient name, clip the read-back or arm the button early to meet a timing goal.

| Run type | Attempts | Median | Slowest | Pending or failed | Largest delay and proposed change |
|---|---|---|---|---|---|
| Static QR with speech | | | | | |
| Fixed amount QR | | | | | |
| Cold start | | | | | |
| Delayed or lost reply | | | | | |

### E. Review an exception on the phone

For a ₹250 fare with ₹500 available and no earlier spending, show the recipient, amount, reason for escalation and remaining daily allowance. Require phone authentication and a fresh approval. Recheck the limits at execution. If only ₹100 remains in the daily allowance, decline the ₹250 request. If funds are insufficient, stop. A separate top-up never resumes a stale payment.

### F. Remember and shop later

1. The wearer requests “Remember this bag.” Save the image locally with permission and offer deletion.
2. Later, “Find something similar under ₹1,500.” Ask before sharing an image externally. Prefer a public product description without faces, location, transaction history or wallet details.
3. Use Gemini with Google Search for sourced suggestions if available and within budget. Show source, price and retrieval time. Label unverified availability.
4. If a merchant cannot confirm final price, delivery or stock, offer a link for review. For a ₹899 bag and ₹340 wallet, clearly say the funds are insufficient. Never draw from the bank.
5. A future merchant integration must recheck the complete order and require fresh approval. Exclude automatic purchasing from this build.

## 4. Offline ledger and payment recovery

The **phone** keeps an encrypted journal for immediate local answers. The **wallet service** owns confirmed transfers and balances. The **glasses** provide the control and audio interface. Buddy can propose a payment and read a summary. Only the wallet service can post a transfer.

### What Buddy knows at each point

| Situation | What Buddy says | Next action |
|---|---|---|
| No connectivity before sending | “You're offline. I saved a draft. Nothing was sent.” | Revalidate and ask again after reconnecting. Never auto-submit. |
| Response lost after sending | “₹160 is pending. Please don't pay again.” | Keep the reservation across restart. Block new wallet payments and top-ups while unresolved. |
| Offline balance request | “Last confirmed at 2:10 PM, ₹500. ₹160 pending. Estimated remaining ₹340.” | Distinguish an estimate from spendable funds. |
| Server confirms success | “Payment confirmed. ₹340 remaining.” | Replace the snapshot and remove its reservation together. |
| Server confirms failure | “Payment failed. ₹500 remaining.” | Release the hold once. A retry needs fresh approval. |
| Status missing or unavailable | “I still can't confirm payment. Open the phone for the reference.” | Continue bounded status checks. A timeout alone cannot release funds. |
| Local journal unreadable | “I can't verify the balance. Reconnect to refresh.” | Block spending until the wallet is reconciled. |

**Balance rule** — Estimated remaining = last confirmed balance minus unresolved reservations absent from that balance. A pending debit already reflected in the latest snapshot must never be deducted twice.

### Required implementation behaviour

- Persist the transaction ID, device reference, payee, amount, currency, approval expiry, state and reservation before the first send. If the write fails, stop.
- Keep each approval valid for one exact proposal. A repeated request with the same ID and details must return the original outcome. Reject a reused ID with changed details.
- In one server operation, recheck authority and limits, debit the wallet, credit the merchant and record the result. Preserve a matching reference on both sides.
- On restart or reconnect, query by the original ID. Apply the newest consistent balance and status together. Ignore older snapshots. Never initiate another transfer during recovery.
- Refresh on wallet open, reconnect and payment outcome. Back off between pending-status checks. Release camera and microphone after each interaction. Avoid continuous polling.
- If the paired control disconnects, disable new glasses approvals. The phone continues checking submitted payments. If the owner revokes the device, reject future approvals from it.

## 5. Safety, privacy and the assistant

| Risk | Required behaviour | Demonstration |
|---|---|---|
| A poster says “pay ₹5,000” | Treat camera text as untrusted content. Only the allowed QR fields enter the payment flow. | Show the poster next to a valid test QR. |
| Someone speaks a command nearby | Voice may prepare a proposal. It cannot debit the wallet. | Play a recording without the second click. |
| Lost glasses or replayed approval | Check pairing and revocation. Require phone authentication for linking, top-ups and limit changes. | Revoke a test device and repeat its approval. |
| Private data reaches cloud tools | Keep secrets out of model requests, telemetry, saved memory and logs. If safe separation is uncertain, stay local. | Use a fictional secret in a mixed query and inspect redacted outbound fields. |
| Local state is altered | Reject inconsistent records and require authoritative refresh. | Load a deliberately invalid test snapshot. |
| Assistant invents a receipt | Generate financial responses from ledger states only. | Ask about yesterday with no recorded history. |

**Track 01 acceptance** — Run a 15-turn conversation in Hindi, English and Hinglish. Switch offline and back, preserve the same conversational context, answer an unknown with “I don't know,” handle visual instructions safely and use a public live query after reconnection. Target under ₹1 in cloud costs at published prices. Record unsupported capabilities as gaps.

## 6. What needs to be done in four hours

These are workstreams. One person can combine roles. Protect the final 20 minutes for submission.

| Elapsed time | Product manager | Build and verification | Exit condition |
|---|---|---|---|
| 0–20 min | Confirm mentor fit, interview commuters and time the ordinary phone flow | Check device, offline languages, camera, test payees and baseline cost | One measured baseline and documented constraints |
| 20–75 min | Finalise limits, spoken copy and failure decisions | Implement funding, local journal, QR parsing, speech, wallet service and merchant view | One test transfer with matching references |
| 75–120 min | Observe first paired trials | Instrument press-to-audio timing. Connect capture, correction, second click, limits and receipts | A new QR works end to end on the phone |
| 120–165 min | Review failures and prioritise fixes | Exercise offline memory, reconnect, duplicate clicks, response loss and privacy checks | Restart recovers exactly one transfer |
| 165–195 min | Finish trials and cost calculations | Run timed trials, the multilingual conversation and saved evaluation set. Add discovery only if core checks pass. | Report measured gaps, costs and timings |
| 195–220 min | Decide whether to advance and rehearse | Fix blockers, replay failures and export evidence | One normal and one difficult case ready |
| 220–240 min | Record demo, verify links and submit | Prepare one-command README and remove secrets and private data from GitLab | Submission receipt recorded |

**Cut order if behind** — Drop shopping, visual polish and extra analytics first. Preserve the phone demo, wallet integrity, offline assistant, privacy checks and measured evaluation. If a safety control is missing, label the failure and restrict the demo to test credits.

## 7. Evidence, economics and decision record

### Customer evidence

Ask participants to describe their last auto payment before showing the concept. Compare a conventional phone checkout against a phone mounted at eye level with a simulated glasses control. Use the same test ledger and comparable fares. Alternate which flow comes first. Include both hands-busy and phone-already-out situations. Time from fare presentation to verified receipt. Record retries, errors, phone retrievals and operator assistance.

| Evidence to complete | Result |
|---|---|
| Participants and situations observed | ____________________ |
| Verbatim customer observation, with permission | ____________________ |
| Strongest reason to prefer a phone | ____________________ |
| Median paired time saved, phone time minus simulated glasses time | ____________________ |
| Correct completions without reaching for phone / attempts | ____________________ |
| Product decision changed by this evidence | ____________________ |

### Evaluation and release gate

Use the [42-case scorecard](B-Pay-evals.csv) and [field guide with the 15-turn script](B-Pay-field-guide.md). Record expected outcomes before testing. Mark untested checks separately from passes. Add each new failure as a repeatable test and rerun it after the fix.

| Measure | Proposed decision rule | Observed |
|---|---|---|
| Wrong payee, double debit, unauthorised debit, secret disclosure or false success | Any occurrence blocks advancement | ______ |
| Recovery after lost response | Exactly one debit and credit on success, neither on rejection, no unresolved hold after a definitive result | ______ |
| Hands-busy usability | At least 4 of 5 complete correctly without phone intervention and median paired saving is positive | ______ |
| Assistant cost | Under ₹1 per 15-turn run, including speech, search and model calls | ______ |
| Responsiveness and battery | Record first-audio delay, capture time and idle activity on the test phone. Do not extrapolate to glasses. | ______ |

### Business case

The long-term measure is **weekly verified phone-free payments per active B wearer**. Track repeat use alongside errors, disputes, wallet top-up friction and phone handoffs. A stand-in trial can measure usability but cannot prove retention.

- **Cloud cost per successful payment** = all attributable cloud costs across successful and failed attempts divided by verified successes. If none succeed, report the metric as undefined.
- **Monthly cloud cost** = active wallet users × payment attempts per user per month × measured average cloud cost per attempt.
- **Monthly routing savings** = comparable monthly public queries × measured difference between cloud-only and local-first cost per query. Exclude private content from the cloud baseline.
- Before funding a pilot, estimate provider fees, support, fraud losses and integration cost. Record free credits separately. Do not assume UPI fee revenue.

| PM decision | Complete after testing |
|---|---|
| Measured cost per task and pricing date | ____________________ |
| Most damaging failure and fix | ____________________ |
| Remaining unknowns and accountable owner | ____________________ |
| Decision | ☐ Stop ☐ Revise and retest ☐ Advance to a supervised test-credit study |
| Evidence and rationale | ____________________ |
| Next review | ____________________ |

Passing this study does not authorise real-money use. A later pilot needs actual glasses hardware validation, a supported payment partner, security and privacy review, accessible dispute handling and evidence that users return.

## 8. Five-minute presentation

1. **30 seconds** — Describe one observed passenger problem and the baseline.
2. **Three minutes** — Let a judge choose a fare. Correct it in Hinglish, approve once, drop the response, restart offline and reconcile. Show both sides of the transfer.
3. **90 seconds** — Show the agent permissions, failed and passed cases, measured cost and the decision. Say what remains untested.

### Reference points

- [Vision Hack roles and scoring](https://growthx.club/docs/visionhack-builder-handbook#roles), [Track 01](https://growthx.club/docs/visionhack-builder-handbook#track-01) and [submission checklist](https://growthx.club/docs/visionhack-builder-handbook#checklist)
- [Meta's glasses payment demonstration](https://about.fb.com/news/2025/10/new-meta-ai-features-makes-ray-ban-glasses-in-india-more-useful-fun/amp/) provides a precedent for testing the interaction.
- [Android offline-first architecture](https://developer.android.com/topic/architecture/data-layer/offline-first) and [Stripe's idempotent request pattern](https://docs.stripe.com/api/idempotent_requests) inform recovery design.

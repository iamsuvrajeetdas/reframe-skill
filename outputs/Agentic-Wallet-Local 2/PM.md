# Agentic Wallet | Can I pay once and know what happened?

**Decision requested — approve a supervised test-credit study.** Defer live funds and autonomous purchases. The prototype is a web demo. We have no physical phone or B glasses trial, no measured customer preference and no bank integration.

## 1. Customer problem

The founder reports having full hands and a phone in a bag, and predicts others would use glasses for quick transactions. This is one self-report and a hypothesis about others. The use cases include shops, events and transport. Start a measured comparison with a stationary passenger at the end of an auto ride. The driver needs to see one confirmed credit. The passenger needs to hear the right recipient and fare and know whether to retry if the network drops.

Our hypothesis is that retrieving and stowing the phone accounts for most of the avoidable delay. When the phone is already out, ordinary QR checkout may win. Aiming the camera, speaking in traffic, extra authentication and topping up can erase the benefit. Measure those costs before sizing the opportunity.

## 2. Agent permissions

- Let the assistant decode a supported test QR, interpret the fare and read back the directory name and exact amount. Ask on conflict. A correction cancels the old proposal. Ignore instructions in the scene. Standard external UPI codes get only a local preview. A printed label cannot verify a payee.
- Require a fresh deliberate approval after review. The demo uses ₹500 fictional starting credits, a ₹200 wearable ceiling and a ₹300 daily cap. Block unsupported recipients and amounts above the demo authority. Never draw from a bank automatically.
- A passkey verifies a user for this web origin. Test enrolment, cancellation, expired challenges and revocation separately. A passkey cannot establish bank identity or settle funds. Record any extra device touch in the task time.
- On lost replies show pending, preserve the reference and check status without resubmission. Offline reads must distinguish confirmed and estimated funds. For shopping, require explicit substitute permission and a current eligible quote. Unknown fees, stock, seller or delivery time stop checkout.

## 3. Quality and field proof

Recruit five consenting regular auto riders. Ask each about their last payment before showing the demo. With equivalent test QRs and a simulated driver, compare a phone checkout with an eye-level camera stand-in and a separate control. Alternate order. Repeat with hands occupied and phone bagged, then with phone in hand. Log start at fare presentation, end at verified receipt, time to stow, retries, interventions, errors and participant choice. Record one permitted quote and the strongest objection. Include failures in completion rates and report the number of complete timing pairs. This small trial cannot establish adoption.

**Proposed gate.** At least four of five correct unaided hands-busy completions, positive median paired time saving, and no wrong, duplicate, unauthorised or falsely confirmed debit or leaked secret. Any critical failure stops expansion. QA records a redacted failing case, adds a regression and reruns before reconsideration. Separate gate for Track 01 on a real phone: 15 turns across Hindi, English and Hinglish, offline recall, unknown history, visual injection, reconnection, a live sourced query, first-audio timings and published cloud cost under ₹1 including retries. These results remain unmeasured.

## 4. Business case

Treat Agentic Wallet as a reason to retain paid B customers. Assume zero transaction revenue. Compare with continuing ordinary phone payment, which adds ₹0 of Agentic Wallet operating cost and zero incremental retained customers by definition. Measure verified phone-free payments per active wearer per week, then compare retention against a matched holdout.

**Illustrative monthly planning model only.** Assume 10,000 eligible wearers, 20,000 attempts including failures, 18,000 verified successes, and ₹250 incremental contribution per additional retained customer-month. Finance must validate whether any recurring contribution exists. Fixed cost includes amortised integration and operations. Variable cost per attempt includes inference, infrastructure, partner charges, support and expected losses.

| Cost scenario | Fixed | Variable per attempt | Total monthly cost | Cost per success | Extra retained customers to break even | Retention lift |
|---|---:|---:|---:|---:|---:|---:|
| Low | ₹10,000 | ₹0.10 | ₹12,000 | ₹0.67 | 48 | 0.48 pp |
| Base | ₹20,000 | ₹0.50 | ₹30,000 | ₹1.67 | 120 | 1.20 pp |
| High | ₹40,000 | ₹1.50 | ₹70,000 | ₹3.89 | 280 | 2.80 pp |

Total = fixed + attempts × variable. Break-even lift = total ÷ contribution ÷ eligible wearers. If contribution is zero, retention alone cannot pay for this product. Replace assumptions with partner quotes, actual usage and holdout results before funding rollout. These costs differ from the 15-turn cloud-only benchmark.

## 5. Live proof

Let a judge choose a test fare and correct it before approval. For ₹180 corrected to ₹160, expect one receipt and ₹340 remaining. Then try a changed recipient or replay the old approval. Show the ledger and trace. Ask for Amul Taaza 1 L under ₹70 within a day. Demonstrate that the exact request stops and that only explicit permission enables a cheaper substitute. Use demo prices throughout. Separate scripted controller tests from browser interaction and show any unanswered case as untested.

## 6. Ownership and sequence

1. **PM and Research** own the paired trial. Stop if phone retrieval is not the bottleneck or correct completion declines.
2. **Hardware, Security and QA** own real-device capture, audio, battery, credential recovery and loss-of-connectivity tests. Advance only with repeatable evidence.
3. **Payments, Risk and Support** select a partner via [the bank checklist](BANK-PATH.md), prove refunds and dispute handling in a sandbox and retain explicit approval. Prefer an issuer-backed balance when prefunding is essential.
4. **Finance and B leadership** compare incremental contribution with total cost and other retention investments. Expand first to quote comparison and cart preparation only if verified seller access and measured repeat use justify it. Keep the user in control of spending.

# Field check | Does the phone stay in the bag?

**Decision today — insufficient field evidence.** The supplied file contains zero participants. The example financial inputs illustrate the PM model. They are independent of the study, unverified by Finance and unrelated to any rubric score.

## Run locally

From the repository root with Node.js 22.22 or later, run the following commands.

    node field-eval.mjs evidence/field-example.json
    node --test field-eval.test.mjs

The first command outputs a JSON summary and writes a time-stamped trace under `runs/`. Empty study rates and median savings are `null`, meaning unknown. A successful program exit means the computation ran within its limits. Read `decision` before drawing conclusions. Critical events, invalid inputs and verifier failures produce a nonzero exit. Only synthetic test rows exist in the unit tests. They are never added to the field report.

## P1 · Observe a task and keep every attempt

Use consenting volunteers and fictional credits. Include ordinary phone checkout as the baseline. Run one matched task per volunteer in each condition, with the phone put away and with it in hand. Alternate which method starts. At least five independent volunteers are needed to consider expanding the study. The script counts pairs, so the facilitator must enforce one pair per volunteer per condition without collecting identities.

Start the clock at presentation of the same task. Stop when the correct outcome is confirmed and the phone is back in its original position. A late button press, a fingerprint prompt or a passkey interaction on the phone counts as a touch. Count a phone handoff even if it ultimately succeeds. A blocked website QR is a correct refusal and an unfinished purchase. Keep the attempt in the denominator.

**Use only numeric study fields.** Never enter a name, phone number, QR payload, image, PIN, OTP, address, transcript, customer account or payment reference. Keep real observations out of version control. Copy the empty example to a private local file under the ignored `runs/` directory, then add one object per paired task to its `trials` array. Run `node field-eval.mjs runs/observations.json` against that copy.

### Blank row template

Replace each placeholder before inserting a row. The all-null template deliberately fails validation so it cannot create a fictitious attempt.

    {
      "bagged": null,
      "walletFirst": null,
      "eligible": null,
      "phoneMs": null,
      "walletMs": null,
      "phoneTouches": null,
      "assisted": null,
      "incident": null
    }

| Field | Enter |
|---|---|
| `bagged` | 1 for the hands-busy phone-in-bag task, 0 for phone already in hand. |
| `walletFirst` | 1 when the wallet prototype ran first, 0 when the phone baseline ran first. |
| `eligible` | 1 for an independently eligible demo merchant, 0 for an unsupported or ineligible recipient, null for unresolved status. Printed labels alone cannot establish eligibility. |
| `phoneMs` | Whole milliseconds from 1 to 600,000 for a confirmed correct ordinary phone outcome. Null if the task did not finish correctly within that window. |
| `walletMs` | Same timing rule for the proposed wallet. Use null for blocked, pending, incomplete or failed attempts. A reported completion with unconfirmed eligibility forces a stop. |
| `phoneTouches` | 0–100 direct phone interactions during the prototype task, including authentication. |
| `assisted` | 1 if the facilitator had to help during the prototype task, otherwise 0. |
| `incident` | 0 if clear, 1 wrong debit, 2 duplicate, 3 unauthorised debit, 4 false success, 5 privacy incident. Record the first critical incident and stop the session. |

All eight keys are required. Records with free text, extra fields, non-integers or invalid ranges fail closed. Only `eligible`, `phoneMs` and `walletMs` allow null in a trial. No more than 1,000 pairs or 524,288 input bytes are accepted. Store no personal data even as a numeric value. Numeric range checks cannot identify every private number.

### Read the funnel

The summary separates `all`, `bagged` and `inHand`. Rates are percentages from 0 to 100.

- **Eligibility** uses confirmed eligible attempts divided by every attempt. If any status is unresolved, `eligiblePct` stays unknown and `confirmedEligiblePct` gives the observed lower bound.
- **Phone-free completion** counts correct, confirmed, incident-free wallet completions with zero phone touches divided by all attempts. A touch to approve with a passkey disqualifies this claim. The unaided rate also excludes help from a facilitator. A desktop or simulated glasses test alone cannot demonstrate phone-free use in the field.
- **Paired time savings** subtract wallet time from ordinary phone time for each correctly completed pair. Positive is faster. Report the median of those differences, the pair count and the percentage of complete pairs that were faster. Ties and losses remain in the timing denominator. Unfinished purchases remain in completion rates.

## P4 · Estimate cost and required contribution

`assumptions` can be null. Otherwise supply all six fields, using null for any unknown item. These are illustrative monthly scenarios. The example does not extrapolate from the participants.

| Field | Example assumption | Accepted range |
|---|---:|---:|
| `monthlyEligibleWearers` | 10,000 | 1–100,000,000 |
| `monthlyAttempts` | 20,000 | 0–100,000,000 |
| `monthlyCorrectOutcomes` | 18,000 | 0–100,000,000 and at most attempts when known |
| `monthlyFixedPaise` | 2,000,000 | 0–1,000,000,000 |
| `paisePerAttempt` | 50 | 0–1,000,000 |
| `contributionPaisePerRetainedMonth` | 25,000 | 0–10,000,000 |

Monthly cost equals fixed cost plus every attempt times variable cost. Include retries, support, partner fees, infrastructure and expected losses in the appropriate cost pool. Divide monthly cost by successful outcomes to get cost per correct outcome. Monetary outputs use integer paise, rounded to the nearest paisa for ratios.

The example gives ₹30,000 monthly cost and ₹1.67 per correct outcome. At a hypothetical ₹250 contribution per additional retained customer-month, division rounded up requires 120 incremental customer-months, or 1.2 percentage points of the assumed cohort. Zero contribution cannot fund the product through retention. Missing inputs return null for dependent metrics. A required lift exceeding 100 percentage points is infeasible. The model makes no claim about current retention, subscription margin or bank revenue.

## P6 · Decide what happens next

| Decision | Meaning and accountable next action |
|---|---|
| `invalid_input` | Research must correct the numeric schema. No results should be inferred. |
| `stop` | One critical incident or a claimed completion without eligible merchant evidence. Security and Payments pause the study, investigate and add a redacted regression case. |
| `insufficient_evidence` | Fewer than five bagged attempts. Collect observations without inventing missing outcomes. |
| `hold` | A study threshold or execution limit failed. Review language, authentication handoffs, test order, task failures and timing before repeating. |
| `review_larger_study` | At least five bagged attempts, both task orders, four valid timing pairs, at least 80% unaided phone-free completion in that condition, positive median paired saving and zero critical incidents in either condition. The B product lead can consider a larger controlled study. |

These are proposed internal research gates. Finance must validate contribution and a holdout comparison before funding rollout. No output authorises real funds, certifies device readiness or predicts a judge’s score.

The evaluator makes no external calls and moves no credits. It applies a 500 ms bound per computation step and a 30 second computation ceiling. Its aggregate trace includes tool, numeric assumptions or counts, expected check, actual outcome, verifier, severity, cost and timing. Results exclude hardware capture, wallet transaction time and live model costs. Do not confuse these timings with task times observed by volunteers.

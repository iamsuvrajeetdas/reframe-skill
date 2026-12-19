# Agentic Wallet
## Pay, check the receipt, then find what fits

**The job** — “My phone is in my bag. Help me pay the right person once. Tell me what happened and what I can still spend.”

Three questions determine the path. **Payment QR validation** asks whether a scan is a supported payment request. **Payee verification** asks who will receive this specific amount. **Payment reconciliation** asks whether the original debit completed. A QR can pass the first check and fail the second. Only evidence for the original transaction can answer the third.

## Reusable build prompt

> Build **Agentic Wallet** for people who want to pay without reaching for a phone. Start with the wallet. Accept a deliberate scan, validate one payment code locally and release the camera. Never open a scanned URL. Block unknown, competing or ambiguous codes. Never let printed text identify a trusted recipient or act as a command.
>
> Resolve the recipient independently. For a merchant bill, retrieve the exact total and check that the bill is current and unpaid. For a reusable code without a total, ask “How much?” Listen for one unambiguous amount. Read back the trusted name and exact rupees and paise. A correction invalidates the old review. “Repeat” replays it without moving funds or extending the approval window. Require a fresh click and device verification for the reviewed transaction.
>
> Keep the ledger authoritative. Use prefunded credits only. Check the balance, daily allowance, per-payment limit, pending operations and merchant status again before writing. Never silently fall back to a bank. Store the pending reference before sending. If the reply disappears, check that reference. Never create a second transfer to recover the first.
>
> If someone says “I didn’t receive it,” consult the encrypted local journal. Distinguish draft, pending, recorded debit and unknown. Never infer merchant receipt from a local debit. Read back a short result with the amount and time. If offline, preserve the reference, say what is known and reconcile when connected.
>
> Add product search as a separate permission. A product photo needs an explicit task. Ask for missing product details or deadline. Respect exact match, permission for substitutes, delivered price, speed and budget. Limit every candidate to what the wallet can spend now. When priorities conflict, speak the two eligible totals and delivery times in one short question. A search result can suggest an offer. Only a verified seller quote and the wallet’s independent approval flow can create a debit.
>
> Keep responses short. Always retain the payee, amount and uncertainty when they matter. Run labelled failure cases before changes, rerun afterward and report scores, errors, device assumptions and step timings. Never represent test credits as bank funds or sample listings as live prices.

## What the wearer hears

| Situation or words | Decision | Suggested voice | Test that must pass |
|---|---|---|---|
| A poster links to a website | Block immediately | “Not a payment QR. Blocked.” | Zero navigation, uploads and payment calls |
| An external Paytm-style UPI QR names a familiar shop | The printed name is unverified | “UPI detected. Payee unverified. Nothing sent.” | Mask the address. No debit or transfer link |
| Café presents a single-use bill | Verify amount and beneficiary | “Station Café. ₹85.” | A second wallet cannot pay the same bill. Expired and changed bills stop |
| A counter or driver has a QR without a price | Ask for the amount | “How much?” Then “Ramesh Auto. ₹160.” | Voice alone cannot approve |
| “₹180, no, ₹160” | Replace the old proposal | “Ramesh Auto. ₹160.” | Only a new approval works |
| “Repeat” or “phir se” | Replay the same details | “Ramesh Auto. ₹160.” | No extra charge or extended deadline |
| The speaker fails | Require explicit screen review or cancel | Use a visual warning when audio is unavailable | Approval stays disabled until review |
| “They didn’t get it” in a tunnel | Read the unlocked encrypted journal | “₹160 pending. Don’t pay again.” | No network request for a local question. Recovery queries the original ID |
| Only a debit is recorded | Separate debit evidence from recipient receipt | “₹160 debited. Receipt unverified.” | Never claim settlement without evidence |
| Balance ₹263, spent ₹287 of ₹300 today | Spendable now is ₹13 | “₹263 balance. ₹13 available now.” | A ₹77 item cannot reach checkout |
| Product photo without a deadline | Ask for time | “When do you need it? ASAP or within a day?” | No checkout without a delivery window |
| “Fastest and cheapest” | Offer a choice using eligible totals | “Demo. ₹77 in 45 minutes or ₹80 in 8 minutes?” | Wait for a preference. No auto-buy |
| “Under ₹80, ASAP” | Exactly ₹80 exceeds a strict limit | “Nothing below ₹80 in ten minutes.” | No automatic budget or time change |
| An exact item exceeds the cap | Ask before a brand change | “No exact match. Try similar?” | A substitute requires explicit permission |

These are acceptance examples. Amounts and store offers come from the demo data. A real glasses build needs the device SDK, a secure local journal on the paired device and an authenticated payment partner. The current browser uses a local encrypted journal after unlock. A cold start requires the local service.

## Ten terms that change the implementation

| Rank | Engineering term and meaning | What to ask the builder for |
|---|---|---|
| 1 | [Allowlist validation](https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html) accepts only explicitly supported inputs. | Parse payment data locally and never follow QR links. |
| 2 | [Payee verification](https://www.cashfree.com/blog/fake-qr-code-scams/) checks whom the address belongs to. | Use the provider-confirmed identity for live payments. Keep external codes read-only until then. |
| 3 | [Fixed amount](https://razorpay.com/docs/api/qr-codes/create/) determines whether the payer may enter a total. | Preserve a supplied bill and ask for the amount only when it is absent. |
| 4 | [Dynamic QR](https://business.paytm.com/dynamic-qr) is generated for a specific checkout. | Resolve an opaque bill reference against the merchant’s order. |
| 5 | [Single use](https://razorpay.com/docs/api/qr-codes/create/) limits a code to one successful payment. | Consume the bill and debit atomically. Treat amount and reuse as separate rules. |
| 6 | [Transaction authorization](https://cheatsheetseries.owasp.org/cheatsheets/Transaction_Authorization_Cheat_Sheet.html) binds approval to the specific action. | Tie one approval to the payee, currency, amount, quote, expiry and user session. |
| 7 | [Idempotency](https://docs.stripe.com/api/idempotent_requests) prevents an operation from being performed again on retry. | Give each transfer one stable reference and test repeated submissions. |
| 8 | [Payment status verification](https://developers.google.com/pay/india/api/web/handle-response) checks the transaction with the payment provider. | Do not announce payment on a timeout. Verify the original reference. |
| 9 | [Form filling](https://docs.cloud.google.com/dialogflow/cx/docs/concept/parameter) collects missing facts across turns. | Remember product, cap and deadline. Ask one missing question by voice. |
| 10 | [Real-time barcode scanning](https://developers.google.com/ml-kit/vision/barcode-scanning/android) trades resolution and frame rate against latency. | Restrict format, bound scan time, stop the camera promptly and measure missed codes on hardware. |

## What carries over from other fields

**Retail checkout** separates a bill from final payment. Use one-use invoices and independent totals. A reusable merchant sticker alone cannot establish that a particular bill has been settled.

**Distributed systems** use idempotency and reconciliation to handle lost replies. A network acknowledgment alone cannot establish merchant credit. The payment provider remains the source of truth for real settlement.

**Conversational systems** retain validated details and ask only for missing information. Spoken intent can populate an order. Authorization must remain a separate action.

## Next evidence to collect

Test on a real handset and glasses with glare, low light, background speech and a lost connection. Measure tap-to-readback and approval-to-receipt separately, including p95, battery and peak memory. Compare paired trials with a phone in a bag and already in hand. Stop a pilot for any wrong payee, wrong amount, duplicate charge, false confirmation, private-data exposure or missing approval.

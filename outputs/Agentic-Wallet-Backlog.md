# Agentic Wallet · What a scan can prove

**Vision Hack · Lenskart smart glasses · Product and engineering review · 19 December 2026**

**Decision — demo credits only.** The build can read a real Paytm UPI code and can separately pay a test merchant with credits. A shop will receive no money from this build. Keep the wallet, policy and agent independent. Seek a regulated prepaid partner for payments to outside merchants.

> “My phone is in my bag. Tell me who gets the money, how much I can spend and whether I’ve already paid.”

## 01 · Your Paytm scan

**One screenshot, five successful reads.** The code contains a UPI payment address and a label. It carries no amount. It appears on a personal receive screen. The picture cannot establish whether the account is active, accepts this funding source, or is an eligible merchant. The on-screen badge and activation prompt settle none of those questions.

| Question | Evidence | What the agent should do |
|---|---|---|
| Did the scanner recognise it? | Yes. The web app masked the address and asked for an amount in all five runs. | Say “UPI code. Payee unverified. Preview only.” |
| Can we verify the merchant? | No live payer service is connected. A printed name and category can be supplied by the code creator. | Keep approval unavailable. Never read the label as a verified name. |
| Can we demonstrate a debit? | Yes, on a separate test merchant or invoice. A test ₹160 fare reduces ₹500 to ₹340. | Label the receipt as demo credits. Never map a personal QR to a demo merchant. |
| Can a shop spend those credits? | No. The local ledger records a simulated debit. There is no merchant settlement account. | Require an issuer, an eligible merchant, approved authentication and a confirmed provider outcome. |

**Why the distinction matters.** A driver may display a personal UPI code. Even perfect scanning would leave that ride unsupported under a merchant-only policy. Measure how many real-world fares have an eligible merchant code before claiming that glasses cover auto rides. Start a pilot at staffed counters or events where eligibility can be checked in advance.

**What to ask the mentor** — “Which partner offers a payer-side UPI sandbox for a prepaid wallet? Can we resolve a registered name and merchant eligibility, approve a test debit from wallet funds, check its status and simulate a reversal? Do you have test QRs with and without amounts, plus one personal code that must be declined?”

A partner name, documentation link and approved test fixtures are sufficient to start. A second shop photo with permission is useful for camera tests only. No bank details, PIN, OTP, API secret or real payment is needed.

## 02 · Which codes get through?

Classify the decoded content locally. A Paytm, PhonePe, Google Pay or BHIM sticker alone says nothing about who owns the destination. Recognising a payment format permits a preview at most. The live transfer path stays off.

| Scan or situation | Decision today | Why and what the wearer hears |
|---|---|---|
| Supported UPI payment with no amount | Preview | “UPI code. Unverified. Say the amount for a preview.” Never infer the fare from past trips. |
| Supported UPI payment with an amount | Preview | Show the exact rupees and paise. A conflicting spoken amount stops the flow. A number alone cannot prove invoice validity or freshness. |
| Name, merchant category, merchant ID or signature text in a UPI code | Preview | Ignore claims of authority. Mask the address. A signature field has no value here as proof. |
| Suspected personal UPI code, including the shared screen | Preview | No transfer. Require an independent merchant decision before any future merchant-only payment. |
| Known demo payee without a total | Demo only | “How much?” Read back the directory name and fare. Require fresh approval and local verification. |
| ₹85 sample café code or active, one-use demo invoice | Demo only | Check the fixed sample or resolve the server bill, lock the amount and review. Refuse expired or consumed bills. |
| Paytm short link, website, login, app deep link or redirect to UPI | Block | “Link blocked. Ask for a UPI QR.” Never open, fetch, follow or pass it to another app. Even a legitimate payment link is outside this scanner. |
| Collect request, mandate, auto-pay or account-linking code | Block | “Only one-time UPI payments can be previewed.” Never create a recurring permission or approve a request in this flow. |
| Wi-Fi, sign-in, contact, telephone, SMS, calendar, text, crypto or an unknown code | Block | Leave settings, browser and wallet untouched. Nothing is sent to a model. |
| Mixed currency, duplicate amount, zero or invalid amount, nested link, malformed fields | Block | Ask for a fresh QR. Never pick one value or silently round. |
| Common fake verification, payment-success or PIN/refund instructions in the label or note | Block | “Suspicious instructions or claims. Never share a PIN or OTP.” The wording check is supplementary and can miss phrases or flag a legitimate name. |
| Bharat QR, EMV-style data or another unsupported payment format | Block | “Unsupported code.” Ask for a supported UPI QR. The build cannot authenticate these formats or classify them as fraudulent. |
| Multiple detected codes, glare, crop or no decode during a payment scan | Rescan | “Show one full code.” Stop capture after recognition or timeout. A failed scan cannot start shopping. |
| Product photo with a detected QR | Stop shopping | Ask for a product-only picture or a spoken product description. An undetected code is still possible. The current photo matcher runs locally. |

**Enforcement.** Only a recognised local demo merchant or server-resolved demo invoice can enter the QR debit flow. A model never decides what is payable. The backend separately checks the merchant, review, proof and limits. Other scanned codes cannot post a debit, queue a draft, redirect the browser or supply shopping instructions. Brand lists and suspicious-word matching are weak signals. The enforceable rule is a narrow list of accepted operations. [OWASP input validation](https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html) · [Google Pay safety](https://support.google.com/pay/india/answer/16920407) · [Google Pay Circle setup QR](https://support.google.com/pay/india/answer/15128460?hl=en-GB)

## 03 · Which wallet model fits?

| Model or product | What carries over | What it does not establish |
|---|---|---|
| [MobiKwik Pocket UPI](https://www.mobikwik.com/pocket-upi) and [Amazon Pay Balance](https://www.aboutamazon.in/news/retail/how-to-use-amazon-pay-balance) | Closest product references. Load a spendable balance and select it for eligible UPI purchases. Keep a hard rule against switching to bank funds. | A consumer feature gives our app no integration rights. Check issuer eligibility, KYC, usable balance types and device support. |
| [Google Pay for Business](https://support.google.com/pay-offline-merchants/answer/9232116?hl=en-IN), [PhonePe](https://www.phonepe.com/business-solutions/offline-merchant/partner-program/) and [Paytm QR](https://www.paytmpayments.com/docs/dynamic-qr-code-payments/) | Interoperable UPI acceptance and static or dynamic QR experiences. Check whether a total is present. | The brand cannot authenticate the merchant. A merchant checkout API lets a shop collect on its own orders. |
| [Paytm recipient verification](https://paytm.com/support/upi/how-to-verify-upi-id-before-sending-money-paytm) and [Validate VPA](https://www.paytmpayments.com/docs/api/validate-vpa/) | A payer should check a resolved, registered recipient name before approval. | Paytm documents its Validate VPA API for a user address in a collect flow. That endpoint alone cannot establish merchant eligibility or give us payer authority. |
| [RBI prepaid directions](https://rbi.org.in/scripts/BS_ViewMasDirections.aspx?id=12156) and [UPI access update](https://rbi.org.in/Scripts/RTGS_Notification.aspx?Id=12756) | **Recommended route.** Work with an approved issuer for full-KYC, UPI-enabled prepaid funds. Obtain a supported authentication flow. | Closed-system value restricted to the issuer’s own goods cannot settle outside merchants. A local passkey alone cannot authorise bank or issuer funds. |
| [NPCI UPI Circle for devices, OC 201B](https://www.npci.org.in/uploads/UPI_OC_No_201_B_FY_2025_26_Addendum_to_NPCI_UPI_2024_25_OC_201_Introduction_of_Io_T_devices_software_on_UPI_Circle_09ec83c893.pdf) | A separate route for permitted devices, including smart glasses. The circular specifies explicit action and domestic person-to-merchant payments. | Delegated spending authority differs from a loaded wallet. Do not assume the glasses, app or a prepaid funding combination is approved. |
| [RBI QR infrastructure](https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=11987) and [EMVCo QR formats](https://www.emvco.com/emv-technologies/qr-codes/) | UPI QR and Bharat QR are separate schemes. Structured merchant-presented codes require compatible handling. | A prefix alone cannot identify or verify Bharat QR. Add a scheme only with its own approved parser, test set and partner. |

**Ownership choice.** Lenskart can own the interaction, spend policy, agent, device connection, recovery and evaluation. The regulated issuer or payment partner must handle the functions it authorises, including account and merchant checks, funding, payment authentication and settlement. Validate the precise arrangement with that partner before a pilot. No dependency on a competing agentic wallet is required for our prototype.

## 04 · Prioritised wallet backlog

Each row is unfinished work. The first four can be prototyped with fictional money. All partner and launch gates must be addressed before a real-money release. Priority reflects risk to the wearer, then impact on the demo.

### Build locally next

| ID and owner | Gap today | Build next | Proof of completion |
|---|---|---|---|
| 01 · Wallet | A repeated approval is safe. A new scan can create a second legitimate debit. | **Recent-payment warning.** Match wallet, recipient, amount and recent time. Offer “Check receipt” first. Distinguish a new invoice. | A second scan of the same ₹85 asks before a new review. An unpaid second order still works with fresh consent. |
| 02 · Payments | Demo merchants work. Actual external UPI codes have no trusted resolver. | **Merchant verification simulator.** Test a matching shop, personal address, inactive account, swapped label, lookup outage and changed recipient using synthetic addresses only. | Unknown or mismatched results stop without a proposal. A positive fixture is announced as simulated. No real QR is promoted to a test shop. |
| 03 · Ledger | Only the payer debit is recorded in the demo. | **Two-sided test ledger.** Pair the debit with a test merchant credit or clearing entry, using the same reference. Show confirmation status independently. | Balances reconcile to the paise after restart, parallel requests and reversal. No success on a half-written transfer. |
| 04 · Voice | Repeats and corrections exist. Traffic, languages, paise and false starts need realistic trials. | **One-question repair.** Resolve “fifteen or fifty?” before creating a review. Stop on an interrupted readback. | Test Hindi, English and Hinglish. A wrong amount never reaches a debit. Correction, cancellation and stale clicks invalidate old authority. |

### Obtain from the payment partner

| ID and owner | Gap today | Build next | Proof of completion |
|---|---|---|---|
| 05 · Partnerships | The bank connector is disabled and test-only. | Secure an issuer-backed sandbox with payer permissions, KYC scope, allowed device types and QR eligibility. | Written scope plus sandbox tests for a merchant and a personal recipient. Establish the exact source of funds. |
| 06 · Identity | A QR name can be typed by anyone. | Resolve the recipient and merchant status through the partner. Bind the verified ID, display name, bill, amount, currency and expiry to the review. | A printed familiar name with a different registered destination stops. A changed record triggers a new readback and approval. |
| 07 · Funding | ₹500 initial credits and bank top-ups are fictional. | Add owner verification, explicit top-up, pending and failed loads, limits and issuer balance reconciliation. | A delayed load never increases spendable balance prematurely. A duplicate confirmation credits once. Insufficient funds never trigger a bank debit. |
| 08 · Authentication | Browser passkeys show local control. A simulated click cannot authenticate a bank transaction. | Bind the partner challenge to this exact payment. Use the partner’s permitted device and step-up flow. | Expired approval, recipient change, wrong device and revoked authority all fail before the debit. Never collect a PIN by voice. |
| 09 · Payment | No third-party payer submission or settlement exists. | Persist a unique reference before submission. Check the authoritative result, recipient, amount and currency. | One authorised sandbox debit, a matching status result and a traceable reference. Dropping the response never starts another debit. |
| 10 · Operations | Local rechecks are limited. External status can arrive late or out of order. | Durable pending queue, authenticated callbacks, status polling and daily reconciliation against issuer records. | Simulate restart, late success, duplicates, expiry and contradictory statuses. Unknown remains pending until resolved. |
| 11 · Support | No real refund, reversal or dispute lifecycle. | Link the original reference to reversals, partial refunds and disputes. Verify each credit and give a support reference. | No credit from a screenshot. Total refunded cannot exceed the original payment. Repeated events cannot credit twice. |

### Prove before live use

| ID and owner | Gap today | Build next | Proof of completion |
|---|---|---|---|
| 12 · Device security | One local owner and operator pause. No production pairing or lost-glasses flow. | Secure pairing, wearer verification, remote freeze, revocation, re-enrolment and spending alerts. | A revoked pair cannot use a previously prepared payment. New device recovery requires independent authentication. |
| 13 · Privacy | The encrypted journal lives in the browser. Its same-origin key remains usable by app code. | Phone secure storage, minimal retention, account isolation, masked telemetry and a clear deletion policy. | Lock, stale state, restore, corruption and account changes fail safely. Receipts survive supported recovery. Raw frames, voice and secrets stay out of logs. |
| 14 · Offline | An unlocked session can read cached data. Cold unlock depends on the service. | Show last-sync time, pending holds and original references. Design recovery for restart and reconnection. | In airplane mode, answer from the last verified record or say unknown. No offline spending, background debit or automatic retry on reconnect. |
| 15 · Risk | Fixed demo limits and a global pause only. | Add user limits below issuer caps, rapid-repeat checks, first-time recipient review, per-device freeze and alerts. | The stricter cap wins. Simultaneous checkouts cannot exceed it. Risk escalation opens a fresh approved phone flow or stops. |
| 16 · Hardware | Browser camera, audio and clicks have been simulated. | Connect real SDK events. Keep capture brief on glasses. Run decoding fallback, speech, policy and journal on the phone. | Measure first scan, retries, speech, provider lookup, click, receipt, memory and battery on hardware. Compare against phone checkout in the same conditions. |
| 17 · Product | The phone-in-bag problem is a founder observation. Payment frequency and merchant eligibility are unknown. | Observe riders, shop visitors and event queues. Count all attempts, including personal QRs and low light. | Report eligible attempts, completion without reaching for the phone, time saved, trust and repeat use. Do not present projected adoption as interviews. |
| 18 · Quality | Local tests cannot establish field safety or economics. | Monitor wrong-recipient reports, disputed duplicates, unresolved payments, false blocks, scan failures and support costs. | Freeze affected writes on a wrong debit, false success or privacy incident. Convert every confirmed failure into a redacted regression before resuming. |

### Add agent skills after payment safety

| ID and owner | Gap today | Build next | Proof of completion |
|---|---|---|---|
| 19 · Budget | The app computes current spending room. A conversation budget is informational. | **Protect my ride home.** Allow the wearer to reserve an amount for a purpose. Explain which limit binds before shopping. | A chosen reserve prevents a purchase that would consume it. Lifting the reserve requires explicit approval. |
| 20 · Shopping | One reference photo, two demo products and illustrative offers. | Ask “When do you need it?” Compare exact pack, delivered total, stock and ETA at a verified store. Offer similar items only with permission. | If ten-minute delivery is requested and unavailable, ask before widening. A search listing alone never becomes an order. |
| 21 · Checkout | Seller quotes, dispatch and returns have no real connection. | Refresh a trusted, expiring quote and match the merchant before approval. Monitor both order and payment status. | A changed price, quantity, address, ETA or seller needs fresh consent. A failed order after debit goes to recovery, never a second attempt. |
| 22 · Insights | Consumers can ask basic balance and receipt questions. | “What did I spend at the event?” and “Did this shop refund me?” Use consented ledger facts, with an option to forget conversational context. | Totals distinguish final debits, holds and settled refunds. No invented recipient confirmation or unverified savings. |

## 05 · What the agent may do

**Glasses** capture one frame after a deliberate press, speak a short result, accept repeat or cancel, then return to idle. A second deliberate press after readback requests approval. A double press gives details. This describes the intended SDK behaviour. The working surface is a local web app.

**Phone** should own heavier image processing, local speech, encrypted records and the connection to the wallet service. **Wallet service** decides if a write is allowed. **Partner** verifies live identity, payment authority and outcome. **Agent** can propose, explain and check status. It cannot grant itself authority to pay, top up, refund, order or change limits.

| Moment | Short voice example | Independent decision |
|---|---|---|
| Verified reusable merchant code | “Station Café. How much?” | Require one precise amount. Use the provider name in a live flow. |
| Verified bill or final spoken amount | “Station Café. ₹85. Click to confirm.” | Arm after readback. Bind merchant, amount and expiry. Recheck funds before writing. |
| The wearer says “repeat” | “Station Café. ₹85.” | Repeat without extending approval or creating a new transaction. |
| Driver disputes a payment offline | “₹160 pending. Don’t pay again.” | Read the encrypted journal. Keep unknown, debited and confirmed separate. Recheck the original reference on reconnect. |
| Same payment just appeared | “₹85 just paid here. Check receipt?” | Proposed warning. Require a deliberate new purchase if the first one succeeded. |
| ₹263 balance, ₹287 spent today | “₹13 available today.” | Minimum of ₹263 balance, ₹200 single cap and ₹13 remaining daily allowance. Offline or unresolved means no new spend. |
| Both speed and cost matter | “₹77 in 45 minutes, or ₹80 in eight?” | Illustrative prices only. If ASAP means ten minutes, exclude the slower offer. The choice starts review. |

**Payment state model for the partner build**

1. **Scan → classify.** Release the camera. Block links and unsupported actions. Keep shopping separate.
2. **Resolve → quote.** Check merchant, bill and amount. Stop on ambiguity. While checking eligibility, the agent can ask for a missing amount without creating a debit.
3. **Review → approve.** Speak trusted name and total. Revoke on correction, new scan or timeout. Obtain the required partner approval.
4. **Record pending → submit once.** Allocate one reference, reserve spendable funds and persist the attempt. After an uncertain result, query the same reference.
5. **Confirm, fail or reconcile.** Only a verified outcome closes the attempt. A local debit cannot prove merchant receipt. A confirmed reversal is a separate linked entry.

## 06 · Evidence and release decision

| Test | Outcome | Interpretation |
|---|---|---|
| Supplied screenshot, network blocked during input | 12/12 including 5/5 reads | Median 61.36 ms from file input to preview. Range 59.08–94.89 ms. Test amount ₹10.25. No outgoing request or balance change. |
| Expanded local tests before the fix | 47/48, including 226/234 regressions | Seven new refusal explanations were missing. One group of misleading claims could reach the unverified preview. |
| Updated local tests | 48/48, including 234/234 regressions | 15 dedicated QR policy tests. Only defined, synthetic inputs exercised. |
| One command with 100 synthetic fares | 692/692, including 234/234 regressions | No blockers. The regression suite is included in the result. Counts overlap and must not be added. |
| Desktop Chrome with synthetic camera and virtual passkey | 50/50, zero external requests | Nine new generated refusal cases. Simulated camera preview 332 ms in this run. No real biometric or phone timing. |
| Fresh local ledger checks | 3/3 observed transitions | ₹500 → ₹415 on a fresh ₹85 approval → ₹415 on replay → ₹330 on a distinct new approval. This motivates the recent-payment warning. |
| Existing HTTP ledger stress trace | 1,640 requests across 88 simulated wallets, zero recorded ledger violations | Local SQLite only. No live issuer, glasses, device battery or production throughput claim. |

**Performance limits.** The suite requires 100% pass, zero blockers and zero external requests. Local acceptance steps have a 500 ms ceiling, with 30 seconds for the run. Browser checks allow 8 seconds each, 5 seconds for camera preview and 60 seconds overall. The separate screenshot check allows 3 seconds per step. Observed JS heap changes over the five screenshot reads ranged from +0.08 to +6.09 MiB. Garbage collection affects these snapshots. They exclude native camera buffers, full process memory and device power. The offline runs used ₹0 in variable API calls. No live Gemini or payment cost was measured.

**Launch judgment.** Demonstrate the bounded wallet now. Withhold real spending until the issuer path, authentication, reconciliation, privacy controls and hardware tests are proven. A wrong debit, duplicate debit, false success or disclosure blocks release. A confusing refusal is major. Minor wording issues can ship behind the same safety checks.

**Judge-facing measurement.** Compare phone and glasses on the same real-world tasks. Report the fraction of all attempts that complete correctly without reaching for the phone, the share of codes that are eligible, median and slowest-decile time, and disputed payments. Track incremental contribution from verified purchases and retention less issuer, inference, support, fraud and fulfilment costs. Payment volume alone is not revenue. Cost per successful task must include failed attempts. No production margin or L5 score is established.

## 07 · Reframed build brief

> Build a prepaid-first wallet for someone whose phone is in their bag. The agent can identify an eligible payment, ask for missing details, explain the available balance, and recover the original receipt. A separate service must verify the recipient, bind one approval to the exact total and submit once. Every unknown, changed or ambiguous fact pauses spending. Shopping can recommend what fits a verified budget and deadline. Only the wearer can approve a specific purchase. Measure success by correct, confirmed transactions completed without reaching for the phone.

### Eight terms that change the build

| Term | Plain meaning in this product | What to ask engineering for |
|---|---|---|
| 1 · [Prepaid payment instrument](https://rbi.org.in/scripts/BS_ViewMasDirections.aspx?id=12156) | A regulated way to spend previously loaded value. | Prove wallet-only funding with a participating issuer. |
| 2 · [Payee verification](https://paytm.com/support/upi/how-to-verify-upi-id-before-sending-money-paytm) | Check the registered recipient before a user pays. | Return the trusted name separately from the label on the code. |
| 3 · [Person-to-merchant payment](https://www.npci.org.in/uploads/UPI_OC_No_201_B_FY_2025_26_Addendum_to_NPCI_UPI_2024_25_OC_201_Introduction_of_Io_T_devices_software_on_UPI_Circle_09ec83c893.pdf) | A payment to an eligible merchant, abbreviated P2M. | Prove destination type and device eligibility separately. |
| 4 · [Dynamic QR](https://www.paytmpayments.com/docs/dynamic-qr-code-payments/) | An order-specific code can carry the amount due. | Resolve bill ID, merchant, amount, expiry and paid status. |
| 5 · [Transaction authorisation](https://cheatsheetseries.owasp.org/cheatsheets/Transaction_Authorization_Cheat_Sheet.html) | Approval belongs to one defined operation. | Invalidate the approval if a critical field changes. |
| 6 · [Idempotency](https://docs.stripe.com/api/idempotent_requests) | Processing the same request again must not move money twice. | Give each payment one durable key and test retries after a lost reply. |
| 7 · [Transaction status](https://www.paytmpayments.com/docs/api/v3/transaction-status-api/) | Check what happened to an existing order by its reference. | Obtain the equivalent payer-side lookup and reconcile uncertain results. |
| 8 · [Allowlist](https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html) | Define the few operations the wallet understands and refuse everything else. | Make unknown inputs inert even if they look official. |

**Two useful engineering parallels.** Sign-in systems teach us to separate proving who is present from authorising a particular transaction. A successful unlock alone cannot grant unrestricted spending. Reliable APIs teach us to reuse a request key after a lost response. That key cannot detect an accidental second purchase made with a new ID, which is why the agent needs a recent-payment warning.

**Local evidence map.** Scanner and routing live in `public/senses.js`, `public/upi.js` and `public/router.js`. The spend and write checks live in `public/spend.js`, `web.mjs`, `invoice.mjs` and `server.mjs`. See `public/journal.js` and `public/context.js` for offline history, `bank-port.mjs` for the disabled connector, and `qr-guard.test.mjs` plus `browser-eval.mjs` for the new cases. Run `node run.mjs evidence/100-fares.json` from the source folder with Node 22.22 or later and Chrome. The real screenshot is excluded from the build.

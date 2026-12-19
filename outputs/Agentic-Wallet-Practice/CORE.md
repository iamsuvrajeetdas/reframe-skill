# Agentic Wallet · Core release

**Demo with test credits. Real bank connections and external QR payments are disabled.** A browser passkey, fictional bank link and local transaction do not establish a bank mandate. No one should enter a bank account, PIN, UPI credentials or OTP into this build.

## What happens to a fare

1. Request a payment by voice or text, or scan first. The browser checks a single QR locally. A web address stays closed. External UPI codes only show a masked preview. A test merchant must resolve from the directory.
2. A fixed test invoice supplies its total. For an open test fare, give the missing amount. Review ₹160 and the payee, correct, repeat or cancel. Manual payments require Send and a transaction-specific passkey. A matching pre-approved demo fare can use auto-pay instead.
3. The local service checks spending limits, prior postings, expiry, invoice and the owner. It records one debit and one equal merchant credit in a single SQLite transaction.
4. After a lost response, query the same reference. A fresh same-amount purchase within two minutes gets a warning. An unlocked browser can read a prior receipt and save an open-fare draft while offline. Reconnecting never authorises a payment.
5. A local operator can check the demo merchant's credit with the receipt reference from the test payment. For example, run `node merchant-check.mjs auto-01 RECEIPT_UUID`. Replace the last argument with the displayed reference. The checker returns the amount only when the merchant, transfer, postings and balances agree. A wrong merchant, uncertain record or legacy entry is unverified. It checks the same local ledger from a separate read-only connection. It cannot prove bank settlement.

## Auto-pay

The default is off. Grant permission with a passkey for one test merchant, a cumulative allowance of up to ₹200 and at most five minutes within this unlocked session. The normal ₹300 daily spend cap, wallet funds and operator pause still apply. Linking or topping up a bank, shopping, unknown QRs and resuming an offline draft cannot use an automatic debit. The setup does not reserve money or trigger automatic funding.

The web service keeps a private session nonce. A local QR order receives a reference bound to the latest permission. SQLite checks the recipient, expiry, five-second delay, available allowance and duplicate window again under the same write lock used to debit. Failed posting rolls back the allowance. Only a matching posting pair confirms a receipt. Uncertain outcomes recheck the original reference. An interrupted voice session or hidden tab stops the browser countdown. This prototype assumes a trusted browser and local operator.

Run `node --test autopay.test.mjs` for ledger checks or `node autopay-eval.mjs` for the [browser trace](evidence/autopay.json). Chrome uses a virtual passkey, synthetic QR images and simulated speech, with outbound requests blocked.

## Local bank and offline QR

1. In **Add credits**, choose **Link test bank**. The link lasts 24 hours. Linking moves nothing. An older demo link may need to be unlinked and linked again to bind the new source.
2. Add a small amount such as ₹61 with a separate passkey. Vision Test Bank and the wallet keep separate books inside one SQLite transaction. A failed posting rolls both back. Replay looks up the original transfer. Paused, frozen, unlinked, expired or changed sources cannot load funds. Only test credits exist.
3. Enable **Demo lab → Local QR payments**. A local connection to the wallet service must still work. Static Ramesh Auto fares and the ₹85 Station Café example use the same passkey, ₹200 purchase limit, ₹300 daily cap and merchant ledger as normal. Bank changes, shopping and server-issued invoices are blocked in this mode. Gemini is outside this path.
4. Enable **Disconnect wallet** to simulate losing even the local service. The unlocked browser retains its last confirmed balance and can save an open fare. The wearer must reconnect and approve a fresh review. Never interpret a draft, a pending reply or an external UPI preview as paid.
5. To test a lost response, turn on **Lose next payment reply**, approve one small payment and select **Check status**. The original reference resolves the result. A second send is unnecessary.

Run `node offline-eval.mjs` and `node --test local-bank.test.mjs`. The browser test uses a virtual passkey and a synthetic camera image. It simulates internet loss with a loopback-only network policy and separately disables all browser networking twice. It gives no evidence of a physical phone, fully disconnected settlement or an external bank.

## Scanning and memory

Aiming lasts up to 30 seconds after video starts. A spoken amount has its own 30-second lifetime. Retrying clears the previous amount. The camera closes on success, cancellation, timeout or a hidden tab. The scanner requests a maximum 960 × 960 camera stream and checks at most five frames per second. Work drops as the wearer keeps aiming. No camera audio or continuous cloud stream is requested. For still pictures use PNG, JPEG or WebP. The size guard reads up to 128 KiB of headers and caps working dimensions before image processing. The browser may still allocate native image buffers.

The generated tests vary module size, rotation, mild blur, contrast, transparency and multiple visible codes. They also include non-payment codes, ambiguous totals and fixed/open UPI examples. The test addresses imitate common handle formats. They do not demonstrate approval by a payments provider. [Google's scanning guidance](https://developers.google.com/ml-kit/vision/barcode-scanning/android) informs the image conditions. This prototype runs jsQR in the browser. For genuine settlement match a provider transaction, recipient and amount through an authorised payment service. See [Google Pay payment response checks](https://developers.google.com/pay/india/api/web/googlepay-response) and [provider reconciliation](https://developers.google.com/pay/india/api/otherapis/omnichannel/get-transaction-details).

## Release evidence

| Gate | Latest local result | Evidence |
| --- | --- | --- |
| Wallet logic | 692/692 including 386 unit and regression tests | [100 fares](evidence/wallet-100.json) |
| Auto-pay | 19/19. Two automatic debits, one lost reply, no change to bank balance | [Auto-pay trace](evidence/autopay.json) |
| Browser payment | 79/79 including late QR arrival, camera release and the product search handoff | [Browser trace](evidence/wallet-browser.json) |
| Optical | 127/127, median 7.7 ms and p95 27.6 ms for generated files | [Initial failures](evidence/qr-optical-before.json) and [final](evidence/qr-optical.json) |
| One actual Paytm screenshot | 5 reads of the same image, median 155.77 ms, 12/12 assertions. No requests after setup | [Redacted trace](evidence/paytm-readonly.json) |
| Offline recovery | 24/24. Complete disconnection saves a draft. Local QR mode settles two demo fares. A ₹61 test top-up and a lost ₹5 response reconcile once | [Offline trace](evidence/offline-wallet.json) |
| Photo search | 7/7 on Mac. Separate generated label plus a catalogue photo through a demo receipt. No live seller or phone. | [Photo trace](evidence/photo.json) |
| Failure monitoring | On-demand check for unique debits, overdue loads, a paused wallet or inconsistent ledger | [Response procedure](MONITOR.md) |
| Language | 871/871 synthetic transcript checks. No real microphone claim | [Voice trace](evidence/voice.json) |

A wrong debit, duplicate, false success or privacy leak stops the pilot. A demo success is no evidence of external settlement. The remaining gates include a physical phone, noisy live speech, battery and memory measurements, a supervised phone-in-bag study, and issuer integration. Production launch is blocked. No live model or payment provider is required to run this build.

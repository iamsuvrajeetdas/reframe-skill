# Agentic Wallet · Core release

**Demo with test credits. Real bank connections and external QR payments are disabled.** A browser passkey, fictional bank link and local transaction do not establish a bank mandate. No one should enter a bank account, PIN, UPI credentials or OTP into this build.

## What happens to a fare

1. Request a payment by voice or text, or scan first. The browser checks a single QR locally. A web address stays closed. External UPI codes only show a masked preview. A test merchant must resolve from the directory.
2. A fixed test invoice supplies its total. For an open test fare, give the missing amount. Review ₹160 and the payee, correct, repeat or cancel. Only Send and a transaction-specific passkey can release a payment.
3. The local service checks spending limits, prior postings, expiry, invoice and the owner. It records one debit and one equal merchant credit in a single SQLite transaction.
4. After a lost response, query the same reference. A fresh same-amount purchase within two minutes gets a warning. An unlocked browser can read a prior receipt and save an open-fare draft while offline. Reconnecting never authorises a payment.
5. A local operator can check the demo merchant's credit with the receipt reference from the test payment. For example, run `node merchant-check.mjs auto-01 RECEIPT_UUID`. Replace the last argument with the displayed reference. The checker returns the amount only when the merchant, transfer, postings and balances agree. A wrong merchant, uncertain record or legacy entry is unverified. It checks the same local ledger from a separate read-only connection. It cannot prove bank settlement.

## Scanning and memory

Aiming lasts up to 30 seconds after video starts. A spoken amount has its own 30-second lifetime. Retrying clears the previous amount. The camera closes on success, cancellation, timeout or a hidden tab. The scanner requests a maximum 960 × 960 camera stream and checks at most five frames per second. Work drops as the wearer keeps aiming. No camera audio or continuous cloud stream is requested. For still pictures use PNG, JPEG or WebP. The size guard reads up to 128 KiB of headers and caps working dimensions before image processing. The browser may still allocate native image buffers.

The generated tests vary module size, rotation, mild blur, contrast, transparency and multiple visible codes. They also include non-payment codes, ambiguous totals and fixed/open UPI examples. The test addresses imitate common handle formats. They do not demonstrate approval by a payments provider. [Google's scanning guidance](https://developers.google.com/ml-kit/vision/barcode-scanning/android) informs the image conditions. This prototype runs jsQR in the browser. For genuine settlement match a provider transaction, recipient and amount through an authorised payment service. See [Google Pay payment response checks](https://developers.google.com/pay/india/api/web/googlepay-response) and [provider reconciliation](https://developers.google.com/pay/india/api/otherapis/omnichannel/get-transaction-details).

## Release evidence

| Gate | Latest local result | Evidence |
| --- | --- | --- |
| Wallet logic | 692/692 including 342 unit and regression tests | [100 fares](evidence/wallet-100.json) |
| Browser payment | 71/71 including late QR arrival and passkey-bound test account linking | [Browser trace](evidence/wallet-browser.json) |
| Optical | 127/127, median 7.0 ms and p95 26.7 ms for generated files | [Initial failures](evidence/qr-optical-before.json) and [final](evidence/qr-optical.json) |
| One actual Paytm screenshot | 5 reads of the same image, median 155.77 ms, 12/12 assertions. No requests after setup | [Redacted trace](evidence/paytm-readonly.json) |
| Offline recovery | 13/13. Two real desktop browser network disconnects. ₹500 remained unchanged until fresh approval, then ₹340 and one ₹160 test merchant credit | [Offline trace](evidence/offline-wallet.json) |
| Failure monitoring | On-demand check for unique debits, overdue loads, a paused wallet or inconsistent ledger | [Response procedure](MONITOR.md) |
| Language | 871/871 synthetic transcript checks. No real microphone claim | [Voice trace](evidence/voice.json) |

A wrong debit, duplicate, false success or privacy leak stops the pilot. A demo success is no evidence of external settlement. The remaining gates include a physical phone, noisy live speech, battery and memory measurements, a supervised phone-in-bag study, and issuer integration. Production launch is blocked. No live model or payment provider is required to run this build.

# B Pay • What should happen inside the glasses?

**A click starts one capture. A QR can propose a recipient. Only an intentional action can start shopping. Nothing in a photograph can authorise a debit.**

Three separate engineering problems hide inside “check what I'm looking at.”

| Problem | Diagnostic question | Where it belongs |
|---|---|---|
| Barcode decoding | Can a frame be decoded into a QR payload? | Device with camera access |
| Intent routing | Should this frame be used to pay, search, remember, or do nothing? | Tiny policy using the user's action and decoder result |
| Image classification | What product is in this photo? | Gemini after consent, or a future validated on-device classifier |

Prioritise routing. Silence and an unreadable payment sticker both produce no QR. Neither means the wearer wanted to shop. A single check before data leaves the device makes the difference.

## Decision contract

- Idle or expired capture → no processing. Open the camera only on a deliberate user action.
- One supported demo QR → extract the merchant identifier and optional paise. Stop the camera. Continue with amount review or an offline draft. No Gemini.
- Multiple detections → ask the wearer to isolate one code. Foreign QR, arbitrary URL or QR in shopping mode → stop. Never open a URL.
- No QR in payment mode → retry locally within the capture window. No QR and no intent → ask “Pay, remember or search?” No default upload.
- Explicit remember intent → return a local-only directive. Persistent storage of arbitrary photos is not implemented.
- Explicit shopping intent plus connectivity plus per-image consent → prepare a resized JPEG. Offline or no consent → no cloud request.

The 1,098-byte portable function in public/router.js takes events as input. It does not contain the QR decoder, runtime or camera driver. The phone uses public/senses.js plus jsQR for payment scans. public/capture.js is a headless adapter for a supplied Blob. Its shopping branch returns bytes to a caller, never sends them itself. The image check is best effort. A blurred code or private detail can evade detection. Only send a user-reviewed product crop. Never use screen captures of a payment app.

**Glasses deployment is unverified.** If the SDK allows a custom decoder and button callbacks, send the phone only a short-lived action, session ID, merchant ID and amount on the QR path. If access is limited to photo import, run the check on the companion. Do not assume a Bluetooth connection allows custom firmware or streaming.

## Agentic shopping from the backend

1. Use an explicit product request. The CLI limits input to 1 MiB. The Node backend accepts JPEG or PNG, limits decoded size, normalises orientation, strips metadata through re-encoding and checks for a QR. It keeps no photo row in SQLite.
2. With live mode enabled, the first Gemini request sends the photo and a constrained classification instruction. The only accepted labels are cable, milk, bag and unknown. Unknown stops. The second request starts fresh with a fixed category prompt and Google Search. No image, payment details, user budget, raw utterance or previous model prose is copied into that search.
3. The discovery response carries source links and usage. The test merchant independently supplies orderable products, including delivery. Search links are not merchant offers. This version can find category alternatives, not exact visual lookalikes, product-page prices or live inventory.
4. Store only the product category, mode and a wallet-scoped reference for later queries. Limit to 12 references per wallet, valid 24 hours. Expired references are logically unavailable. Cleanup on new searches is opportunistic. Recall with a lower budget without re-uploading the photo.
5. A server-generated order binds one SKU, total, expiry and transaction ID. “Cheaper” can filter offers, never approve one. Review the seller, item, delivery and total. Approval expires after 15 seconds. A changed SKU, stale amount, sold-out item or changed price stops checkout.
6. Confirm with the exact order ID, SKU, amount, merchant, approval token and explicit approval flag. A single SQLite transaction checks stock, balance and daily cap, reserves stock and posts the payment. Duplicate requests return the original result. Status recovery uses the original ID.
7. The phone's private wallet questions use structured memory in encrypted IndexedDB. The separate backend ask endpoint uses SQLite for local test fixtures. They share the same rules, not a synchronised transcript. Trip and budget expire logically at the India day boundary. Forget clears context and shopping references. Payment history remains. Only recent activity is sent to the phone, with daily totals across all receipts for today and yesterday.

## Engineering reference, ranked by impact

| Term and example | Meaning in this build | Instruction for an engineer |
|---|---|---|
| 1. [Barcode scanning](https://developers.google.com/ml-kit/vision/barcode-scanning/android) | Reads the QR locally on the payment path. | Restrict scanning to QR and reject unknown formats. |
| 2. [Offline-first architecture](https://developer.android.com/topic/architecture/data-layer/offline-first) | The wearer can query local records through a network outage. | Persist the pending ID before sending, and reconcile before any retry. |
| 3. [Idempotency](https://docs.stripe.com/api/idempotent_requests) | Multiple confirmations of one order have one financial effect. | Reuse the same transaction ID after a lost reply. |
| 4. [Backpressure](https://developer.android.com/media/camera/camerax/analyze) | A slow decoder should not accumulate stale frames. | Analyse one current frame at a time and drop obsolete ones. |
| 5. [Image classification](https://developers.google.com/mediapipe/solutions/vision/image_classifier) | The shopping path labels a product category. | Stop on unknown. Never interpret a label as approval. |
| 6. [Inline image data](https://ai.google.dev/gemini-api/docs/image-understanding) | The selected crop travels inside the model request. | Resize once and exclude camera metadata and conversation history. |
| 7. [Grounding with Google Search](https://ai.google.dev/gemini-api/docs/google-search) | The discovery step obtains web evidence. | Require citations and keep checkout prices merchant-owned. |
| 8. [Bluetooth Low Energy](https://developer.android.com/develop/connectivity/bluetooth/ble/ble-overview) | A possible channel for short control messages. | Verify an exposed device service before depending on button events. |

Two adjacent fields help. Camera pipelines use backpressure to discard stale images, but an already submitted payment must survive until resolution. Payment systems use idempotency to survive retries, but deduplication cannot tell whether the user intended to buy. The router and fresh approval address that separate problem.

## Test evidence

See results.json for measured server memory, request distributions and scenario-level invariants. tests.tap holds the unit and integration results. The benchmark includes a process restart, real local HTTP and SQLite, mocked Gemini transport, generated images, no live bank, and no physical glasses. The 8 ms and 12 ms delays are artificial. The run is a burst test, not proof of sustained capacity, battery life, memory leak freedom or a cloud service-level guarantee.

## Reframed build request

Implement an event-driven companion for B glasses. Start one bounded capture on request. Decode payment QR codes locally, ask on ambiguity and keep wallet questions offline. Send only a specifically approved product crop for discovery. Save a short-lived reference for follow-up requests. Keep search separate from pricing and require a fresh, order-specific approval for a single wallet debit. Move only the routing policy to the glasses if device support is demonstrated.

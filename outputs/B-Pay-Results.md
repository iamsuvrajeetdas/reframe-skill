# B Pay | Live AWS image test and wallet verification

**One live run took 2.954 seconds from click to test receipt.** Amazon Nova Lite identified “Amul Taaza Homogenised Toned Milk, 1 L” from pixels. The prompt supplied no brand, category or alternative. A local search of two saved product listings found a ₹13 difference. The automated second click approved a ₹64 test debit. SQLite returned one receipt and a balance of ₹436 from ₹500. No real order or money transfer occurred.

## What actually ran

A Chromium test at phone viewport size preloaded a [public product photo](https://www.bbassets.com/media/uploads/p/l/306926_4-amul-homogenised-toned-milk.jpg). A simulated capture click triggered QR exclusion and JPEG conversion. The backend checked for QR codes again and stripped metadata. It sent a 39,858-byte JPEG and neutral transcription prompt to Amazon Bedrock in us-east-1. One call to amazon.nova-lite-v1:0 used 1,366 input and 15 output tokens. Billing was not independently verified.

The app checked the returned label against the reviewed source. The two saved BigBasket listings were [Amul Taaza 1 L for ₹77](https://www.bigbasket.com/pd/306926/amul-homogenised-toned-milk-1-l-carton/) and [Nandini GoodLife 1 L for ₹64](https://www.bigbasket.com/pd/100285703/nandini-goodlife-toned-milk-1-l-carton/). The test requires a cheaper, different SKU with a matching catalogue record. These listings may reflect different times or locations. Actual delivery, stock, address and current price were unverified. Direct price refresh returned HTTP 403. Delivery in the demo is zero.

**Gemini status.** An earlier separate Gemini web query using the public link suggested Nandini. It could not inspect the photo. The backend Gemini run stopped before upload because an API key was unavailable. No event Vertex project was confirmed. The live test below used AWS for vision and made zero Google searches. The recorded values cannot establish Gemini latency or open-web shopping quality.

## Where time and memory went

Browser wall time includes the server work on the same row. Changes in JavaScript heap are signed and measured in KiB. Node RSS is sampled peak resident memory in MiB for that stage. One live observation cannot establish percentiles.

| Step | Browser ms | Browser heap Δ | Node ms | Node heap Δ | Node peak RSS |
|---|---:|---:|---:|---:|---:|
| Capture click, QR check and JPEG | 44.3 | +2,805.6 | — | — | — |
| Identify, including four rows below | 2,848.1 | +83.4 | 2,843.198 | −2,361.2 | 104.03 |
| ↳ Decode and resize | — | — | 8.673 | +37.6 | 89.39 |
| ↳ Check again for QR | — | — | 36.153 | +4,513.2 | 103.00 |
| ↳ Strip metadata and encode | — | — | 3.194 | −7,849.9 | 103.83 |
| ↳ AWS call including CLI and network | — | — | 2,790.966 | +714.2 | 104.03 |
| Compare saved offers | 1.7 | +6.9 | 0.729 | +29.0 | 102.25 |
| Create review | 1.2 | +7.9 | 0.391 | +17.4 | 102.30 |
| Approve and commit | 6.3 | +22.8 | 0.529 | +17.9 | 102.41 |
| Reconcile receipt | 0.9 | +9.4 | 0.173 | +11.5 | 102.44 |

The test driver took 49.5 ms between review and the second click. No human decision time is estimated. Subtracting that delay gives 2,904.1 ms. AWS reported 466 ms of service latency. About 2,325 ms of the AWS call was outside that service metric, including CLI startup, authentication and transport. The separate AWS CLI process peaked at 83.22 MiB. These process peaks need not coincide. The next experiment should measure a reused SDK client and a warm connection against this same input.

Heap drops can reflect garbage collection. RSS sampling every 4 ms plus stage boundaries may miss brief spikes. Browser heap omits native image buffers. No AWS host memory, glasses, camera startup, Bluetooth, phone thermals or battery readings were available. Keep capture user-triggered, stop after one frame, and keep cloud calls out of QR payment.

## Offline recognition control

Twelve local trials used the same image, a 48-pixel thumbnail reference and the same test prices. The full median was **117.0 ms** including a median 39.55 ms driver delay. The median after subtracting each run's delay was 79.05 ms. All twelve debited ₹64 once on fresh wallets. The matcher only demonstrates recompression tolerance for this reference composition. It rejected mirrored, obscured and hue-shifted variants. An early run failed because JPEG conversion flattened a transparent PNG onto black. Matching both backgrounds to white corrected it.

| Browser stage | Median ms | Median heap Δ KiB |
|---|---:|---:|
| Capture and route | 31.90 | +2,139.0 |
| Identify | 28.05 | +59.6 |
| Compare | 1.00 | +6.7 |
| Checkout | 0.90 | +7.1 |
| Approve | 16.10 | +14.1 |
| Receipt | 0.90 | +7.8 |

Local thumbnail lookup alone took 1.824 ms median. The server QR check took 18.551 ms median. This control uses local HTTP and online test-wallet settlement. A genuine connectivity outage permits balance reads and drafts only.

## Wallet and memory stress

- 40 automated tests passed. The separate browser suite previously passed seven scenarios with simulated speech and camera input.
- 3,773 local business requests in a burst run. Gemini was mocked with 8 ms and 12 ms synthetic delays. The ledger subset comprised 1,640 requests across 88 test wallets, up to 48 simultaneous requests, 1,624 state checks and zero invariant violations. Sixteen replies were deliberately discarded. Ledger request latency was 2.64 ms median, 6.14 ms p95 and 10.49 ms p99.
- 320 approval requests for 40 test orders resulted in 40 unique debits. All 40 balances and 64 separate conversation budgets survived restart. The test checked 1,024 budget lookups in batches of 64.
- 250 one-paise payments yielded a correct ₹2.50 total while returning just the latest 100. Node RSS went from 87.3 MiB to a measured peak of 140.1 MiB during the burst. This short run cannot establish long-term leak behavior.

The bundle includes aws-profile.json, control-profile.json, results.json and tests.tap. The saved traces contain no image bytes or cloud credentials.

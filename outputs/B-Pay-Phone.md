# B Pay | Find this product or suggest a substitute

## Two-minute demo

1. Open **Find a product & compare prices** in the wallet. Choose **Try Amul 1 L** or import the reviewed public carton image. Pick **Speak** for a supported local speech pack, or type in the instruction field.
2. Ask “Find this product at the lowest price across different platforms.” Select **Compare saved prices** after typing. Only Amul Taaza 1 L cartons qualify. The two saved item prices are ₹77 and ₹80.
3. Ask “Find something similar under seventy rupees.” The product stays selected. Now a different brand qualifies. Nandini GoodLife 1 L at ₹64 fits the cap. Try “similar under ₹64” to check that equality is excluded.
4. Choose **Review with demo credits**. Check the item, selected platform and demo total. Cancel to keep the full balance, or approve once to spend ₹64 in demo credits. A fresh ₹500 wallet ends with ₹436. Offline mode permits comparison and blocks review.
5. For another product enter a brand, model, variant and pack size. Choose **Google Shopping** and open the resulting search link. The browser hands off the query and does not read Google's results. **Search via Gemini** is a separate optional integration.

## What runs where

| Location | Responsibilities | Current evidence |
|---|---|---|
| Glasses | One button event, short capture, optional QR decode, audio feedback and explicit approval | The portable router accepts decoded codes. The browser simulates hardware. No B glasses SDK or button connection has been verified. |
| Companion | QR scan fallback, speech parsing, image normalization, local thumbnail matching, mode selection, price caps, sorting, offline reads, approval and pending journal | Tested in Chromium at 390 × 844 with simulated speech. Physical phone battery and latency are unmeasured. |
| Server | Independently recheck the selected listing, approval expiry, stock, wallet limits and transaction ID. Keep credentials private. | Local SQLite test credits only. The phone never dictates the debit amount. |
| Optional Gemini service | Identify an otherwise unknown product from a separately approved photo, then search from the reviewed product name and exact or similar mode | Mocked provider tests only. No live Gemini call in this build. No image, audio, wallet ID or balance in the search request. |

The camera scan stops on completion or after five seconds. Product capture processes one still. The phone discards image bytes on close. The reviewed image descriptor matches a single catalogue composition and cannot identify arbitrary physical products. Recognition of other photos requires explicit upload or manual entry. The [Chrome Prompt API requirements](https://developer.chrome.com/docs/ai/prompt-api) exclude mobile Chrome from foundation-model support. This browser companion cannot claim native Gemini Nano execution on a phone.

## Evidence and limitations

Saved shelf-price examples come from [Amul on BigBasket](https://www.bigbasket.com/pd/306926/amul-homogenised-toned-milk-1-l-carton/), [Amul on Zepto](https://www.zepto.com/pn/unknown28mar/pvid/84eae511-5edb-4a22-875e-5aa94976c2d6), [Nandini on BigBasket](https://www.bigbasket.com/pd/100285703/nandini-goodlife-toned-milk-1-l-carton/) and [Nandini on Zepto](https://www.zepto.com/pn/Nandini-Goodlife-Toned-Milk-UHT-Tetra-Pack-Brick/pvid/b76a82b8-8c7d-4b3a-aa17-754fa3bfc0d4). The two stores may differ by location or time. No real delivered total, local stock, discounts or ETA was verified. Zero fees apply only to the simulated shop. Only the two one-litre carton products have saved comparison data. The narrow instruction parser supports exact or similar, cheaper alternatives and simple rupee limits. Use a separate product field. Complex requirements need manual checking.

The optional [Gemini Google Search](https://ai.google.dev/gemini-api/docs/google-search) adapter requests several retailers. It accepts only complete cited price lines for supported merchant domains. Results can be empty or cover only one merchant. The phone filters by match mode, model tokens and budget and sorts the listed prices. Text similarity and citations cannot prove product identity. Results are research links with no purchase authority. Never claim a market-wide minimum. Real checkout would need a trusted live offer, fees and stock validation plus a fresh approval.

## Run and verify

Run npm ci on Node 22.22 or newer, then PORT=4192 npm start. Open http://127.0.0.1:4192 on the host. A development Android phone can use adb reverse tcp:4192 tcp:4192 with authorized USB debugging. Use a fresh browser profile for the tests. The optional Gemini path is disabled by default. Only after billing authorization, set GEMINI_API_KEY privately in the server environment and start with BPAY_PHONE_SEARCH=1. The market endpoint is restricted to local HTTP origins. Use GEMINI_MODEL for a supported search-capable model. No keys belong in client code.

Run npm test, then python3 shopping-smoke.py and URL=http://127.0.0.1:4192 python3 smoke.py with Playwright and Chromium. Set CARTON_REFERENCE to the original PNG to exercise the local file matcher. This revision passed 46 automated tests and both browser suites, including a QR submitted as a product photo, a cancelled purchase, exact and substitute searches, offline behaviour, single debit, spoken fare correction, lost response and reconciliation. The previous AWS timing in RESULTS.md measures a separate single-photo experiment.

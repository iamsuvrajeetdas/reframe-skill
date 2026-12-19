# Agentic Wallet · Independent wallet for hands-busy payments

**Quick demo without a personal passkey** — On a Mac with Google Chrome, Node 22.22+ and npm, double-click **Start Practice.command** in the extracted folder. Or run `npm ci && npm run practice`. Use the new Practice window and try **UPI Circle → Link test glasses → Station Café → Pay ₹85**. The browser uses a virtual authenticator only in an isolated test profile with a fresh ₹500 wallet. Closing the practice window discards that session. No personal or saved wallet is opened.

[Try the UPI Circle simulation](CIRCLE.md) · Link test glasses, pay a demo merchant and revoke access. No real money moves.

**Pay the right person once. Know what is left. Find what fits.** Agentic Wallet is a local, prefunded demo wallet. A passenger at the end of an auto ride, a shopper carrying bags and a visitor at a busy event have the same question after a payment interruption. Did this payment go through?

The backend owns the balance, bill, spending checks, receipts and payment history. The agent can propose a payment and explain the evidence. Shopping is optional and can only use the wallet’s remaining allowance. See [the build prompt and use cases](REFRAME.md).

**Release decision — test credits only.** The working target is a local web app. The browser tests use a virtual passkey. Agentic Wallet is independent of Razorpay, PayPal and PayU. No bank, regulated balance, production merchant, actual glasses SDK or live ordering service is connected.

[Release and L5 evidence](RELEASE.md) · [Android demo](PHONE.md) · [Study design](FIELD.md) · [Payment transcript tests](evidence/voice.json) · [Live weather test](evidence/track-live.json)

**Funding** — Select Add credits → Link test bank. Approve Vision Test Bank with a passkey. This links a fictional account for 24 hours. Review a top-up up to ₹500 and approve it separately. Add credits → Unlink test bank removes the link with a fresh passkey. Existing wallet credits stay available. No real account details are collected.

## Pay first, search on request

1. Select **Speak to pay** and say “Pay”, “send money” or “पैसे भेजो”. Scan one QR. A demo bill supplies its total. For an open fare, say the amount. Check the name and amount before approving. An external UPI QR only provides a preview.
2. Say **“Search for this”** or type it in **Ask my wallet**. Choose **Use camera → Take photo** or **Show a product**. A detected QR stops product search and offers a fresh scan. A product name without a reliable size gets a size question. A photo cannot authorize a debit.
3. For a wider search, **Copy photo for Gemini** is available for 45 seconds on eligible images in supported browsers. This explicitly copies a resized image to the system clipboard. Open Gemini in your browser, paste or attach the product photo, and ask for the exact product or a cheaper alternative. Check that the photo contains no private details. Clipboard contents may remain after the app closes. No automatic upload or return of live Gemini prices is implemented.
4. The local checkout supports two demo cartons. Check the size, seller, delivery deadline and total before clicking. A Gemini result cannot create a payable offer. Without a verified demo offer the flow stops.

On macOS with Swift command line tools, a temporary Apple Vision process reads labels and suggests object categories. It starts in the background, releases after 90 seconds idle and may take tens of seconds to reload. Try the label again when ready. The catalogue matcher and text entry remain usable during startup. No native helper is needed for QR payments. Run `node photo-eval.mjs` on Mac to test the independent label reader and a public catalogue image through a fictional receipt. The trace measures browser heap only.

## Try automatic deduction locally

1. Open **Set up auto-pay**. Pick **Station Café**, set a total of ₹100 and approve with your demo passkey. No credits move at setup.
2. Scan the [café QR](public/coffee.svg) or use the Station Café example. Check the name and ₹85. Tap **Cancel payment** during the five-second countdown to stop it. With ₹500 initially, one completed payment leaves ₹415 in the wallet and ₹15 in the allowance. The test bank is untouched.
3. For a desktop without local speech support, turn off **Demo lab → Local voice input & read-back** before scanning. You must watch the screen to cancel in this mode. With voice enabled the microphone must start after the spoken review. Any detected speech during the countdown cancels the payment.
4. Tap the active **Auto-pay** control to turn it off. To try a variable amount, authorize Ramesh Auto separately and say or enter a fare. The limit covers all automatic deductions combined, with a maximum of ₹200. Permission ends on lock, service restart, session expiry, midnight IST or after five minutes, whichever comes first.

No external QR can deduct funds. An above-allowance payment needs a separate manual approval and remains subject to the normal limits. A recent identical payment requires receipt review. See [the safeguards and tests](CORE.md#auto-pay).

**Local QR payments** — In Demo lab, enable Local QR payments. Leave Disconnect wallet off. Scan the two demo codes, hear the payee and total, then use Send and your passkey. The browser can reach the wallet through localhost or a trusted USB connection even when it has no internet route. Losing the local connection as well leaves open fares as drafts. A passkey or voice pack that needs the internet may be unavailable. See [the two offline cases](CORE.md#local-bank-and-offline-qr).

**Payment** — Speak to pay starts a scan with “send money”, “पैसे भेजो” or a supported Hinglish instruction. Browser speech needs a working local language pack. In the demo use Ask my wallet for text if recognition is unavailable. A command alone cannot spend. By default each payment requires explicit review, Send and a passkey. Only a previously approved auto-pay allowance permits a matching QR or demo fare to proceed after a countdown.

[What the wallet does and why](docs/Agentic-Wallet-Product.pdf) · [Graphy roadmap](docs/Agentic-Wallet-Now.html) · [Core logic and measured results](CORE.md) · [Wallet alerts](MONITOR.md)

The QR scanner now gives you 30 seconds after the camera starts. Keep the full white border and one QR in view. Select Scan again to restart without retaining an earlier amount. An immediately visible code is checked as soon as the camera can read it.

## One command for evaluation

On a Mac with Node 22.22+ (including npm) and Google Chrome, run this from the project root. It installs locked dependencies if absent. The first install needs the npm registry. No cloud keys are needed.

    node run.mjs fares.json

Supply another JSON file containing one to 100 records like {"merchant":"auto-01","paise":15425}. Use auto-01 or cafe and integer paise from 1 to 30000. Each case gets its own fresh wallet. The checker derives expected amounts, receipt count and remaining balance from the input and limits. Values above 20000 paise must stop. The fixed browser suite runs separately on an isolated disposable database. For 100 varied cases including both sides of the spending limit, run **node run.mjs evidence/100-fares.json**.

## Open the demo

For your saved local wallet, use the browser profile that stored **Local demo owner**. If you saved it on your phone, select **Use the passkey on my phone** and follow the browser prompt. A login attempt lasts up to three minutes. Payment authorization windows remain shorter. If you have no matching key, use the isolated practice launcher above.

After installation run **npm start** and visit [localhost:4287](http://localhost:4287). Select Create demo passkey and follow your browser’s prompt. This creates a local test owner. Use a private machine. Only the first owner can enroll. There is no online recovery or service for real customers.

1. **Scan a QR** or **Upload QR**. A supported UPI code shows an unverified label, masked address and any encoded INR amount. Say or enter the amount if absent. This stays on this computer and never initiates a debit. A Paytm link stays closed. If the scan fails, frame one complete code with its border or upload a clearer crop.
2. **Try a payment** with Ramesh Auto. Enter ₹160, correct it if needed, review and approve with a passkey. On a fresh wallet expect one receipt and ₹340 left from ₹500. A second screen can display public/auto.svg for a camera test. Only the two fictional directory merchants are eligible for QR debit review. Demo receipts pair the wallet debit with a fictional merchant credit. There is no real settlement. During spoken review, say “repeat” or “phir se” within the short listening window, or tap Repeat. A conflicting amount stops that review.
3. **Shop within my wallet** and say “Find Amul Taaza one litre at the lowest price.” Reply “ASAP” or “within a day”. Expect the eligible demo offer at ₹80 in 8 minutes or ₹77 in 45 minutes respectively. A double click on approval opens details. A fresh single click and passkey spend demo credits. A quote expires after 15 seconds. Repeat the request if it expires.
4. **Test a constraint** with “Find Amul Taaza one litre under ₹70 within a day.” There is no exact offer. Say “Find a cheaper alternative” to consider the ₹64 Nandini GoodLife 1 L carton. All prices, sellers, stock and delivery times are fixtures. Only these two cartons are supported in the browser. Photo matching is limited to one reference composition. No live Gemini or retailer requests run here.
5. **Disconnect** during an unlocked session. The journal can show the last confirmed balance and save a draft. A new session needs the server. In Demo lab select Lose next payment reply. Make a small test payment and check its original reference. Expect one receipt and one debit. Offline drafts need fresh review.
6. **Pause** with **node operator.mjs bpay-local.sqlite pause**. Use **node operator.mjs bpay-local.sqlite resume** after checking status. A new approval is required. Old receipts stay readable.

**Ask my wallet** supports “How much can I spend?” and “Did Ramesh get ₹160?” The first gives the balance and the lower of remaining daily allowance, per-payment ceiling and available funds. The second checks the unlocked local journal. A local debit alone cannot verify that a recipient received anything.

**Try a new bill.** In a second terminal in the same folder, run **node issue-invoice.mjs cafe 73.25**. Upload the resulting PNG from runs/ to this instance of the wallet. The opaque QR references a bill valid for five minutes. Pay once with demo credits. A second scan must stop. Use one shared DB_PATH if overriding the default. The legacy database filename and local credential identity are retained to preserve existing wallets.

**Try the photo path.** In Shop within my wallet select Show a product and choose fixtures/carton.png, the public Amul Taaza 1 L catalogue test image. Say “fastest and cheapest within a day”. When both example offers fit the wallet you can choose which priority wins. No seller receives a purchase.

Voice input requires a supported browser and a local language pack. If a local recognizer is missing, choose Type instead or use the single input. Audio prompts use local voices when available. The app never switches to a cloud microphone.

## QR decision rules

The scanner previews a conservative subset of one-time UPI payments. It never follows payment links or sends a scanned address to search. Other UPI actions, account setup, device codes, web links, unrecognised formats, ambiguous amounts and common deceptive instructions are blocked. Multiple detected codes require a rescan. Unsupported codes can include legitimate payment formats outside this demo.

The display-name and note checks catch selected misleading phrases. These checks can miss unfamiliar language or reject legitimate labels. Every external UPI code remains read-only regardless of wording, logo, merchant fields or presence of an amount. See [the policy tests](qr-guard.test.mjs), [the application checks](browser-eval.mjs) and [the initial test failure](evidence/qr-guard-before.json).

## Evidence and limits

[100 fares](evidence/wallet-100.json) · [Browser trace](evidence/wallet-browser.json) · [Restart](evidence/wallet-restart.json) · [Concurrency](evidence/wallet-stress.json) · [First QR failure](evidence/upi-before.json) · [Mixed QR failure](evidence/dark-before.json) · [PM case](PM.md) · [Bank path](BANK-PATH.md) · [Decision log](DECISIONS.md)

The local suite includes a 15-turn memory script. Each evaluator logs sanitized inputs, tool or endpoint, expected result, observed result, time, severity and variable API cost in runs/. The threshold is 100% with zero blockers. Local step ceiling 500 ms, local run 30 s, browser step 8 s, browser run 60 s. These are engineering gates. API spend is ₹0 for the offline tests. The real 15-turn voice and live search cost target under ₹1 remains unverified. The default browser tests restrict requests to the local server. The optional node track-eval.mjs --live check makes one city weather request to Open-Meteo using public coordinates and simulated speech. The UPI camera check has a 5 s ceiling. Browser traces include JS heap snapshots before and after each step. These exclude native camera buffers and process memory. Tests disable service workers, use generated QR frames and simulate audio callbacks and the authenticator. Physical capture, recognition quality, device battery and on-phone timings remain unmeasured. Run **npm run assurance** and **npm run bench** for separate concurrency and restart tests. These benchmark the underlying ledger on temporary loopback ports without measuring passkey latency.

## Trust boundaries

The browser receives a short-lived HTTP-only session. Only web.mjs maps it to the persisted single owner. The agent cannot submit payments. The server binds each single-use WebAuthn challenge to either the reviewed order or a short-lived, merchant-specific spending allowance for this session. The SQLite transaction checks expiry, daily spend, stock and pause state before updating the demo balance. Merchant credit shown in receipts is simulated. A passkey verifies an authenticator for this website. It cannot prove a bank account, prevent local operator tampering or establish the identity of the glasses wearer.

The experimental SDK uses wallet-bridge.mjs and gesture.mjs with a simulated trusted host. Run **node demo.mjs** for scripted events. It is separate from the browser's passkey flow. bank-port.mjs has no live connector. Local image fixtures and mocked provider tests are separated from purchase authority. No raw speech, images or credentials belong in the evaluation traces.

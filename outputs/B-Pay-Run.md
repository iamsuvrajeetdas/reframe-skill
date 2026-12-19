# B Pay | Vision Hack payment prototype

Use **Node 22.22 or newer**. From this directory run `node server.mjs`. Open http://127.0.0.1:4173 in a browser. No package installation, keys or cloud account required. Use `PORT=4174 node server.mjs` if 4173 is occupied. Keep the same browser and origin to retain wallet history. Use a fresh private window for a new test wallet. The browser stores a random wallet identifier and a non-exportable encryption key. Clearing site data loses local access to that wallet.

## Demonstration

1. The simulated funding account starts with ₹1,000 equivalent. ₹500 is preloaded to save setup time. Use **Add credits** for a manual transfer from the remaining demo bank balance.
2. Pick **Ramesh Auto**. Type 180, review, change the fare to 160 and approve. Check both sides of the demo receipt and the ₹340 remaining. Use “एक सौ साठ” or “one sixty” for speech or typed input.
3. Go to **Demo lab** and enable **Lose next payment reply**. Select **Station Café**, approve ₹85 and reload. The server has committed once. The phone still shows ₹340 last confirmed, ₹85 pending and ₹255 estimated. Select **Reconnect** to retrieve the original receipt. No payment is replayed.
4. **Simulate offline** allows drafts, balance queries and history. Try **Ask Buddy** and “Aaj auto par kitna kharch hua?” Switch back online and review any draft from scratch. No payment is issued offline.
5. Test a ₹250 phone review on a fresh wallet. The ₹200 glasses limit escalates to a simulated phone approval. The ₹300 daily cap is mandatory across both flows. There is no automatic funding.
6. Open **Demo lab** on another screen and enlarge either QR, or open /auto.svg or /coffee.svg. Point the camera at it, or upload a PNG screenshot. The only supported identifiers are buddy-demo://merchant/auto-01 and buddy-demo://merchant/cafe with an optional positive integer ?paise= amount. Never use live bank codes.

## Phone and privacy

Use a secure browser origin. A phone's localhost refers to the phone itself. On a development Android phone already configured for USB debugging, use `adb reverse tcp:4173 tcp:4173` from the host then open http://127.0.0.1:4173 on the phone. Otherwise use a trusted HTTPS development environment. This demo binds to loopback by default. Do not expose the test service publicly. Load the page online once and allow the service worker to install before an offline reload.

The phone simulates the glasses. Use the on-screen controls for capture and approval. Actual B button events, Bluetooth and bank authentication are outside this prototype. Speech input requires a browser with on-device recognition and a local language pack. Audio review requires a compatible local voice. The no-audio path uses explicit screen review. Hindi and Hinglish are limited to supported phrases. Buddy's private questions use local patterns, with no external AI calls or search. Keep credentials out of all inputs.

## Verification

- `node --test *.test.mjs` runs server, journal, assistant and speech parser checks. The journal test uses an IndexedDB double.
- With the server running, Python Playwright and Chromium available, run `python3 smoke.py`. Set URL to override the address. The browser script writes home.png, review.png and qr.png in the working directory. It creates disposable wallets and uses generated camera frames and speech events for hardware checks.
- Use Demo lab for the last session's elapsed timestamps. These are operational timings, not measured audio onset, battery use or a device benchmark.

SQLite stores test entries in demo.sqlite. A payment event represents both the wallet debit and merchant credit. No external merchant settlement takes place. The encrypted IndexedDB journal is a local cache and reservation log. It cannot protect against a compromised browser. The test UUID is an identifier, phone approval is a UI simulation and this is not a production authentication system. An unknown result stays blocked pending a definitive status. Use an isolated new browser profile for additional demonstrations if a test wallet cannot reconcile.

The design follows the separate spending balance and purchase-specific consent pattern described by [Pine Labs Staq](https://www.pinelabs.com/blog/introducing-pine-labs-staq-wallet-ai-agent-payments). No provider software, payment credentials or live ordering are used. jsQR 1.4.0 is bundled under its Apache license in public/LICENSE.

# B Pay | What we have and what to build next

**End goal** — A commuter can pay the right driver without taking out a phone, even when their hands are full. If a payment reply disappears, both sides can check one transaction. A second use case lets the wearer find a product and approve one purchase from an eligible seller.

## What works today

| Part | Evidence | What is still missing |
|---|---|---|
| Capture and intent | Local test QR decoding, reject ambiguous codes, QR exclusion from shopping, limited local speech and correction. The separate bridge passed 23 simulated button sequences. | Lenskart SDK access, a fresh camera frame, physical press and release callbacks, and microphone and speaker routing with the phone locked. |
| Wallet | ₹500 test balance, manual top-up, ₹200 phone review threshold, ₹300 daily cap, server receipt and replay protection. | Authenticated users, trusted device approval, genuine funding and regulated settlement. A wallet UUID and a simulated phone flag are insufficient. |
| Offline safety | Encrypted browser journal, pending amount, drafts, original-ID status lookup after restart. | Device testing, protection for the local server database, dispute and refund handling. No offline settlement. |
| Shopping | Separate exact and similar instructions, budget checks, delivery choice, phone-side ranking, server-side demo seller and quote checks. | Real seller registry, seller-specific serviceability, inventory, total fees and delivery promises. No permission to buy from research links. |
| Discovery | Local match for one known image. One earlier live AWS recognition. Gemini web search and three separately inspected public pages in this run. | An automatic approved product-to-merchant flow. The signed-out Gemini website disabled file upload. The shopping API was not used in this run. |
| Reliability | 51 current automated tests passed. Both browser suites passed. Earlier stress run had zero ledger violations in 1,624 checks and 40 debits from 320 confirmation attempts on 40 orders. | Physical-phone latency, memory, first spoken response, energy use, user outcomes and full task cost. |

The physical controller and browser wallet were tested separately. Counts are separate suites. The earlier heavy-load test predates the delivery changes. This is a test-credit prototype.

## Decision order

1. **Ask** “When do you need it?” Accept ASAP as within 10 minutes, or within a day as the next 24 hours. Clarify any other answer. Start a fresh choice on every new search.
2. **Discover** For ASAP, prioritize quick-delivery services. For 24 hours, include Amazon India and BigBasket. A matching website is a lead. Its actual seller must pass independent verification.
3. **Filter** Require the right product, pack and variant. Permit a substitute only on explicit request. Require a verified seller, correct delivery zone, stock, a current quote with all mandatory fees and an arrival window ending by the deadline. If no offers qualify, ask before relaxing any condition.
4. **Rank** Choose the lowest all-in eligible total within budget. Break ties by earlier arrival, then stable seller identity. The present demo uses a store-name tie break, simulated stock, a single demo zone and zero delivery fees for cartons.
5. **Review** Speak the product, seller, full total and arrival estimate. Wait for a separate deliberate approval. If the seller, item, total or delivery changes, restart review. The test review expires in 15 seconds.
6. **Settle once** Persist a pending operation before sending it. Use its original reference after a timeout. Confirm success only with a receipt.

## Fresh price check · 19 December 2026

Gemini web was asked for one Amul Taaza 1 L carton. The query included the product name and [original public picture link](https://www.bbassets.com/media/uploads/p/l/306926_4-amul-homogenised-toned-milk.jpg). Gemini reported looking at a different matching image and could not inspect the linked original. I opened all three product pages it cited and read the visible item prices. The separate companion run used the real public picture and these manually transferred observations. No saved price was substituted.

| Page checked | Item price | Purchase decision |
|---|---:|---|
| [Fetch N Buy](https://fetchnbuy.in/products/amul-homogenised-toned-milk-1-l-carton) | ₹74 | Lowest listing. Product description names Taaza. No verified delivered quote. |
| [StarQuik](https://www.starquik.com/products/amul-taaza-toned-milk-tetrapack-1-ltr-sc-st04) | ₹79 | One-litre selling price. No verified delivered quote. |
| [BigBasket](https://www.bigbasket.com/pd/306926/amul-homogenised-toned-milk-1-l-carton/) | ₹80 | Live page differed from the older saved example. No verified delivered quote. |

**Outcome** — Zero eligible offers in either window. The experiment had no verified live seller identities, delivery area, stock confirmation, fees or ETA. The first failed check was seller verification. A seller might be legitimate and still lack evidence in this system. No payment was submitted. The separate positive browser test used fictional credits and demo data.

### Measurement record

One Mac browser observation per stage. No phone was available. The desktop companion ran at a 390 × 844 viewport. The signed-out Gemini browser session and the companion test were separate. The page checks ran in sequence. All web times include browser automation overhead. The timing cannot be summed into a single click-to-receipt figure.

| Stage | Elapsed | Browser JS heap |
|---|---:|---:|
| Interpret instruction | 0.3 ms | +28.9 KiB |
| Decode photo, check QR and encode JPEG | 19.4 ms | +2,678 KiB |
| Local reference match | 3.6 ms | −243 KiB |
| Gemini web send through observed completion | 9.561 s | 71.58 → 83.42 MiB |
| BigBasket navigation through first page inspection | 6.957 s | 58.95 MiB after |
| StarQuik navigation through first page inspection | 3.625 s | 44.25 MiB after |
| Fetch N Buy navigation through first page inspection | 3.541 s | 43.97 MiB after |
| Rank three observed shelf prices | Below timer resolution | +1.9 KiB |
| Check both deadlines and seller trust | Below timer resolution | +7.9 KiB |
| Review, approval, settlement and receipt | Blocked | Unmeasured |

Heap readings exclude native memory and cloud inference. Garbage collection can reduce a reading. Retailer readings are absolute observations following navigation. The web query ran before the independent local image test. This is a browser-assisted comparison, not a measured phone payment.

## Next build sequence

**P0 · Prove the hands-busy payment.** Get one physical phone. Demonstrate the QR, amount correction, audible review, second approval, lost reply, offline restart and reconciliation. Verify physical B events separately. If unavailable, label every simulated input. Record time to first audio, receipt latency, process memory and battery use on the actual device.

**P1 · Prove or reject the product hypothesis.** Run the 15-turn English, Hindi and Hinglish script with an offline memory query, a public search and a malicious image instruction. Record every outbound field and compute actual cost including failed attempts. Target less than ₹1 per 15 turns. Compare five hands-busy riders against their usual phone flow. The proposed pilot bar is four of five correct unaided completions, positive median time saved and no wrong payment, duplicate debit, leaked secret or false success. Record a failure, fix and rerun. These targets remain unproven. See the [hackathon scoring guide](https://growthx.club/docs/visionhack-builder-handbook#roles).

**P2 · Connect one verified seller.** Start with one partner sandbox that returns seller identity, stock, postcode coverage, maximum arrival time and a short-lived final quote. Test an ETA change during approval. Add a second platform only after the rejection cases pass. Next integrate payment-provider authentication, settlement, refund and reconciliation. A real-money pilot needs a separate review.

**PM decision** — Revise and retest before a pilot. Lead the demo with a corrected auto fare and a lost reply. Show the shopping refusal as the safety example. The longer-term measure is confirmed phone-free payments per active wearer per week.

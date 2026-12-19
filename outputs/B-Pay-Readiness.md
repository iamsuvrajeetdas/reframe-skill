# B Pay | Mentor review

**19 December 2026 · 2:15 PM IST · build 3532154**

**Show the wearer’s choice first.** My hands are full. My phone is in my bag. Let me hear the driver and fare, correct a mistake, then approve one small payment. For a purchase I can hear the item, seller, total and arrival time. A double click asks for detail without spending.

## What this version proves

| Check | Result | Boundary |
|---|---|---|
| Local scenario runner | 48/48 including regression gate | Structured test events and 15 local memory turns |
| Regression suite | 90/90 | Included in the local gate. Do not add these counts together |
| Browser | 15/15, 0 unexpected web requests | Chrome with virtual passkey. Captured a generated merchant QR image, disabled voice |
| New fares | 692/692 assertions across the full run | 100 independently generated or boundary fares across two demo merchants, including 34 above ₹200. Each started from a fresh balance |
| Concurrency | 1,640 requests on 88 wallets, 1,624 ledger snapshots, zero violations | Local backend traffic only. 16 confirmation replies intentionally discarded |
| Multi-process recovery | 864 requests on 24 wallets, 48 receipts after restart | 144 over-limit attempts declined. 48 repeated confirmations after restart caused zero additional debits |
| Shopping | 40 test orders, 320 confirmation attempts, 40 debits | Catalogue fixtures and mocked model calls. No real merchant fulfilment or external payments |

## One measured sequence

The clean copy took 65 ms to decode a sample image. Entering and confirming ₹160 with a virtual passkey took another 227 ms. Shopping details took 327 ms including the setup and two clicks. A fresh click and virtual verification took 824 ms. Reconciliation after losing a reply took 49 ms and made one status call. These are single observations with browser automation. They exclude human reaction, a physical phone, camera aiming, natural speech, live AI and bank processing.

## What a judge can try

1. Open the local wallet, create a demo passkey and choose Ramesh Auto. Enter an arbitrary fare below ₹200, correct it during review, then approve. Only the latest reviewed amount should appear.
2. Try ₹201 on a fresh wallet. The demo stops before the charge. Over ₹300 cumulative daily spending must also stop.
3. Inspect the public one-litre carton example with a one-day delivery choice. Double-click approval to expand the details. A fresh single click and passkey are required to buy with credits.
4. In Demo lab, lose the next payment reply. Check status. Read the original receipt and confirm one debit. Show the operator pause if time allows.

## Release gate

**Proceed with the local test-credit demo. Stop real-money rollout.** B Pay owns the wallet rules, purchase logic, sessions and ledger. A passkey does not establish verified bank account ownership. The default bank adapter has no transfer capability.

| PM area | Most important remaining proof |
|---|---|
| Customer problem | Time five paired rider tasks and ask the driver how they know they were paid. Preference for quick transactions is reported informally |
| Agent permissions | Connect a verified device and an authorised prepaid issuer. Test revocation, status, disputes and refunds |
| Evals | Run a fresh judge case, real device privacy and recovery tests. Rehearse an incident with named owners |
| Economics | Validate the cost and retention assumptions in PM.md with finance. Actual adoption and contribution are unknown |
| Prototype | Time a real 15-turn online/offline voice conversation and measure phone power and memory. The browser is the chosen demo scope |
| Investment case | Ask for one issuer sandbox and one B companion engineer. Expand only after safety and usability gates pass |

## Reproduce

Use Node 22.22+, npm and Chrome. From the unzipped source directory, run `node run.mjs fares.json`. Change the fare file to test other cases. Run `npm start` to open the app on localhost port 4287.

See [NPCI’s smart-glasses circular](https://www.npci.org.in/uploads/UPI_OC_No_201_B_FY_2025_26_Addendum_to_NPCI_UPI_2024_25_OC_201_Introduction_of_Io_T_devices_software_on_UPI_Circle_09ec83c893.pdf) and [RBI’s prepaid payment directions](https://rbi.org.in/SCRIPTS/BS_ViewMasDirections.aspx?id=12156). Confirm eligibility and current terms with the participating institution.

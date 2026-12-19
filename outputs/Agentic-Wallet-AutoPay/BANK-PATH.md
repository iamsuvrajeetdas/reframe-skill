# Agentic Wallet | India partner decision

**Choose the funding promise first.** If users can spend only manually loaded money, pursue a prepaid issuer. If a capped bank debit is acceptable, investigate UPI Circle for approved smart glasses.

| Route | Spending authority | Evidence to obtain |
|---|---|---|
| Demo credits | Test ledger only | Show “Test credits only”, one debit per approval, pending recovery and a matching receipt. No real deposits, settlement or redemption. |
| Bank-backed UPI Circle | Issuing bank validates each delegated debit. A spending limit grants permission without loading funds. | Confirm device eligibility in writing with a UPI Circle certified secondary payment service provider (PSP) bank. Verify NPCI permission for the device and companion. |
| Real stored value | Approved bank or authorised non-bank prepaid payment instrument (PPI) issuer operates the balance. | Obtain issuer scope, KYC and funding flows, refund and dispute rules, and confirmation of QR and wearable support. Test zero automatic bank fallback. |

[RBI PPI Master Directions, §§1.5, 2.1 and 11.6](https://rbi.org.in/SCRIPTS/BS_ViewMasDirections.aspx?id=12156) cover issuer approval, closed systems and UPI interoperability. A closed system limited to the issuer’s own goods cannot settle third-party fares. UPI interoperability alone does not establish wearable delegation support.

## Bank-backed design review

[NPCI OC 201B, 8 October 2025, pp. 1–3](https://www.npci.org.in/uploads/UPI_OC_No_201_B_FY_2025_26_Addendum_to_NPCI_UPI_2024_25_OC_201_Introduction_of_Io_T_devices_software_on_UPI_Circle_09ec83c893.pdf) expressly covers smart glasses. Confirm current terms and subsequent amendments with the partner.

1. **Device.** Local pairing or biometrics unlock the interface. The secondary PSP bank separately evaluates app security, registers the device and verifies the primary user’s mobile-number match. For screenless hardware plan for multiple supporting secondary apps and avoid exclusivity.
2. **Account and delegation.** Link nearby devices through the primary UPI app with two-factor consent. Provide limits, history and revocation there. A local device identity cannot establish bank account ownership.
3. **Each purchase.** Accept only verified domestic merchant payments. A driver’s personal QR does not qualify. Read the payee and exact amount, require a fresh deliberate click, then let the issuer validate identifiers and authority. Never auto-buy below a threshold. Repeat review after a material change.
4. **Controls.** The circular specifies ₹5,000 per transaction and ₹15,000 monthly per delegation, with a cumulative ₹5,000 limit for the initial 24 hours. Support security-triggered revocation and six-month inactivity revocation. Product limits may be lower.

## Proposed release gates

- **Prototype → partner sandbox.** PM secures eligibility, named owners, permitted data flows and test credentials. Keep bank authentication in approved partner interfaces.
- **Sandbox → supervised pilot review.** Security and payments leads demonstrate revoked-device denial, personal QR rejection, duplicate suppression, lost-response recovery, reconciliation, refunds and disputes. Store provider references, never PINs. Keep timeouts pending until resolved.
- **Pilot → expansion review.** Require partner clearance, zero unauthorised debits, benchmarked completion against phone checkout, repeat use and measured support cost. Stop on privacy breach, false success or incorrect debit. No partner participation or live approval has been established.

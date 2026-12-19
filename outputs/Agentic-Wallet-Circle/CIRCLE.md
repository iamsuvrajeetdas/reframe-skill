# UPI Circle for smart glasses · Local simulation

**Demo only.** No bank, NPCI service or real UPI account is connected. Never enter a bank PIN, OTP, payment credentials or account details. The browser stands in for the glasses. The demo requires the online wallet service.

## Try a delegated payment

1. Start the [local demo](README.md#open-the-demo) and unlock it. Select **UPI Circle** and **Link test glasses**. Approve with your local passkey.
2. The demo issuer starts with ₹500, separate from your prepaid test wallet. The glasses receive permission to spend up to ₹200 total for five minutes in this session. Linking moves no money.
3. Scan the [Station Café QR](public/coffee.svg) for ₹85, or scan [Ramesh Auto](public/auto.svg) and supply the fare. Check the payee and amount. Click **Pay** to authorize the debit. Scanning alone cannot pay. Only these two demo merchants are eligible. Personal and external UPI codes cannot be paid.
4. On a fresh account, one ₹85 café payment leaves ₹415 with the simulated issuer and ₹115 of delegated spending capacity. The prepaid wallet balance stays unchanged.
5. Open **UPI Circle** and choose **Revoke delegation**. Verify that the old permission cannot authorize another debit.

## What remains before live payments

The ₹200 allowance and five-minute duration are demo settings. The local passkey demonstrates consent but cannot establish bank authority. The [NPCI device circular, OC 201B](https://www.npci.org.in/uploads/UPI_OC_No_201_B_FY_2025_26_Addendum_to_NPCI_UPI_2024_25_OC_201_Introduction_of_Io_T_devices_software_on_UPI_Circle_09ec83c893.pdf) covers smart glasses and restricts this route to domestic merchant payments.

- Obtain NPCI device eligibility and onboarding through a certified secondary payment service provider bank, including security evaluation and access to its test environment.
- Verify device identity, proximity and the registered mobile number. Capture two-factor authorization in the primary UPI app and support limits, history and revocation there.
- Require issuer validation for every debit. Confirm current limits and cooling periods with the partner. Test reconciliation, duplicate suppression, lost replies and dispute handling before a supervised pilot.

See the [partner decision](BANK-PATH.md) for the distinction between delegated spending and a prepaid balance.

# B Pay | Reframed build brief

## Which problem are we solving?

- **Product discovery** answers “What is this, and where is it listed?” The output is a set of candidate links.
- **Offer eligibility** answers “Which seller can safely deliver this item on time?” The output is a verified shortlist, sometimes empty.
- **Transaction authorization** answers “Did the wearer approve this precise order?” The output is a short-lived approval for one offer.

Prioritize eligibility. In the recent browser check, three stores listed a price and zero supplied enough verified information for a purchase.

## Eight terms that change the implementation

| Rank and working example | What it means here | Ask an engineer to |
|---|---|---|
| 1 · [Seller identity verification](https://docs.stripe.com/connect/identity-verification) | “Verified store” means the actual seller has a current trust record independent of a platform name. | Match seller and payout identity to a registry and refuse revoked or unknown IDs. |
| 2 · [Time windows](https://developers.google.com/optimization/routing/vrptw) | “When do you need it?” creates a latest arrival time. | Treat 10 minutes and 24 hours as hard limits and compare the upper end of the arrival estimate. |
| 3 · [Availability](https://schema.org/Offer) | “Can I buy it?” depends on stock for the selected variant and destination. | Require seller confirmation for the exact pack and zone. |
| 4 · [Shipping rates](https://docs.stripe.com/payments/during-payment/charge-shipping) | “Lowest price” must include compulsory fees. | Sort eligible delivered totals in paise and reject missing charges. |
| 5 · [Price validity](https://schema.org/Offer) | The displayed price can expire before the second click. | Record expiry and recheck all quote fields before committing. |
| 6 · [Transaction authorization](https://cheatsheetseries.owasp.org/cheatsheets/Transaction_Authorization_Cheat_Sheet.html) | Approval applies only to the reviewed order. | Bind the exact seller, item, quantity, final amount, destination and arrival to one approval. |
| 7 · [Idempotency](https://docs.stripe.com/api/idempotent_requests) | A retry of the same operation must not create a second debit. | Reconcile by original transaction ID before allowing a new attempt. |
| 8 · [Search grounding](https://ai.google.dev/gemini-api/docs/google-search) | Search citations explain where a candidate came from. | Preserve sources separately from seller quotes. Never give a web result authority to debit. |

## Two useful comparisons

**Dispatch scheduling** uses time windows to remove impossible choices before optimizing cost. The difference is that a retailer can run out of stock or change a slot after quoting it. Recheck at approval.

**Card checkout** separates transaction authorization and retry handling. A glasses button alone cannot prove the wearer's identity, and a receipt cannot prove delivery. Require trusted device authentication and a separate order status.

## Prompt for the next engineering sprint

> Build a phone-led assistant for Lenskart B glasses. Keep capture, optional local QR detection, spoken feedback and deliberate button events on the glasses where the SDK permits. Put intent parsing, image preparation, private memory, filtering and offer ranking on the phone. Use only approved product information for online discovery. Never upload QR payment frames or wallet secrets.
>
> For shopping, ask “When do you need it?” before comparing sellers. Record a fixed deadline. For ASAP, check quick-commerce quotes promising arrival within ten minutes. For a day, include Amazon India and BigBasket with a 24-hour limit. If the user says “today” or gives an ambiguous answer, clarify the actual cutoff. Do not silently extend it.
>
> Default to the exact product, pack and variant. Allow close substitutes only on request. Separate search results from partner quotes. Require a verified seller and payout account, current stock, delivery-zone match, valid offer, explicit fees and arrival before the cutoff. Among eligible options, select the lowest delivered total within budget. Where nothing qualifies, say why and offer a later deadline or cancellation. Never infer trust from a logo, domain, ad, model response or marketplace listing.
>
> Read back item, seller, total and arrival. Require a fresh second click for test credits, with phone authentication for escalated orders. Revalidate immediately before committing. On a change, stop and obtain new approval. Prevent duplicate debits after interruption and keep offline activity to reads and drafts. Return an auditable receipt, a stage-by-stage trace and negative tests for seller substitution, an expired quote, unknown fees, a missed deadline and a lost response. Keep real payments disabled.

**Example refusal** — “I found it for ₹74, but I can’t verify the seller or delivery time. Nothing was charged. Should I check a longer delivery window or stop?”

# B Pay | Vision Hack setup

**AWS login is complete.** Two AWS identity checks matched the event user. The temporary hackathon profile uses us-east-1. An authorized Amazon Nova Lite image invocation succeeded. The earlier account:GetAccountInformation denial was still present on recheck. No organization policy changed. The wallet can run locally regardless.

## Page 04 checklist

| Item | Result | Remaining action |
|---|---|---|
| Starter kit | Ran the reviewed setup. AWS CLI 2.44.5 and the Google CLI are installed. The kit initially skipped empty keys. | Keep the later AWS sign-in. The kit's earlier skip code does not describe the current session. |
| AWS | Signed in through the browser using temporary credentials. Verified identity, region, model availability and one real call. | Nothing now. Renew the profile after it expires. |
| Google | Google CLI sign-in and local application credentials succeeded. No event project was identified among four visible projects. | For actual Gemini Search, obtain the hackathon Google project ID from the event desk or card. No personal project was used for inference. |
| OpenAI | Chat access was reported. A local API key was absent and the model-list check returned 401. | Only needed for an OpenAI integration. Use an event API key in a private local prompt. |
| Claude | The local Claude CLI reported signed out. Team chat access does not verify a usable backend API credential. | Optional. The current test uses AWS. |
| GitLab | No event repository remote or Git identity was configured in this project. | Obtain the event GitLab repository link and accept the account invitation before submission. Nothing was pushed. |

The [Vision Hack setup](https://growthx.club/docs/visionhack-builder-handbook#setup) includes a longer access-key workflow. This Mac instead used [AWS temporary browser sign-in](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sign-in.html) to avoid copying long-lived keys. Use the named profile explicitly. The kit says only OpenAI credits are included. AWS and GCP usage may be billed. No account password, MFA code or cloud key belongs in chat or the repository.

~~~sh
aws sts get-caller-identity --profile hackathon --region us-east-1
# Only when the session expires
aws login --profile hackathon --region us-east-1
~~~

## Reframed build prompt

Build a companion for a commuter stepping out of an auto with bags in both hands. Keep the phone in the pocket for supported low-value test payments. On one deliberate click, read a supported QR locally. Ask for a missing amount, let the wearer correct it, read back the verified demo merchant and amount, then accept a fresh second click. Save the pending transaction ID before transmission. After a lost reply, reconcile that ID. When offline, show the last confirmed balance, pending amount and available estimate. Never announce success without a receipt.

Use explicit shopping intent and consent for a single product crop. Reject payment QR codes and ambiguous inputs. Separate recognition, retrieval, merchant quote, approval and debit. Hold payment credentials outside the model. Verify the same pack size, fees, seller, inventory and final total before any real checkout. Ask for a new approval if anything changes. Move large transactions to phone review. Stop on uncertainty. Keep all hackathon payments in the fictional ledger.

Prioritize duplicate confirmations, dropouts, voice correction, cross-wallet isolation and forget requests. Record click-to-review, confirmation-to-receipt, provider time, heap and sampled RSS. Report cold and warm tests separately. Before claiming device readiness, repeat on a physical phone, validate the glasses button and measure energy. Use the engineering guide for the routing contract and the results report for what has actually been demonstrated.

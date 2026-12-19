# B Pay | Browser evaluation

Headless Chromium, 390 × 844 and 360 × 780 viewports, local Node server with SQLite and actual browser IndexedDB. All funds fictional. Reproduce with smoke.py.

| Scenario | Observed outcome |
|---|---|
| Fare correction | ₹180 changed to ₹160 in Hindi. Receipt confirmed and ₹340 remained. |
| QR upload and dropped reply | Imported the café QR from an image. After reload under browser offline mode, last confirmed ₹340 and estimated ₹255. |
| Status recovery and caps | ₹255 confirmed on reconnect. Another ₹85 blocked by daily limit. Added 50 credits for ₹305. |
| Draft | Offline ₹12 saved. Reconnection did not debit. Cancelled on review with ₹305 unchanged. |
| Mismatched QR and speech | Simulated ₹160 voice input clashed with an ₹85 QR. Blocked. |
| Simulated hardware | Decoded generated video, released its track, held approval until synthetic speech ended, rejected early press and expired after 15 seconds. |
| Escalation | ₹250 required simulated phone approval. Local Hindi question returned ₹250. |

These scenarios do not measure physical camera performance, local voice availability, audio latency, battery use or user preference. The 42-case PRD checklist remains a separate evaluation.

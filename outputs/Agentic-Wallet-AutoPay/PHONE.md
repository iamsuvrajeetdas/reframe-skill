# Android demo on a trusted USB connection

The phone can run the QR and speech interface in Chrome while this computer runs the demo wallet service. No money moves. The phone uses its own local browser journal and a separate database, `bpay-phone.sqlite`, on this computer. The desktop wallet at port 4287 keeps its own owner, balance and history.

Use only a phone and computer you control and trust. USB debugging gives the computer broad access to the phone. Do not connect an unfamiliar device, approve an unexpected debugging prompt, or expose this service over Wi-Fi or a public tunnel. These steps assume an authorised USB debugging connection already exists. The script does not install software or change phone settings.

## Option 1 · Chrome forwarding

1. From the project directory after installing project dependencies, run `node phone-demo.mjs`. The default path never runs ADB.
2. On this computer open `chrome://inspect/#devices` in Chrome. Confirm the trusted phone appears under **Discover USB devices**. Select **Port forwarding**, add device port **4288** mapped to **localhost:4288**, then enable forwarding. Leave existing mappings alone.
3. In Chrome on the phone open **http://localhost:4288**. Create a demo passkey on the phone when prompted. Avoid first enrollment from the desktop on this port.
4. When finished, lock the wallet, remove only the mapping you added in Chrome, press **Ctrl+C** in the terminal and disconnect the phone.

[Chrome’s USB forwarding instructions](https://developer.chrome.com/docs/devtools/remote-debugging/local-server) cover the device and desktop steps.

## Option 2 · Installed Android Debug Bridge

Use this option only with an already installed `adb` and exactly one authorised Android phone attached by USB. Stop any manual forwarding for this demo first.

1. Run `node phone-demo.mjs --usb`.
2. Open **http://localhost:4288** on the phone. The script checks for an existing mapping, starts the loopback server and creates the reverse route only if the port is free.
3. Press **Ctrl+C** while the phone is still connected. Normal exit and common stop signals attempt to remove only the 4288 mapping created for this session, after checking its device and target.

If the phone disconnects, the mapping changes, the computer loses power or the process is forcibly killed, automatic cleanup may be unavailable. With the same trusted phone as the sole USB device, inspect `adb -d reverse --list` locally. Only if your own test mapping remains and still points from `tcp:4288` to `tcp:4288`, remove that one with `adb -d reverse --remove tcp:4288`. Do not clear all mappings. See the [Android ADB command reference](https://android.googlesource.com/platform/packages/modules/adb/+/HEAD/docs/user/adb.1.md).

## Check one payment

Display `public/auto.svg` on a second screen. Scan it on the phone, say “one sixty” or type 160, and confirm the spoken name and amount. Tap **Send** and complete local passkey verification. A new test wallet should go from ₹500 to ₹340 exactly once. A real UPI QR should remain preview-only.

Use the exact localhost address above. [Localhost is considered a secure browser context](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Secure_Contexts). The server checks the host and passkey origin and binds only to the computer’s loopback interface. Camera, microphone, local speech packs, local voices and passkeys depend on the device and browser. A missing local speech engine requires typed input. The demo cannot measure native glasses performance or establish bank authentication. Transport tests use simulated devices. Physical-phone latency, memory, battery and USB operation still require a hardware trial.

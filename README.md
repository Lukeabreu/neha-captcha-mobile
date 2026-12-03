# Neha Captcha (mobile companion)

React Native (CLI, no Expo) iOS + Android companion for the Neha Captcha
desktop app. It pairs with your PC over the local network, shows captchas as
they appear in the game and — when the desktop enables interactive mode —
lets you answer, tap or drag directly from the phone.

## Prerequisites (macOS)

- Node.js `^22.13 || ^24.3 || >=26` (React Native 0.88 requirement; Node 25
  is **not** supported — this repo pins `24.11.1` in `.nvmrc`).
- Xcode 26.x with an iOS Simulator runtime
  (Xcode → Settings → Components, or `xcodebuild -downloadPlatform iOS`).
- CocoaPods (`brew install cocoapods`, or the version from the `Gemfile`).
- For Android: JDK 17+, Android SDK with `platforms;android-37.0`,
  `build-tools;37.0.0`, `ndk;27.1.12297006` and `cmake;3.22.1`
  (installable via `sdkmanager`).

## Install and run

```sh
npm install

# iOS
cd ios && pod install && cd ..
npx react-native run-ios          # or build the ios/NehaCaptcha.xcworkspace

# Android development (Metro required)
npx react-native run-android

# Android standalone APK (JavaScript embedded)
cd android && ./gradlew assembleRelease && cd ..
# APK: android/app/build/outputs/apk/release/app-release.apk
```

Signing-disabled iOS simulator build (as verified in CI):

```sh
cd ios
xcodebuild -workspace NehaCaptcha.xcworkspace -scheme NehaCaptcha \
  -configuration Debug -sdk iphonesimulator \
  -destination 'generic/platform=iOS Simulator' \
  CODE_SIGNING_ALLOWED=NO build
```

CI also produces `NehaCaptcha-iOS-unsigned.ipa` for iOS devices. This package
is **unsigned**: sign it with a tool such as AltStore or Sideloadly and your
own Apple ID before installing it. It is not an App Store/TestFlight build and
iOS cannot install it as-is. No Apple certificate or provisioning profile is
stored in this repository.

## Tests, types, lint

```sh
npm test -- --runInBand
npx tsc --noEmit
npm run lint
```

## Pairing

1. Open the Neha Captcha desktop app on your PC and show its pairing QR code.
2. In this app tap **Pair a PC** → **Scan QR Code**. Camera access is
   requested only at this point and used only to read the QR code.
3. Edit the PC display name if you like and tap **Save and Connect**.
4. The PC appears in the saved list. Tap it to open its captcha screen.
   Long-press (or Edit) a row to rename or remove it; removing also deletes
   the stored credentials.

Both devices must be on the **same local network**, and the desktop app must
be allowed through the PC firewall (the worker listens on the port shown in
the QR code, default 8765). Pairing QR codes expire; if the PC rejects one
(already used or expired), show a fresh code and scan again.

## Notifications (important limitation)

Alerts are **local notifications driven by the live WebSocket only**. They
work while the app is running (including foreground). There is **no APNs /
push server**: when iOS or Android suspends the app in the background, the
socket pauses and no alert can be delivered. Keep the captcha screen open if
you are waiting for a captcha. Notification permission is requested only
from the explicit "Enable Notifications" buttons.

## Interactive mode

- `interactive: false` (default desktop mode): the app shows the captcha
  image, the text "Open the game on your PC" and the two-minute countdown.
  No answer/tap/drag controls are rendered — solve it in the game on the PC.
- `interactive: true`: an answer field with Send, plus tap and drag on the
  captcha image, all sent with the latest `frame_id`. Controls are disabled
  when the countdown expires or the connection drops.

The countdown is driven solely by the server-supplied `expires_at`; image
updates never restart it and only the first appearance notifies.

## Cleartext / ATS note

The desktop worker speaks plain `ws://` on the LAN.

- iOS: `Info.plist` sets `NSAllowsLocalNetworking` only (no
  `NSAllowsArbitraryLoads`).
- Android: `android:usesCleartextTraffic="true"` is required because
  `networkSecurityConfig` cannot whitelist private IP ranges. The app makes
  no internet connections at all (no analytics, accounts, remote images or
  third-party servers), so cleartext exposure is limited to the LAN socket.
  See the comment in `android/app/src/main/AndroidManifest.xml`.

## Privacy / storage

- Auth tokens live in the iOS Keychain / Android Keystore-backed storage
  (react-native-keychain), one entry per PC, never in AsyncStorage or logs.
- Only non-secret metadata (PC name, URL, device id, paired date) is kept in
  AsyncStorage.
- Answers, tokens and captcha images are never logged.

## Protocol v1 (summary)

- **QR** JSON: `{v, kind: "neha-captcha-pair", url: "ws://<lan-ip>:<port>/mobile",
  pc_id, name, pairing_token, expires_at}` (Unix seconds). Strictly
  validated: kind/version, `ws://` + `/mobile`, private/loopback hosts only,
  required fields, expiry.
- **Pair**: phone sends `{type:"pair", v, pc_id, device_id, device_name,
  pairing_token}`; PC answers `paired` (with long-lived `auth_token` and
  `interactive`) or `error/pairing_failed`.
- **Reconnect**: phone sends `{type:"auth", v, pc_id, device_id, token}`;
  PC answers `ready` or `unauthorized` (surface "pairing needs renewal",
  no retry loop).
- **Server pushes**: `waiting`, `state`, `captcha` (`appeared` / `updated` /
  `gone`, `expires_at` in Unix ms = first appearance + 120000, base64 JPEG,
  size-capped) and `result` (`sent`, `stale`, `stream_off`, `focus_mode`,
  `invalid`, `error`).
- **Commands** (interactive only): `answer` (1–128 chars, no NUL/newlines),
  `click` (x/y normalized 0–1, clamped), `drag` (2–64 normalized points).

## CI

`.github/workflows/mobile.yml` runs on push/PR:

- **checks**: `npm ci`, Jest, TypeScript and ESLint.
- **android**: `npm ci`, JDK 21, Android SDK installation and
  `./gradlew assembleRelease`; verifies the embedded JavaScript bundle and
  uploads the standalone release APK as an artifact.
- **ios**: `npm ci`, Ruby/CocoaPods, an iphonesimulator build and an unsigned
  device IPA, both with code signing disabled; uploads the IPA as an artifact.

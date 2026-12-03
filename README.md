# Neha Captcha (mobile companion)

React Native (CLI, no Expo) iOS + Android companion for the Neha Captcha
desktop app. It pairs with your PC over the local network, shows captchas as
they appear in the game and — when the desktop enables interactive mode —
lets you type, tap or drag in the game directly from the phone.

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

CI names its packages after the version: `neha-captcha-<version>.apk` for
Android and `neha-captcha-<version>-unsigned.ipa` for iOS devices. The IPA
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

## Notifications

The app's own alerts are **local notifications driven by the live WebSocket**.
They work while the app is running (including foreground). When iOS or
Android suspends the app in the background, the socket pauses and the app
itself can show nothing. Notification permission is requested only from the
explicit "Enable Notifications" buttons.

### Alerts while the app is closed

Optional, free, and with no Apple developer membership or Firebase project:
the desktop publishes a short alert through [ntfy](https://ntfy.sh) and the
ntfy app on the phone shows it.

1. Install the ntfy app (App Store, Google Play or F-Droid).
2. On the PC, turn on **Settings › Phone › Remote alerts**.
3. Open the paired PC in this app and tap **Turn On** under *Alerts while the
   app is closed*. The PC makes a private random topic for this phone.
4. Tap **Subscribe in ntfy**. Where the link does not open ntfy, tap **+** in
   ntfy and enter the topic by hand (**Share Topic** copies it).
5. **Send Test** asks the PC for a test alert.

The topic is the only secret: anyone who has it can read the alerts, which
hold a fixed text and the PC's name, never the captcha picture or answer.
**Turn Off** makes the PC forget it; pairing again does too. This app never
contacts the ntfy server itself: the PC publishes and the ntfy app receives.
A PC removed from the list while it is unreachable keeps alerting until
its remote alerts are turned off or the phone is paired again; unsubscribing
the topic in ntfy stops the alerts on the phone either way.

## Pausing a macro

When the desktop has a macro pause key configured, the PC's screen shows a
**Pause Macro** / **Resume Macro** button. It asks the PC to press that key,
whether or not interactive mode is on. The PC cannot read the macro tool's
state, so the label only counts the presses made through Neha Captcha.

## Interactive mode

- `interactive: false` (default desktop mode): the app shows the captcha
  image, the two-minute countdown and a note to open the game on the PC or
  turn on **Settings › Phone › Allow answers** there. No typing/tap/drag
  controls are rendered.
- `interactive: true`: a live keyboard, plus tap and drag on the captcha
  image, all sent with the latest `frame_id`. What is typed is entered on the
  PC key by key (there is no answer to send), and opening the keyboard clicks
  the captcha's answer field there. The text field in the app only echoes
  what was typed on the phone; Esc, Tab, Backspace and Enter have buttons,
  and **Confirm** clicks the captcha's confirm button, which the picture
  leaves out. A refusal from the PC is shown in red under the countdown.
  A ring on the picture marks the PC's pointer: the place just touched, then
  what the PC reports with each picture. Controls are disabled when the
  countdown expires or the connection drops.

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
  size-capped), `push` (`topic`: this phone's ntfy topic or null) and
  `result` (`sent`, `stale`, `stream_off`, `focus_mode`, `macro_off`,
  `push_off`, `push_failed`, `needs_admin`, `no_window`, `not_focused`, `invalid`, `error`).
- `ready` and `state` carry the PC settings the phone mirrors: `interactive`,
  `macro` (`none` / `running` / `paused`) and `push_server` (the ntfy server,
  or null while remote alerts are off). `ready` also carries `push_topic`.
  A desktop from before these fields is read as `none` / null.
- **Commands** (interactive only): `click` (x/y normalized 0–1, clamped),
  `drag` (2–64 normalized points, each with optional `t`, milliseconds since
  the touch began), `focus_input` (click the answer field), `confirm` (click
  the confirm button), `text` (1–64
  characters, no control characters) and `key` (`backspace`, `enter`, `tab`
  or `esc`). There are no modifiers or shortcuts.
- A `captcha` picture may carry `pointer` (`{x, y}`, 0–1): the PC's pointer
  when it is over the captcha. Absent or malformed means none is drawn.
- **Commands** (always): `macro_toggle`, `push_register`, `push_unregister`,
  `push_test`.

## CI

`.github/workflows/mobile.yml` runs on push/PR:

- **checks**: `npm ci`, Jest, TypeScript and ESLint.
- **android**: `npm ci`, JDK 21, Android SDK installation and
  `./gradlew assembleRelease`; verifies the embedded JavaScript bundle and
  uploads the standalone release APK as an artifact.
- **ios**: `npm ci`, Ruby/CocoaPods, an iphonesimulator build and an unsigned
  device IPA, both with code signing disabled; uploads the IPA as an artifact.

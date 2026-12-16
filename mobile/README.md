# NexShift mobile

The iOS and Android app. Conventions: [CLAUDE.md](CLAUDE.md).

## Run it locally

Needs **Node 22.13+ or 24.3+** (Expo SDK 58). Check with `node -v`.

1. Start the backend (`cd ../backend && npm run start:dev`, port 3001).
2. Copy `.env.example` to `.env.local` and fill in the Supabase URL and anon key (the same as the web app's).
3. `npm install`, then `npx expo start`:
   - press `i` for the iOS Simulator (needs Xcode),
   - press `a` for an Android emulator (needs Android Studio with an emulator created),
   - or scan the QR code with **Expo Go** on your phone (same Wi-Fi as this computer).

The app finds the backend on the machine running Metro, so the simulator, emulator and your phone all work without setting `EXPO_PUBLIC_API_URL`. Sign in with an account made on the web, or with Google (see below); with `EMAIL_TEST_MODE=true` verification codes are `123456`.

## Google sign-in

In the Supabase dashboard → Authentication → URL Configuration → **Redirect URLs**, add:

- `nexshift://auth/callback` (builds)
- `exp://**` (Expo Go during development; its address includes your computer's IP, which changes)

Google must already be enabled as a provider (the web app uses it). Without these entries Supabase sends people to the web app's Site URL instead of back into the app.

## Sign in with Apple (iOS)

The button appears only on iOS. It needs a development or EAS build: in Expo Go, Apple issues the token for Expo Go's bundle id, which Supabase rejects. Setup:

- Apple Developer: the App ID `com.nexshift.mobile` has the Sign in with Apple capability (`ios.usesAppleSignIn` in `app.json` adds the entitlement).
- Supabase → Authentication → Providers → Apple: enabled, with `com.nexshift.mobile` in **Client IDs**. Native sign-in needs no secret key; add the Services ID and key only if the web app ever offers Apple too.
- People who choose **Hide My Email** get an `@privaterelay.appleid.com` address. Apple forwards mail to it only from registered senders: in Apple Developer → Certificates, IDs & Profiles → Services → **Sign in with Apple for Email Communication**, add `getnexshift.com` and the address emails are sent from (`EMAIL_FROM`). The domain's SPF record must already pass (Resend's setup does that).

## Build it

Builds run on EAS (Expo's build service): `npm i -g eas-cli`, `eas login`, then once `eas init` to link the project.

- `eas build --profile preview --platform android`: an APK to install directly.
- `eas build --profile preview --platform ios`: an ad-hoc build for registered devices (`eas device:create`), or use production + TestFlight.
- `eas build --profile production --platform all`, then `eas submit`: store builds for TestFlight / Play.

Before the first preview or production build: deploy the backend somewhere public and set `EXPO_PUBLIC_API_URL` / `EXPO_PUBLIC_WEB_URL` in `eas.json`, add the Supabase values as EAS environment variables (`eas env:create`), and, for Android, change `com.nexshift.app` in `app.json` to a package name you own (iOS already uses `com.nexshift.mobile`). iOS needs an Apple Developer account; Play needs a Google Play Console account.

## iOS development build (test on your iPhone)

A development build is the app with its native code (Sign in with Apple, the dev menu) but no JavaScript inside: it loads the JS from Metro on your Mac, so code changes still reload instantly. Expo Go can't test Apple sign-in; this can. Profile: `development` in `eas.json` (internal distribution, real devices only).

**Once:**

1. `eas login`, then `eas init` (links the project and writes its id into `app.json`).
2. Add the Supabase values to EAS's **development** environment (the profile reads it), marked plain-text since they're public keys:
   ```bash
   eas env:create --environment development --name EXPO_PUBLIC_SUPABASE_URL --value "https://<project>.supabase.co" --visibility plaintext
   eas env:create --environment development --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value "<supabase anon key>" --visibility plaintext
   ```
3. Replace the two `REPLACE-…` URLs in the `development` profile with the deployed API and web app.
4. Register your iPhone: `eas device:create`, open the link it shows on the iPhone and install the profile (Settings → General → VPN & Device Management).
5. Turn on **Developer Mode** on the iPhone (Settings → Privacy & Security → Developer Mode; it restarts), which iOS 16+ needs to open internal builds.

**Build and install:**

```bash
eas build --profile development --platform ios
```

EAS asks to sign in to Apple and creates the certificate and an ad-hoc provisioning profile with your registered devices (a device added later needs a new build). When it finishes, open the build's link or QR code on the iPhone to install it.

**Run:**

```bash
npx expo start --dev-client
```

Open NexShift on the iPhone (same Wi-Fi as the Mac) and pick the server, or scan the QR code with the Camera.

**Which backend it talks to.** The JS comes from Metro on your Mac, so `EXPO_PUBLIC_*` values come from `.env.local` there, not from `eas.json` (those apply to the JS only in builds that embed it, like `preview` and `production`). With `EXPO_PUBLIC_API_URL` unset, the app calls the backend on your Mac at port 3001; to use the deployed one, set `EXPO_PUBLIC_API_URL` in `.env.local` and restart Metro with `--clear`. Either way the backend must use the same Supabase project as the app.

Rebuild only when native code or config changes (a new native package, `app.json`, the Expo SDK); JS changes just reload.

## Push notifications

The app registers this phone's Expo push token with the backend after sign-in (and removes it on sign-out); the backend sends through Expo's push service, which delivers with the credentials stored in EAS. People choose what they get in Me → Notifications.

- **iOS**: the APNs key is in EAS (`eas credentials -p ios` → Push Notifications). Push needs a development or store build on a real iPhone; Expo Go and the Simulator can't receive it. After adding `expo-notifications`, make a new development build.
- **Android** (not set up yet): create a Firebase project with an Android app for the package in `app.json`, then
  1. put its `google-services.json` in `mobile/`, or add it as an EAS file variable: `eas env:create --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json` (`app.config.js` picks up either);
  2. upload the Firebase service-account key (a secret: don't commit it) with `eas credentials -p android` → Push Notifications: FCM V1;
  3. make a new Android build. No code changes: the app already creates Android's notification channel.
- **Backend**: `EXPO_ACCESS_TOKEN` (needed when Enhanced Security for Push Notifications is on in your Expo account). `PUSH_TRANSPORT=log` makes a backend log instead of sending.

**Testing on your iPhone**: sign in on the development build and allow notifications. Then, from another account on the web, publish a shift for that person, or send them a swap request. Tapping the notification opens the Schedule or Requests tab in that organization. To send a test push by hand, use Expo's push tool (expo.dev/notifications) with the token the backend stored (`push_devices.token`).


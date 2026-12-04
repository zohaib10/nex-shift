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

## Build it

Builds run on EAS (Expo's build service): `npm i -g eas-cli`, `eas login`, then once `eas init` to link the project.

- `eas build --profile preview --platform android`: an APK to install directly.
- `eas build --profile preview --platform ios`: an ad-hoc build for registered devices (`eas device:create`), or use production + TestFlight.
- `eas build --profile production --platform all`, then `eas submit`: store builds for TestFlight / Play.

Before the first preview or production build: deploy the backend somewhere public and set `EXPO_PUBLIC_API_URL` / `EXPO_PUBLIC_WEB_URL` in `eas.json`, add the Supabase values as EAS environment variables (`eas env:create`), and change `com.nexshift.app` in `app.json` to a bundle id you own. iOS needs an Apple Developer account; Play needs a Google Play Console account.

# Hand Help

Three applications share one versioned pickup and drop contract. The Android packages use the existing V3 WebView screens. The Node server serves those screens and owns the data. No npm dependencies or installation step are needed for the demo.

| Workspace | Responsibility |
| --- | --- |
| apps/customer | Customer Android manifest, home, booking, tracking and receipt |
| apps/runner | Runner Android manifest, offer review, collection and handover |
| apps/api | HTTP, event streams, authentication, assignment rules and SQLite |
| packages/mobile | Reusable controls, drawing, login, confirmations, drafts and API client |
| packages/shared | Actions, task stages, input limits and fictional sample |
| android | Shared WebView activity, emulator automation and capture |
| tests | Lifecycle, API, session, module loading and screen controls |

## Run on a Mac

Use Node 22.23.2 or a compatible later release with node:sqlite. From the repository root run npm start and open http://127.0.0.1:4173/ or double-click Start.command. Stop any previous Hand Help server first. The customer and runner are also available at /customer and /runner. Use /runner2 for reassignment checks. Stop with Ctrl+C. This checkout uses its own apps/api/pickup.sqlite.

Choose Create account and register two different fictitious Indian mobile numbers. Use the six-digit codes displayed locally. Alternatively select Use test profile on each side. Go online as the runner. Book a pickup, review it, cancel as the customer, rebook, review and accept. Mark arrival, collection and drop-off. Enter the customer's four-digit code only after handover. Both sides should show delivery. No prices, real GPS or payments are included.

## Build and verify

- npm test runs API, UI control and Android harness tests. Two video tests require FFmpeg and skip if missing.
- npm run build creates both signed test APKs and SHA256SUMS. npm run build:customer and npm run build:runner build individual packages.
- The Mac build uses ANDROID_HOME or ~/Library/Android/sdk, platform 36, build tools 36.0.0 and JDK 17. Set JAVA_HOME for another JDK 17 installation. Local keys under build/ must stay private. A different key cannot update an existing install. Use clean test emulators.
- For manual Android testing start the server and run bash android/install.sh SERIAL customer and bash android/install.sh OTHER_SERIAL runner with your own emulator IDs.
- For automated recording stop the manual server first. Use npm run record or Run-Android.command on the configured Mac. This requires the Pixel_10 AVD template, its system image, Android emulator, platform tools and FFmpeg on PATH, in the existing sibling video project, or specified by FFMPEG. It uses temporary devices on 5580 and 5582, its own test database and local demo signup codes. Inspect runs/ for logs and recordings. Keep test databases private.

## Limits

Use fictitious data and loopback only. Test profile access and simulated Google, Apple and mobile identities are enabled by default. Optional Supabase integration uses HH_AUTH_URL, HH_AUTH_KEY and HH_APPROVED_RUNNERS (JSON mapping approved phone numbers to unique vehicles) in the server environment. Live providers require separate setup and verification. No test APK is signed for distribution. Review docs/Engineering.md and docs/openapi.json before changing the shared API.

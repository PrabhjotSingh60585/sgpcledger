# Firebase AI and Windows desktop setup

## AI setup

The app's chat assistant, invoice and letter scanning, purchase suggestions, academic content, and variance forecast use Firebase AI Logic from the Firebase JavaScript SDK, routed through the Firebase project's Gemini Developer API backend. They do not need an OpenAI or Gemini API secret in Vercel.

The project ID in `src/firebase/config.ts` must match the default Firebase project in `.firebaserc`. Enable Firebase AI Logic for that project and select the Gemini Developer API backend. The model requests run in the signed-in app using the Firebase project configuration already bundled with the app. Do not put a Gemini API key in client code. Access is governed by Firebase project setup, App Check, quota and billing; it is not a key-free public AI service.

For production, configure and enforce Firebase App Check for the web deployment. The desktop app serves its UI from `127.0.0.1:34567`; allow that local origin in the Firebase and App Check configuration used for desktop installs. AI usage remains subject to Firebase project availability, quota, and billing settings.

## Windows desktop data and updates

`npm run electron-build` builds the production Next.js server, packages the Windows installer and standalone executable, then creates `assets/sgpc-ledger-ota-update.zip` and `assets/SGPC Ledger Update.exe`.

The desktop app starts its production server locally at `127.0.0.1:34567`. Electron's persistent browser profile and Firestore offline cache live under the current Windows user's application data directory. They are preserved across app restarts and application updates. The app still uses Firebase for sign-in and cloud synchronization; the local cache is not a complete standalone copy of every server record, and a first sign-in or uncached record requires network access.

The generated updater applies signed-manifest-verified file patches when the release manifest is available. Windows installer and updater binaries are unsigned unless a valid code-signing certificate is available to the build machine.

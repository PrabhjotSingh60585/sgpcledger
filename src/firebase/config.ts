/**
 * Public Firebase web configuration.
 *
 * Configure these NEXT_PUBLIC_* values in Vercel for each deployment
 * environment. Firebase web config is not a service-account secret; access
 * must still be protected with Firebase Auth, Security Rules, and App Check.
 *
 * Defaults are retained for local/desktop compatibility. In Next.js,
 * NEXT_PUBLIC_* values are inlined at build time, so changing them requires
 * a new deployment.
 */
export const firebaseConfig = {
  projectId:
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'studio-2642813347-1f8c4',
  appId:
    process.env.NEXT_PUBLIC_FIREBASE_APP_ID ||
    '1:283737998394:web:155f380353b58b79c26103',
  apiKey:
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY ||
    'AIzaSyDZ1IXO6jIh0B1D2D6W1J9tdb6iohlXH9M',
  authDomain:
    process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ||
    'studio-2642813347-1f8c4.firebaseapp.com',
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || '',
  messagingSenderId:
    process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '283737998394',
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || '',
};

/**
 * Google OAuth client ID is public configuration; OAuth client secrets must
 * remain server-side and must never use a NEXT_PUBLIC_ prefix.
 */
export const googleAuthConfig = {
  clientId:
    process.env.NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID ||
    '136811491156-3d9ej3iaro5m4igaqsbnpd6tks0kk1qo.apps.googleusercontent.com',
  projectId:
    process.env.NEXT_PUBLIC_GOOGLE_OAUTH_PROJECT_ID || 'gen-lang-client-0715316988',
};


export const firebaseConfig = {
  "projectId": "studio-2642813347-1f8c4",
  "appId": "1:283737998394:web:155f380353b58b79c26103",
  "apiKey": "AIzaSyDZ1IXO6jIh0B1D2D6W1J9tdb6iohlXH9M",
  "authDomain": "studio-2642813347-1f8c4.firebaseapp.com",
  "measurementId": "",
  "messagingSenderId": "283737998394"
};

/**
 * Google OAuth 2.0 Configuration
 * Client ID is safe to expose; client secret must NEVER be in client-side code.
 * Configure OAuth credentials server-side only.
 */
export const googleAuthConfig = {
  clientId: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "",
  // clientSecret is intentionally NOT included - must be server-side only
  projectId: process.env.NEXT_PUBLIC_GOOGLE_PROJECT_ID || "",
};

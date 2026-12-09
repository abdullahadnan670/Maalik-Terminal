import { getApps, initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";

export class FirebaseConfigurationError extends Error {
  constructor() {
    super("Firebase web authentication is not configured");
  }
}

export function getFirebaseAuth(): Auth {
  const config = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim(),
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim(),
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim(),
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim(),
  };
  if (Object.values(config).some((value) => !value)) {
    throw new FirebaseConfigurationError();
  }

  const app =
    getApps().find((firebaseApp) => firebaseApp.name === "[DEFAULT]") ?? initializeApp(config);
  const auth = getAuth(app);
  const emulatorHost = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST?.trim();

  if (emulatorHost && !auth.emulatorConfig) {
    const emulatorUrl = /^https?:\/\//i.test(emulatorHost)
      ? emulatorHost
      : `http://${emulatorHost}`;
    connectAuthEmulator(auth, emulatorUrl, {
      disableWarnings: true,
    });
  }

  return auth;
}

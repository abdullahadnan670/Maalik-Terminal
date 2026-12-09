import {
  ServiceUnavailableException,
  UnauthorizedException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { FirebaseIdentity } from './auth.types';

const firebaseAppName = 'maalik-auth';
type FirebaseAdminAppModule = typeof import('firebase-admin/app');
type FirebaseAdminAuthModule = typeof import('firebase-admin/auth');
let firebaseAdminModules:
  | Promise<{
      app: FirebaseAdminAppModule;
      auth: FirebaseAdminAuthModule;
    }>
  | undefined;

const loadFirebaseAdminModules = () => {
  firebaseAdminModules ??= Promise.all([
    import('firebase-admin/app'),
    import('firebase-admin/auth'),
  ]).then(([app, auth]) => ({ app, auth }));
  return firebaseAdminModules;
};

const invalidTokenCodes = new Set([
  'auth/argument-error',
  'auth/id-token-expired',
  'auth/id-token-revoked',
  'auth/invalid-id-token',
  'auth/user-disabled',
  'auth/user-not-found',
]);

export function mapFirebaseAuthError(error: unknown) {
  const code =
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string'
      ? error.code
      : undefined;
  if (!code?.startsWith('auth/')) return undefined;

  if (invalidTokenCodes.has(code)) {
    return new UnauthorizedException(
      'Invalid, expired, or revoked Firebase ID token',
    );
  }
  return new ServiceUnavailableException(
    'Firebase could not verify the ID token',
  );
}

@Injectable()
export class FirebaseAuthService {
  constructor(private readonly config: ConfigService) {}

  async verifyIdToken(token: string): Promise<FirebaseIdentity> {
    const projectId = this.config.get<string>('FIREBASE_PROJECT_ID');
    if (!projectId) {
      throw new ServiceUnavailableException(
        'Firebase authentication is not configured',
      );
    }

    const { app, auth } = await loadFirebaseAdminModules();
    const firebaseApp = this.getFirebaseApp(projectId, app);

    try {
      const decoded = await auth
        .getAuth(firebaseApp)
        .verifyIdToken(token, true);
      const name: unknown = decoded.name;
      return {
        uid: decoded.uid,
        email: decoded.email,
        name: typeof name === 'string' ? name : undefined,
        picture: decoded.picture,
      };
    } catch (error) {
      const mappedError = mapFirebaseAuthError(error);
      if (mappedError) throw mappedError;
      throw error;
    }
  }

  private getFirebaseApp(projectId: string, adminApp: FirebaseAdminAppModule) {
    const existingApp = adminApp
      .getApps()
      .find((app) => app.name === firebaseAppName);
    if (existingApp) return existingApp;

    const emulatorHost = this.config.get<string>('FIREBASE_AUTH_EMULATOR_HOST');
    return adminApp.initializeApp(
      {
        projectId,
        ...(emulatorHost ? {} : { credential: adminApp.applicationDefault() }),
      },
      firebaseAppName,
    );
  }
}

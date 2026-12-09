import {
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  FirebaseAuthService,
  mapFirebaseAuthError,
} from './firebase-auth.service';

describe('FirebaseAuthService', () => {
  const config = { get: jest.fn() };
  const service = new FirebaseAuthService(config as unknown as ConfigService);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('fails explicitly when Firebase is not configured', async () => {
    config.get.mockReturnValue(undefined);

    await expect(service.verifyIdToken('token')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('maps invalid Firebase tokens to unauthorized responses', () => {
    const error = mapFirebaseAuthError({ code: 'auth/id-token-expired' });
    expect(error).toBeInstanceOf(UnauthorizedException);
  });

  it('maps Firebase verifier failures to service unavailable responses', () => {
    const error = mapFirebaseAuthError({ code: 'auth/internal-error' });
    expect(error).toBeInstanceOf(ServiceUnavailableException);
  });

  it('leaves non-Firebase errors unchanged for explicit handling', () => {
    const error = new Error('unexpected failure');
    expect(mapFirebaseAuthError(error)).toBeUndefined();
  });
});

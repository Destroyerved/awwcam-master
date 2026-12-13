import { Request, Response, NextFunction } from 'express';
import { verifyJwtHs256 } from '../utils/crypto.js';
import { userRepository } from '../repositories/user.repository.js';
import { deviceRepository } from '../repositories/device.repository.js';
import { AppError } from '../utils/errors.js';

/**
 * Strict JWT Bearer authentication middleware.
 * Never trusts client-supplied headers like X-Client-ID as authentication.
 */
export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;

  if (!authHeader || typeof authHeader !== 'string') {
    if (req.headers['x-client-id']) {
      return next(
        AppError.unauthorized(
          'X-Client-ID header cannot be used for authentication. Provide a valid Bearer JWT.'
        )
      );
    }
    return next(AppError.unauthorized('Authorization Bearer token is required.'));
  }

  const [scheme, token] = authHeader.split(/\s+/);
  if (!scheme || scheme.toLowerCase() !== 'bearer' || !token) {
    return next(AppError.unauthorized('Invalid Authorization header format. Expected Bearer <token>.'));
  }

  const claims = verifyJwtHs256(token);
  if (!claims) {
    return next(AppError.unauthorized('Invalid or expired access token.'));
  }

  const user = userRepository.findById(claims.sub);
  if (!user) {
    return next(AppError.unauthorized('Authenticated user account no longer exists.'));
  }

  const device = deviceRepository.findById(claims.did, claims.sub);
  if (!device || device.revokedAt !== null) {
    return next(AppError.unauthorized('Device session is invalid or has been revoked.'));
  }

  req.auth = {
    userId: claims.sub,
    deviceId: claims.did,
    tokenId: claims.jti,
  };

  next();
}

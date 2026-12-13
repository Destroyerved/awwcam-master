import { Request, Response, NextFunction } from 'express';

/**
 * Production-hardened HTTP Security Headers Middleware.
 * Protects against MIME-sniffing, clickjacking, cross-site leaks, and unsafe script execution.
 */
export function securityHeadersMiddleware(_req: Request, res: Response, next: NextFunction): void {
  // Prevent MIME sniffing
  res.setHeader('X-Content-Type-Options', 'nosniff');

  // Prevent clickjacking / framing
  res.setHeader('X-Frame-Options', 'DENY');

  // Strict referrer policy
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  // Modern browsers: disable legacy XSS filter which can introduce vulnerabilities
  res.setHeader('X-XSS-Protection', '0');

  // Prevent cross-origin resource leakage
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');

  // Content Security Policy for API server
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: blob:; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' http://localhost:* ws://localhost:*;"
  );

  next();
}

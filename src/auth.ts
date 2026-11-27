import { createHash, timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';

const digest = (value: string): Buffer => createHash('sha256').update(value).digest();

const safeEqual = (a: string, b: string): boolean => timingSafeEqual(digest(a), digest(b));

/** HTTP Basic auth, which Google Ads scheduled customer-list uploads support for HTTPS sources. */
export const basicAuth = (username: string, password: string): RequestHandler => (req, res, next) => {
  const header = req.headers.authorization ?? '';
  const [scheme, encoded] = header.split(' ');
  if (scheme?.toLowerCase() === 'basic' && encoded) {
    const decoded = Buffer.from(encoded, 'base64').toString('utf8');
    const separator = decoded.indexOf(':');
    const user = decoded.slice(0, separator);
    const pass = decoded.slice(separator + 1);
    // evaluate both so timing doesn't reveal which part was wrong
    const userOk = safeEqual(user, username);
    const passOk = safeEqual(pass, password);
    if (separator !== -1 && userOk && passOk) {
      next();
      return;
    }
  }
  res.set('WWW-Authenticate', 'Basic realm="student-list"').status(401).send('Unauthorized');
};

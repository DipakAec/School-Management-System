import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import type { StoredUser, User, UserRole } from '../src/domain/types';

export interface SessionRecord {
  token: string;
  userId: number;
  expiresAt: number;
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const sessions = new Map<string, SessionRecord>();

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function createSession(userId: number): string {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, {
    token,
    userId,
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  return token;
}

export function getSessionUserId(token: string | undefined): number | null {
  if (!token) return null;
  const rec = sessions.get(token);
  if (!rec) return null;
  if (Date.now() > rec.expiresAt) {
    sessions.delete(token);
    return null;
  }
  return rec.userId;
}

export function revokeSession(token: string | undefined): void {
  if (token) sessions.delete(token);
}

export function sanitizeUser(user: StoredUser): User {
  const { password_hash: _ignored, ...safe } = user;
  return safe;
}

export interface AuthenticatedRequest extends Request {
  authUser?: StoredUser;
  authToken?: string;
}

export function createAuthMiddleware(getUserById: (id: number) => StoredUser | undefined) {
  return function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const token = header.slice('Bearer '.length).trim();
    const userId = getSessionUserId(token);
    if (!userId) {
      res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
      return;
    }
    const user = getUserById(userId);
    if (!user || !user.is_active) {
      res.status(401).json({ error: 'Account is inactive or unavailable.' });
      return;
    }
    req.authUser = user;
    req.authToken = token;
    next();
  };
}

export function requireRole(...roles: UserRole[]) {
  return function checkRole(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!roles.includes(req.authUser.role)) {
      res.status(403).json({
        error: `Access denied. Required role: ${roles.join(', ')}.`,
      });
      return;
    }
    next();
  };
}

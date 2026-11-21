import type { NextFunction, Request, Response } from 'express';
import {
  createUserRecord,
  db,
  generateToken,
  getUserById,
  getUserByUsername,
  verifyPassword
} from './db.js';
import type { UserProfile } from '../src/lib/types.js';

export const AUTH_TRUST_PROXY_HEADERS = process.env.AUTH_TRUST_PROXY_HEADERS === 'true';
export const AUTH_HEADER_USER = (process.env.AUTH_HEADER_USER || 'Remote-User').toLowerCase();
export const AUTH_HEADER_EMAIL = (process.env.AUTH_HEADER_EMAIL || 'Remote-Email').toLowerCase();
export const AUTH_HEADER_NAME = (process.env.AUTH_HEADER_NAME || 'Remote-Name').toLowerCase();
export const AUTO_LOGIN_SINGLE_USER = process.env.AUTO_LOGIN_DEFAULT_USER !== 'false';
export const SESSION_COOKIE_NAME = 'dosecraft_session';

export interface AuthedRequest extends Request {
  currentUser?: UserProfile;
  authMethod?: 'authelia' | 'session' | 'basic' | 'auto_local';
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    result[key] = decodeURIComponent(val);
  }
  return result;
}

export function createSessionForUser(userId: string): string {
  const token = generateToken(32);
  const now = new Date();
  const expires = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  db.prepare('INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)').run(
    token,
    userId,
    expires.toISOString(),
    now.toISOString()
  );
  return token;
}

export function setSessionCookie(res: Response, token: string): void {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 30 * 24 * 60 * 60 * 1000
  });
}

export function getUserFromSessionToken(token: string | undefined): UserProfile | null {
  if (!token) return null;
  const row = db
    .prepare('SELECT user_id, expires_at FROM sessions WHERE token = ?')
    .get(token) as unknown as { user_id: string; expires_at: string } | undefined;
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  return getUserById(row.user_id);
}

export function resolveAutheliaUser(req: Request): UserProfile | null {
  if (!AUTH_TRUST_PROXY_HEADERS) return null;
  const remoteUserHeader = req.headers[AUTH_HEADER_USER];
  const remoteUser = Array.isArray(remoteUserHeader) ? remoteUserHeader[0] : remoteUserHeader;
  if (!remoteUser || !remoteUser.trim()) return null;

  const username = remoteUser.trim();
  const emailHeader = req.headers[AUTH_HEADER_EMAIL];
  const nameHeader = req.headers[AUTH_HEADER_NAME];
  const email = (Array.isArray(emailHeader) ? emailHeader[0] : emailHeader) || '';
  const displayName = (Array.isArray(nameHeader) ? nameHeader[0] : nameHeader) || username;

  const existing = getUserByUsername(username);
  if (existing) return existing;

  return createUserRecord({
    username,
    displayName,
    email,
    authProvider: 'authelia'
  });
}

export function resolveOptionalUser(
  req: Request,
  res?: Response
): { user: UserProfile; method: AuthedRequest['authMethod'] } | null {
  // 1. Authelia Forward-Auth Proxy Header SSO
  const autheliaUser = resolveAutheliaUser(req);
  if (autheliaUser) {
    return { user: autheliaUser, method: 'authelia' };
  }

  // 2. Bearer / Cookie Session
  const cookies = parseCookies(req.headers.cookie);
  const authHeader = req.headers.authorization;
  let token = cookies[SESSION_COOKIE_NAME];
  if (!token && authHeader?.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  }
  const sessionUser = getUserFromSessionToken(token);
  if (sessionUser) {
    return { user: sessionUser, method: 'session' };
  }

  // 3. HTTP Basic Auth (supports Authelia / reverse proxy Basic credentials or curl)
  if (authHeader?.startsWith('Basic ')) {
    const encoded = authHeader.slice(6).trim();
    const decoded = Buffer.from(encoded, 'base64').toString('utf8');
    const colonIdx = decoded.indexOf(':');
    if (colonIdx !== -1) {
      const username = decoded.slice(0, colonIdx);
      const password = decoded.slice(colonIdx + 1);
      const found = getUserByUsername(username);
      if (found && verifyPassword(password, found.passwordHash)) {
        return { user: found, method: 'basic' };
      }
    }
  }

  // 4. Convenient local single-user auto-login when only 1 account exists & AUTO_LOGIN_DEFAULT_USER !== 'false'
  if (AUTO_LOGIN_SINGLE_USER && !cookies['dosecraft_logged_out']) {
    const countRow = db.prepare('SELECT COUNT(*) as count FROM users').get() as unknown as { count: number };
    if (countRow.count === 1) {
      const onlyUser = db.prepare('SELECT id FROM users LIMIT 1').get() as unknown as { id: string } | undefined;
      if (onlyUser) {
        const loaded = getUserById(onlyUser.id);
        if (loaded) {
          if (res && !cookies[SESSION_COOKIE_NAME]) {
            setSessionCookie(res, createSessionForUser(loaded.id));
          }
          return { user: loaded, method: 'auto_local' };
        }
      }
    }
  }

  return null;
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const resolved = resolveOptionalUser(req, res);
  if (resolved) {
    req.currentUser = resolved.user;
    req.authMethod = resolved.method;
    next();
    return;
  }

  res.status(401).json({ error: 'Authentication required' });
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (!req.currentUser?.isAdmin) {
      res.status(403).json({ error: 'System administrator privileges required' });
      return;
    }
    next();
  });
}

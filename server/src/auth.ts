import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type { NextFunction, Request, Response } from "express";
import { get } from "./db.js";
import type { Role, User } from "./types.js";

const JWT_SECRET = process.env.JWT_SECRET || "dev-only-secret-change-in-production";
const TOKEN_TTL = "12h";

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: Role;
}

// Make req.user available and typed across all route handlers.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function hashPassword(plain: string): string {
  return bcrypt.hashSync(plain, 10);
}
export function verifyPassword(plain: string, hash: string): boolean {
  return bcrypt.compareSync(plain, hash);
}

export function signToken(user: AuthUser): string {
  return jwt.sign(user, JWT_SECRET, { expiresIn: TOKEN_TTL });
}

function readToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header?.startsWith("Bearer ")) return header.slice(7);
  const cookie = (req as any).cookies?.token;
  return cookie ?? null;
}

/**
 * Populate req.user from the bearer token / cookie if present and the account is
 * still active. This is the single point where identity is resolved — swapping
 * built-in auth for UOB SSO later means replacing token issuance + this resolver.
 */
export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const token = readToken(req);
  if (token) {
    try {
      const payload = jwt.verify(token, JWT_SECRET) as AuthUser & { iat: number };
      const fresh = get<User>("SELECT * FROM users WHERE id = ? AND active = 1", payload.id);
      if (fresh) {
        req.user = {
          id: fresh.id,
          name: fresh.name,
          email: fresh.email,
          role: fresh.role,
        };
      }
    } catch {
      /* invalid/expired token → treated as anonymous */
    }
  }
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  next();
}

export function requireRole(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: "You don't have permission to do that" });
      return;
    }
    next();
  };
}

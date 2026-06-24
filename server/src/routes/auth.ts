import { Router } from "express";
import { get } from "../db.js";
import { signToken, verifyPassword, requireAuth } from "../auth.js";
import { logAudit } from "../audit.js";
import type { User } from "../types.js";

export const authRouter = Router();

authRouter.post("/login", (req, res) => {
  const email = String(req.body?.email ?? "").trim().toLowerCase();
  const password = String(req.body?.password ?? "");
  const user = get<User>("SELECT * FROM users WHERE email = ? AND active = 1", email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: "Invalid email or password" });
  }
  const authUser = { id: user.id, name: user.name, email: user.email, role: user.role };
  const token = signToken(authUser);
  res.cookie("token", token, {
    httpOnly: true,
    sameSite: "lax",
    maxAge: 12 * 60 * 60 * 1000,
  });
  req.user = authUser;
  logAudit(req, { entityType: "session", entityId: user.id, action: "login" });
  res.json({ user: authUser, token });
});

authRouter.post("/logout", (req, res) => {
  res.clearCookie("token");
  res.json({ ok: true });
});

authRouter.get("/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

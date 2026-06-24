import { Router } from "express";
import { all, get, run } from "../db.js";
import { hashPassword, requireRole, requireAuth } from "../auth.js";
import { logAudit } from "../audit.js";
import type { Role, User } from "../types.js";

export const usersRouter = Router();

const ROLES: Role[] = ["admin", "owner", "evaluator", "viewer"];

// Any authenticated user can list users (needed to assign evaluators / show names).
usersRouter.get("/", requireAuth, (_req, res) => {
  res.json(
    all<Omit<User, "password_hash">>(
      "SELECT id, email, name, role, active, created_at FROM users ORDER BY name"
    )
  );
});

// Admin-only user management.
usersRouter.post("/", requireRole("admin"), (req, res) => {
  const email = String(req.body?.email ?? "").trim().toLowerCase();
  const name = String(req.body?.name ?? "").trim();
  const role = String(req.body?.role ?? "evaluator") as Role;
  const password = String(req.body?.password ?? "");
  if (!email || !name) return res.status(400).json({ error: "Name and email are required" });
  if (!ROLES.includes(role)) return res.status(400).json({ error: "Invalid role" });
  if (password.length < 6)
    return res.status(400).json({ error: "Password must be at least 6 characters" });
  if (get("SELECT id FROM users WHERE email = ?", email))
    return res.status(409).json({ error: "A user with that email already exists" });

  const info = run(
    "INSERT INTO users (email, name, role, password_hash) VALUES (?, ?, ?, ?)",
    email,
    name,
    role,
    hashPassword(password)
  );
  logAudit(req, { entityType: "user", entityId: info.lastInsertRowid, action: "create_user", detail: { email, role } });
  res.status(201).json(get("SELECT id, email, name, role, active, created_at FROM users WHERE id = ?", info.lastInsertRowid));
});

usersRouter.put("/:id", requireRole("admin"), (req, res) => {
  const existing = get<User>("SELECT * FROM users WHERE id = ?", req.params.id);
  if (!existing) return res.status(404).json({ error: "User not found" });
  const name = String(req.body?.name ?? existing.name).trim();
  const role = (req.body?.role ?? existing.role) as Role;
  const active = req.body?.active === undefined ? existing.active : req.body.active ? 1 : 0;
  if (!ROLES.includes(role)) return res.status(400).json({ error: "Invalid role" });

  run("UPDATE users SET name = ?, role = ?, active = ? WHERE id = ?", name, role, active, req.params.id);
  if (req.body?.password) {
    if (String(req.body.password).length < 6)
      return res.status(400).json({ error: "Password must be at least 6 characters" });
    run("UPDATE users SET password_hash = ? WHERE id = ?", hashPassword(String(req.body.password)), req.params.id);
  }
  logAudit(req, { entityType: "user", entityId: Number(req.params.id), action: "update_user" });
  res.json(get("SELECT id, email, name, role, active, created_at FROM users WHERE id = ?", req.params.id));
});

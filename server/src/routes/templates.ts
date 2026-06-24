import { Router } from "express";
import { all, get, run } from "../db.js";
import { requireAuth, requireRole } from "../auth.js";
import { logAudit } from "../audit.js";

export const templatesRouter = Router();

templatesRouter.use(requireAuth);

templatesRouter.get("/", (_req, res) => {
  res.json(
    all(
      "SELECT id, name, description, category, is_builtin, created_at FROM templates ORDER BY is_builtin DESC, name"
    )
  );
});

templatesRouter.get("/:id", (req, res) => {
  const t = get<{ definition: string }>("SELECT * FROM templates WHERE id = ?", req.params.id);
  if (!t) return res.status(404).json({ error: "Template not found" });
  res.json({ ...t, definition: JSON.parse(t.definition) });
});

// Only custom templates can be removed; builtins are protected.
templatesRouter.delete("/:id", requireRole("admin", "owner"), (req, res) => {
  const t = get<{ is_builtin: number }>("SELECT is_builtin FROM templates WHERE id = ?", req.params.id);
  if (!t) return res.status(404).json({ error: "Template not found" });
  if (t.is_builtin) return res.status(403).json({ error: "Builtin templates cannot be deleted" });
  run("DELETE FROM templates WHERE id = ?", req.params.id);
  logAudit(req, { entityType: "template", entityId: Number(req.params.id), action: "delete_template" });
  res.status(204).end();
});

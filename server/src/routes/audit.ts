import { Router } from "express";
import { all } from "../db.js";
import { requireAuth, requireRole } from "../auth.js";

export const auditRouter = Router();
auditRouter.use(requireAuth);

// Audit trail for a single RFP — visible to any authenticated user who can see it.
auditRouter.get("/rfps/:rfpId/audit", (req, res) => {
  res.json(
    all(
      `SELECT id, user_name, entity_type, entity_id, action, detail, created_at
       FROM audit_log WHERE rfp_id = ? ORDER BY id DESC LIMIT 500`,
      req.params.rfpId
    )
  );
});

// Global audit trail — admins and auditors (viewers) only.
auditRouter.get("/audit", requireRole("admin", "viewer"), (_req, res) => {
  res.json(
    all(
      `SELECT id, user_name, rfp_id, entity_type, entity_id, action, detail, created_at
       FROM audit_log ORDER BY id DESC LIMIT 1000`
    )
  );
});

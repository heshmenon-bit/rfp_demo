import { run } from "./db.js";
import type { Request } from "express";

/** Append an entry to the immutable audit log. Never throws into the request path. */
export function logAudit(
  req: Request,
  opts: {
    rfpId?: number | null;
    entityType: string;
    entityId?: number | null;
    action: string;
    detail?: unknown;
  }
): void {
  try {
    run(
      `INSERT INTO audit_log (user_id, user_name, rfp_id, entity_type, entity_id, action, detail)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      req.user?.id ?? null,
      req.user?.name ?? "system",
      opts.rfpId ?? null,
      opts.entityType,
      opts.entityId ?? null,
      opts.action,
      opts.detail === undefined ? "" : JSON.stringify(opts.detail)
    );
  } catch (e) {
    console.error("audit log failed", e);
  }
}

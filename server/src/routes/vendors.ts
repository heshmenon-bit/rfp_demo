import { Router } from "express";
import type { Request, Response, NextFunction } from "express";
import multer from "multer";
import { extname, join } from "node:path";
import { createReadStream } from "node:fs";
import { all, get, run, uploadsDir } from "../db.js";
import { requireAuth } from "../auth.js";
import { logAudit } from "../audit.js";
import { buildResponseTemplate, parseResponseTemplate } from "../excel.js";
import type { Rfp, Vendor } from "../types.js";

export const vendorsRouter = Router();
vendorsRouter.use(requireAuth);

const memUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } });
const diskUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadsDir),
    filename: (_req, file, cb) =>
      cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}${extname(file.originalname)}`),
  }),
  limits: { fileSize: 50 * 1024 * 1024 },
});

function rfpOf(rfpId: number | string): Rfp | undefined {
  return get<Rfp>("SELECT * FROM rfps WHERE id = ?", rfpId);
}
function rfpForVendor(vendorId: number | string): Rfp | undefined {
  return get<Rfp>(
    "SELECT r.* FROM rfps r JOIN vendors v ON v.rfp_id = r.id WHERE v.id = ?",
    vendorId
  );
}
function canManage(req: Request, rfp: Rfp): boolean {
  const u = req.user!;
  return u.role === "admin" || (u.role === "owner" && rfp.owner_id === u.id);
}
function requireManageVendor(req: Request, res: Response, next: NextFunction) {
  const rfp = rfpForVendor(req.params.id);
  if (!rfp) return res.status(404).json({ error: "Vendor not found" });
  if (!canManage(req, rfp)) return res.status(403).json({ error: "Only the RFP owner or an admin can do that" });
  (req as any).rfp = rfp;
  next();
}

// ---- vendor CRUD ---------------------------------------------------------

vendorsRouter.get("/rfps/:rfpId/vendors", (req, res) => {
  const rows = all(
    `SELECT v.*,
       (SELECT COUNT(*) FROM responses r WHERE r.vendor_id = v.id) AS response_count,
       (SELECT COUNT(*) FROM documents d WHERE d.vendor_id = v.id) AS document_count
     FROM vendors v WHERE v.rfp_id = ? ORDER BY v.id`,
    req.params.rfpId
  );
  res.json(rows);
});

vendorsRouter.post("/rfps/:rfpId/vendors", (req, res) => {
  const rfp = rfpOf(req.params.rfpId);
  if (!rfp) return res.status(404).json({ error: "RFP not found" });
  if (!canManage(req, rfp)) return res.status(403).json({ error: "Not allowed" });
  const name = String(req.body?.name ?? "").trim();
  if (!name) return res.status(400).json({ error: "Vendor name is required" });
  const info = run(
    "INSERT INTO vendors (rfp_id, name, contact, notes) VALUES (?, ?, ?, ?)",
    rfp.id, name, String(req.body?.contact ?? "").trim(), String(req.body?.notes ?? "").trim()
  );
  logAudit(req, { rfpId: rfp.id, entityType: "vendor", entityId: info.lastInsertRowid, action: "create_vendor", detail: { name } });
  res.status(201).json(get("SELECT * FROM vendors WHERE id = ?", info.lastInsertRowid));
});

vendorsRouter.put("/vendors/:id", requireManageVendor, (req, res) => {
  const v = get<Vendor>("SELECT * FROM vendors WHERE id = ?", req.params.id)!;
  run(
    "UPDATE vendors SET name=?, contact=?, notes=? WHERE id=?",
    String(req.body?.name ?? v.name).trim(),
    String(req.body?.contact ?? v.contact).trim(),
    String(req.body?.notes ?? v.notes).trim(),
    v.id
  );
  logAudit(req, { rfpId: v.rfp_id, entityType: "vendor", entityId: v.id, action: "update_vendor" });
  res.json(get("SELECT * FROM vendors WHERE id = ?", v.id));
});

vendorsRouter.delete("/vendors/:id", requireManageVendor, (req, res) => {
  const v = get<Vendor>("SELECT * FROM vendors WHERE id = ?", req.params.id)!;
  run("DELETE FROM vendors WHERE id = ?", v.id);
  logAudit(req, { rfpId: v.rfp_id, entityType: "vendor", entityId: v.id, action: "delete_vendor", detail: { name: v.name } });
  res.status(204).end();
});

vendorsRouter.post("/vendors/:id/disqualify", requireManageVendor, (req, res) => {
  const v = get<Vendor>("SELECT * FROM vendors WHERE id = ?", req.params.id)!;
  const reason = String(req.body?.reason ?? "").trim() || "Disqualified by evaluator";
  run("UPDATE vendors SET status='disqualified', disqualified_reason=? WHERE id=?", reason, v.id);
  logAudit(req, { rfpId: v.rfp_id, entityType: "vendor", entityId: v.id, action: "disqualify_vendor", detail: { reason } });
  res.json(get("SELECT * FROM vendors WHERE id = ?", v.id));
});

vendorsRouter.post("/vendors/:id/reinstate", requireManageVendor, (req, res) => {
  const v = get<Vendor>("SELECT * FROM vendors WHERE id = ?", req.params.id)!;
  run("UPDATE vendors SET status='active', disqualified_reason='' WHERE id=?", v.id);
  logAudit(req, { rfpId: v.rfp_id, entityType: "vendor", entityId: v.id, action: "reinstate_vendor" });
  res.json(get("SELECT * FROM vendors WHERE id = ?", v.id));
});

// ---- response template export / import ----------------------------------

vendorsRouter.get("/rfps/:rfpId/response-template", async (req, res) => {
  const rfp = rfpOf(req.params.rfpId);
  if (!rfp) return res.status(404).json({ error: "RFP not found" });
  const buf = await buildResponseTemplate(rfp);
  const fname = `${(rfp.code || rfp.title).replace(/[^a-z0-9]+/gi, "_")}_response_template.xlsx`;
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="${fname}"`);
  res.send(buf);
});

vendorsRouter.post("/vendors/:id/import-responses", requireManageVendor, memUpload.single("file"), async (req, res) => {
  const v = get<Vendor>("SELECT * FROM vendors WHERE id = ?", req.params.id)!;
  if (!req.file) return res.status(400).json({ error: "No file uploaded" });
  try {
    const { parsed, unmatched, matched } = await parseResponseTemplate(v.rfp_id, req.file.buffer);
    for (const p of parsed) {
      run(
        `INSERT INTO responses (vendor_id, question_id, response_text, response_value)
         VALUES (?, ?, ?, ?)
         ON CONFLICT (vendor_id, question_id)
         DO UPDATE SET response_text = excluded.response_text, response_value = excluded.response_value`,
        v.id, p.question_id, p.response_text, p.response_value
      );
    }
    logAudit(req, { rfpId: v.rfp_id, entityType: "vendor", entityId: v.id, action: "import_responses", detail: { matched, unmatched, file: req.file.originalname } });
    res.json({ matched, unmatched });
  } catch (e) {
    res.status(400).json({ error: `Could not parse the workbook: ${(e as Error).message}` });
  }
});

// ---- responses (read + manual edit) -------------------------------------

vendorsRouter.get("/vendors/:id/responses", (req, res) => {
  const rows = all(
    `SELECT q.id AS question_id, q.code, q.text, q.response_type, q.is_mandatory,
            s.name AS section_name, s.kind AS section_kind,
            r.response_text, r.response_value
     FROM questions q
     JOIN sections s ON s.id = q.section_id
     JOIN vendors v ON v.rfp_id = s.rfp_id
     LEFT JOIN responses r ON r.question_id = q.id AND r.vendor_id = v.id
     WHERE v.id = ?
     ORDER BY s.sort_order, q.sort_order, q.id`,
    req.params.id
  );
  res.json(rows);
});

vendorsRouter.put("/vendors/:id/responses", requireManageVendor, (req, res) => {
  const v = get<Vendor>("SELECT * FROM vendors WHERE id = ?", req.params.id)!;
  const questionId = Number(req.body?.question_id);
  if (!get("SELECT q.id FROM questions q JOIN sections s ON s.id=q.section_id WHERE q.id=? AND s.rfp_id=?", questionId, v.rfp_id))
    return res.status(400).json({ error: "Question not part of this RFP" });
  const text = String(req.body?.response_text ?? "");
  const value = req.body?.response_value === "" || req.body?.response_value == null ? null : Number(req.body.response_value);
  run(
    `INSERT INTO responses (vendor_id, question_id, response_text, response_value)
     VALUES (?, ?, ?, ?)
     ON CONFLICT (vendor_id, question_id)
     DO UPDATE SET response_text = excluded.response_text, response_value = excluded.response_value`,
    v.id, questionId, text, Number.isFinite(value as number) ? value : null
  );
  res.json(get("SELECT vendor_id, question_id, response_text, response_value FROM responses WHERE vendor_id=? AND question_id=?", v.id, questionId));
});

// ---- proposal documents --------------------------------------------------

vendorsRouter.get("/vendors/:id/documents", (req, res) => {
  res.json(all("SELECT id, original_name, size, uploaded_at FROM documents WHERE vendor_id = ? ORDER BY uploaded_at DESC", req.params.id));
});

vendorsRouter.post("/vendors/:id/documents", requireManageVendor, diskUpload.single("file"), (req, res) => {
  const v = get<Vendor>("SELECT * FROM vendors WHERE id = ?", req.params.id)!;
  if (!req.file) return res.status(400).json({ error: "No file uploaded" });
  const info = run(
    "INSERT INTO documents (vendor_id, filename, original_name, size) VALUES (?, ?, ?, ?)",
    v.id, req.file.filename, req.file.originalname, req.file.size
  );
  logAudit(req, { rfpId: v.rfp_id, entityType: "document", entityId: info.lastInsertRowid, action: "upload_document", detail: { name: req.file.originalname } });
  res.status(201).json(get("SELECT id, original_name, size, uploaded_at FROM documents WHERE id = ?", info.lastInsertRowid));
});

vendorsRouter.get("/documents/:docId/download", (req, res) => {
  const doc = get<{ filename: string; original_name: string }>(
    "SELECT filename, original_name FROM documents WHERE id = ?",
    req.params.docId
  );
  if (!doc) return res.status(404).json({ error: "Document not found" });
  res.setHeader("Content-Disposition", `attachment; filename="${doc.original_name}"`);
  createReadStream(join(uploadsDir, doc.filename)).on("error", () => res.status(404).end()).pipe(res);
});

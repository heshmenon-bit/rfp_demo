import { Router } from "express";
import type { Request, Response, NextFunction } from "express";
import { all, get, run } from "../db.js";
import { requireAuth } from "../auth.js";
import { logAudit } from "../audit.js";
import { applyDefinitionToRfp, rfpToDefinition } from "../questionnaire.js";
import type { Rfp, RfpStatus, Section, Question, TemplateDefinition } from "../types.js";
import { RFP_STATUS_FLOW } from "../types.js";

export const rfpsRouter = Router();

// ---- helpers -------------------------------------------------------------

function loadRfp(req: Request, res: Response): Rfp | null {
  const rfp = get<Rfp>("SELECT * FROM rfps WHERE id = ?", req.params.id ?? req.params.rfpId);
  if (!rfp) {
    res.status(404).json({ error: "RFP not found" });
    return null;
  }
  return rfp;
}

function canManage(req: Request, rfp: Rfp): boolean {
  const u = req.user!;
  return u.role === "admin" || (u.role === "owner" && rfp.owner_id === u.id);
}

// Middleware: require the caller to be admin or the RFP owner.
function requireManage(req: Request, res: Response, next: NextFunction) {
  const rfp = get<Rfp>("SELECT * FROM rfps WHERE id = ?", req.params.id ?? req.params.rfpId);
  if (!rfp) return res.status(404).json({ error: "RFP not found" });
  if (!canManage(req, rfp))
    return res.status(403).json({ error: "Only the RFP owner or an admin can do that" });
  (req as any).rfp = rfp;
  next();
}

// Resolve the owning RFP for a section, attach to req.
function rfpForSection(sectionId: number): Rfp | undefined {
  return get<Rfp>(
    "SELECT r.* FROM rfps r JOIN sections s ON s.rfp_id = r.id WHERE s.id = ?",
    sectionId
  );
}
function rfpForQuestion(questionId: number): Rfp | undefined {
  return get<Rfp>(
    `SELECT r.* FROM rfps r
     JOIN sections s ON s.rfp_id = r.id
     JOIN questions q ON q.section_id = s.id WHERE q.id = ?`,
    questionId
  );
}

// All routes require authentication.
rfpsRouter.use(requireAuth);

// ---- list / read ---------------------------------------------------------

rfpsRouter.get("/", (req, res) => {
  const u = req.user!;
  let rows: any[];
  const base = `
    SELECT r.*, ow.name AS owner_name,
      (SELECT COUNT(*) FROM vendors v WHERE v.rfp_id = r.id) AS vendor_count,
      (SELECT COUNT(*) FROM sections s WHERE s.rfp_id = r.id) AS section_count
    FROM rfps r LEFT JOIN users ow ON ow.id = r.owner_id`;
  if (u.role === "evaluator") {
    rows = all(
      `${base}
       WHERE r.id IN (SELECT rfp_id FROM evaluator_assignments WHERE user_id = ?)
       ORDER BY r.created_at DESC`,
      u.id
    );
  } else {
    rows = all(`${base} ORDER BY r.created_at DESC`);
  }
  res.json(rows);
});

rfpsRouter.get("/:id", (req, res) => {
  const rfp = loadRfp(req, res);
  if (!rfp) return;
  const sections = all<Section>(
    "SELECT * FROM sections WHERE rfp_id = ? ORDER BY sort_order, id",
    rfp.id
  ).map((s) => ({
    ...s,
    questions: all<Question>(
      "SELECT * FROM questions WHERE section_id = ? ORDER BY sort_order, id",
      s.id
    ),
  }));
  const evaluators = all(
    `SELECT u.id, u.name, u.email FROM evaluator_assignments a
     JOIN users u ON u.id = a.user_id WHERE a.rfp_id = ? ORDER BY u.name`,
    rfp.id
  );
  const owner = rfp.owner_id
    ? get("SELECT id, name, email FROM users WHERE id = ?", rfp.owner_id)
    : null;
  res.json({ ...rfp, sections, evaluators, owner });
});

// ---- create / update / delete -------------------------------------------

rfpsRouter.post("/", (req, res) => {
  const u = req.user!;
  if (u.role !== "admin" && u.role !== "owner")
    return res.status(403).json({ error: "Only owners and admins can create RFPs" });

  const title = String(req.body?.title ?? "").trim();
  if (!title) return res.status(400).json({ error: "Title is required" });
  const code = String(req.body?.code ?? "").trim();
  const category = String(req.body?.category ?? "").trim();
  const description = String(req.body?.description ?? "").trim();

  // Optionally instantiate from a template (its definition controls weights/scale).
  let scoreMax = Number(req.body?.score_max) || 5;
  let techW = Number(req.body?.technical_weight);
  let commW = Number(req.body?.commercial_weight);
  let def: TemplateDefinition | null = null;
  if (req.body?.template_id) {
    const tpl = get<{ definition: string }>(
      "SELECT definition FROM templates WHERE id = ?",
      req.body.template_id
    );
    if (!tpl) return res.status(404).json({ error: "Template not found" });
    def = JSON.parse(tpl.definition) as TemplateDefinition;
    scoreMax = def.score_max;
    techW = def.technical_weight;
    commW = def.commercial_weight;
  }
  if (!Number.isFinite(techW)) techW = 70;
  if (!Number.isFinite(commW)) commW = 30;

  const info = run(
    `INSERT INTO rfps (code, title, description, category, owner_id, score_max, technical_weight, commercial_weight)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    code,
    title,
    description,
    category,
    u.id,
    scoreMax,
    techW,
    commW
  );
  if (def) applyDefinitionToRfp(info.lastInsertRowid, def);
  logAudit(req, { rfpId: info.lastInsertRowid, entityType: "rfp", entityId: info.lastInsertRowid, action: "create_rfp", detail: { title, fromTemplate: req.body?.template_id ?? null } });
  res.status(201).json(get("SELECT * FROM rfps WHERE id = ?", info.lastInsertRowid));
});

rfpsRouter.put("/:id", requireManage, (req, res) => {
  const rfp = (req as any).rfp as Rfp;
  const fields = {
    code: String(req.body?.code ?? rfp.code).trim(),
    title: String(req.body?.title ?? rfp.title).trim(),
    description: String(req.body?.description ?? rfp.description).trim(),
    category: String(req.body?.category ?? rfp.category).trim(),
    score_max: Number(req.body?.score_max ?? rfp.score_max) || rfp.score_max,
    technical_weight: Number(req.body?.technical_weight ?? rfp.technical_weight),
    commercial_weight: Number(req.body?.commercial_weight ?? rfp.commercial_weight),
  };
  if (!fields.title) return res.status(400).json({ error: "Title is required" });
  run(
    `UPDATE rfps SET code=?, title=?, description=?, category=?, score_max=?, technical_weight=?, commercial_weight=? WHERE id=?`,
    fields.code, fields.title, fields.description, fields.category,
    fields.score_max, fields.technical_weight, fields.commercial_weight, rfp.id
  );
  logAudit(req, { rfpId: rfp.id, entityType: "rfp", entityId: rfp.id, action: "update_rfp" });
  res.json(get("SELECT * FROM rfps WHERE id = ?", rfp.id));
});

rfpsRouter.delete("/:id", requireManage, (req, res) => {
  const rfp = (req as any).rfp as Rfp;
  run("DELETE FROM rfps WHERE id = ?", rfp.id);
  logAudit(req, { rfpId: rfp.id, entityType: "rfp", entityId: rfp.id, action: "delete_rfp", detail: { title: rfp.title } });
  res.status(204).end();
});

// ---- lifecycle -----------------------------------------------------------

rfpsRouter.post("/:id/status", requireManage, (req, res) => {
  const rfp = (req as any).rfp as Rfp;
  const status = String(req.body?.status) as RfpStatus;
  if (!RFP_STATUS_FLOW.includes(status))
    return res.status(400).json({ error: "Invalid status" });

  let awardedVendor = rfp.awarded_vendor_id;
  if (status === "awarded") {
    awardedVendor = Number(req.body?.awarded_vendor_id) || null;
    if (!awardedVendor)
      return res.status(400).json({ error: "Select the awarded vendor" });
    const v = get("SELECT id FROM vendors WHERE id = ? AND rfp_id = ?", awardedVendor, rfp.id);
    if (!v) return res.status(400).json({ error: "Awarded vendor not found in this RFP" });
  }

  run(
    `UPDATE rfps SET status = ?, awarded_vendor_id = ?,
       issued_at = CASE WHEN ? = 'issued' AND issued_at IS NULL THEN datetime('now') ELSE issued_at END,
       closed_at = CASE WHEN ? = 'closed' THEN datetime('now') ELSE closed_at END
     WHERE id = ?`,
    status, awardedVendor, status, status, rfp.id
  );
  logAudit(req, { rfpId: rfp.id, entityType: "rfp", entityId: rfp.id, action: "status_change", detail: { from: rfp.status, to: status, awardedVendor } });
  res.json(get("SELECT * FROM rfps WHERE id = ?", rfp.id));
});

// ---- sections ------------------------------------------------------------

function structureEditable(rfp: Rfp): boolean {
  return rfp.status === "draft";
}

rfpsRouter.post("/:id/sections", requireManage, (req, res) => {
  const rfp = (req as any).rfp as Rfp;
  if (!structureEditable(rfp))
    return res.status(409).json({ error: "Questionnaire is locked once the RFP is issued" });
  const name = String(req.body?.name ?? "").trim();
  if (!name) return res.status(400).json({ error: "Section name is required" });
  const kind = req.body?.kind === "commercial" ? "commercial" : "technical";
  const weight = Number(req.body?.weight) || 1;
  const order = get<{ n: number }>("SELECT COALESCE(MAX(sort_order),-1)+1 AS n FROM sections WHERE rfp_id = ?", rfp.id)!.n;
  const info = run(
    "INSERT INTO sections (rfp_id, name, description, kind, weight, sort_order) VALUES (?, ?, ?, ?, ?, ?)",
    rfp.id, name, String(req.body?.description ?? "").trim(), kind, weight, order
  );
  logAudit(req, { rfpId: rfp.id, entityType: "section", entityId: info.lastInsertRowid, action: "create_section", detail: { name } });
  res.status(201).json(get("SELECT * FROM sections WHERE id = ?", info.lastInsertRowid));
});

rfpsRouter.put("/sections/:sid", (req, res) => {
  const rfp = rfpForSection(Number(req.params.sid));
  if (!rfp) return res.status(404).json({ error: "Section not found" });
  if (!canManage(req, rfp)) return res.status(403).json({ error: "Not allowed" });
  if (!structureEditable(rfp)) return res.status(409).json({ error: "Questionnaire is locked" });
  const s = get<Section>("SELECT * FROM sections WHERE id = ?", req.params.sid)!;
  run(
    "UPDATE sections SET name=?, description=?, kind=?, weight=? WHERE id=?",
    String(req.body?.name ?? s.name).trim(),
    String(req.body?.description ?? s.description).trim(),
    req.body?.kind === "commercial" ? "commercial" : req.body?.kind === "technical" ? "technical" : s.kind,
    Number(req.body?.weight ?? s.weight),
    s.id
  );
  logAudit(req, { rfpId: rfp.id, entityType: "section", entityId: s.id, action: "update_section" });
  res.json(get("SELECT * FROM sections WHERE id = ?", s.id));
});

rfpsRouter.delete("/sections/:sid", (req, res) => {
  const rfp = rfpForSection(Number(req.params.sid));
  if (!rfp) return res.status(404).json({ error: "Section not found" });
  if (!canManage(req, rfp)) return res.status(403).json({ error: "Not allowed" });
  if (!structureEditable(rfp)) return res.status(409).json({ error: "Questionnaire is locked" });
  run("DELETE FROM sections WHERE id = ?", req.params.sid);
  logAudit(req, { rfpId: rfp.id, entityType: "section", entityId: Number(req.params.sid), action: "delete_section" });
  res.status(204).end();
});

// ---- questions -----------------------------------------------------------

rfpsRouter.post("/sections/:sid/questions", (req, res) => {
  const rfp = rfpForSection(Number(req.params.sid));
  if (!rfp) return res.status(404).json({ error: "Section not found" });
  if (!canManage(req, rfp)) return res.status(403).json({ error: "Not allowed" });
  if (!structureEditable(rfp)) return res.status(409).json({ error: "Questionnaire is locked" });
  const text = String(req.body?.text ?? "").trim();
  if (!text) return res.status(400).json({ error: "Question text is required" });
  const rt = ["scored", "boolean", "text", "price"].includes(req.body?.response_type)
    ? req.body.response_type : "scored";
  const order = get<{ n: number }>("SELECT COALESCE(MAX(sort_order),-1)+1 AS n FROM questions WHERE section_id = ?", req.params.sid)!.n;
  const info = run(
    `INSERT INTO questions (section_id, code, text, guidance, response_type, weight, is_mandatory, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    req.params.sid,
    String(req.body?.code ?? "").trim(),
    text,
    String(req.body?.guidance ?? "").trim(),
    rt,
    Number(req.body?.weight) || 1,
    req.body?.is_mandatory ? 1 : 0,
    order
  );
  logAudit(req, { rfpId: rfp.id, entityType: "question", entityId: info.lastInsertRowid, action: "create_question" });
  res.status(201).json(get("SELECT * FROM questions WHERE id = ?", info.lastInsertRowid));
});

rfpsRouter.put("/questions/:qid", (req, res) => {
  const rfp = rfpForQuestion(Number(req.params.qid));
  if (!rfp) return res.status(404).json({ error: "Question not found" });
  if (!canManage(req, rfp)) return res.status(403).json({ error: "Not allowed" });
  if (!structureEditable(rfp)) return res.status(409).json({ error: "Questionnaire is locked" });
  const q = get<Question>("SELECT * FROM questions WHERE id = ?", req.params.qid)!;
  const rt = ["scored", "boolean", "text", "price"].includes(req.body?.response_type)
    ? req.body.response_type : q.response_type;
  run(
    `UPDATE questions SET code=?, text=?, guidance=?, response_type=?, weight=?, is_mandatory=? WHERE id=?`,
    String(req.body?.code ?? q.code).trim(),
    String(req.body?.text ?? q.text).trim(),
    String(req.body?.guidance ?? q.guidance).trim(),
    rt,
    Number(req.body?.weight ?? q.weight),
    req.body?.is_mandatory === undefined ? q.is_mandatory : req.body.is_mandatory ? 1 : 0,
    q.id
  );
  logAudit(req, { rfpId: rfp.id, entityType: "question", entityId: q.id, action: "update_question" });
  res.json(get("SELECT * FROM questions WHERE id = ?", q.id));
});

rfpsRouter.delete("/questions/:qid", (req, res) => {
  const rfp = rfpForQuestion(Number(req.params.qid));
  if (!rfp) return res.status(404).json({ error: "Question not found" });
  if (!canManage(req, rfp)) return res.status(403).json({ error: "Not allowed" });
  if (!structureEditable(rfp)) return res.status(409).json({ error: "Questionnaire is locked" });
  run("DELETE FROM questions WHERE id = ?", req.params.qid);
  logAudit(req, { rfpId: rfp.id, entityType: "question", entityId: Number(req.params.qid), action: "delete_question" });
  res.status(204).end();
});

// ---- evaluator assignments ----------------------------------------------

rfpsRouter.post("/:id/evaluators", requireManage, (req, res) => {
  const rfp = (req as any).rfp as Rfp;
  const userId = Number(req.body?.user_id);
  const user = get("SELECT id, name FROM users WHERE id = ? AND active = 1", userId);
  if (!user) return res.status(404).json({ error: "User not found" });
  run("INSERT OR IGNORE INTO evaluator_assignments (rfp_id, user_id) VALUES (?, ?)", rfp.id, userId);
  logAudit(req, { rfpId: rfp.id, entityType: "assignment", entityId: userId, action: "assign_evaluator" });
  res.status(201).json(all(
    `SELECT u.id, u.name, u.email FROM evaluator_assignments a
     JOIN users u ON u.id = a.user_id WHERE a.rfp_id = ? ORDER BY u.name`, rfp.id));
});

rfpsRouter.delete("/:id/evaluators/:userId", requireManage, (req, res) => {
  const rfp = (req as any).rfp as Rfp;
  run("DELETE FROM evaluator_assignments WHERE rfp_id = ? AND user_id = ?", rfp.id, req.params.userId);
  logAudit(req, { rfpId: rfp.id, entityType: "assignment", entityId: Number(req.params.userId), action: "unassign_evaluator" });
  res.status(204).end();
});

// ---- save current questionnaire as a reusable template ------------------

rfpsRouter.post("/:id/save-as-template", requireManage, (req, res) => {
  const rfp = (req as any).rfp as Rfp;
  const name = String(req.body?.name ?? rfp.title).trim();
  const def = rfpToDefinition(rfp);
  const info = run(
    "INSERT INTO templates (name, description, category, definition, is_builtin) VALUES (?, ?, ?, ?, 0)",
    name, String(req.body?.description ?? rfp.description).trim(), rfp.category, JSON.stringify(def)
  );
  logAudit(req, { rfpId: rfp.id, entityType: "template", entityId: info.lastInsertRowid, action: "save_as_template", detail: { name } });
  res.status(201).json(get("SELECT id, name, description, category, is_builtin, created_at FROM templates WHERE id = ?", info.lastInsertRowid));
});

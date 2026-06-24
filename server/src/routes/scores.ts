import { Router } from "express";
import type { Request } from "express";
import { all, get, run } from "../db.js";
import { requireAuth } from "../auth.js";
import { logAudit } from "../audit.js";
import type { Question, Rfp } from "../types.js";

export const scoresRouter = Router();
scoresRouter.use(requireAuth);

function isAssignedEvaluator(userId: number, rfpId: number): boolean {
  return !!get("SELECT 1 FROM evaluator_assignments WHERE rfp_id = ? AND user_id = ?", rfpId, userId);
}
function canManage(req: Request, rfp: Rfp): boolean {
  const u = req.user!;
  return u.role === "admin" || (u.role === "owner" && rfp.owner_id === u.id);
}

/** Clamp a submitted score to the valid range for the question type. */
function validateValue(q: Question, scoreMax: number, raw: unknown): number | null {
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  if (q.response_type === "boolean") return n >= 0.5 ? 1 : 0;
  if (q.response_type === "scored") return Math.max(0, Math.min(scoreMax, n));
  return null; // price/text are not scored by evaluators
}

// ---- evaluator's own scores ---------------------------------------------

scoresRouter.get("/rfps/:rfpId/my-scores", (req, res) => {
  const rfp = get<Rfp>("SELECT * FROM rfps WHERE id = ?", req.params.rfpId);
  if (!rfp) return res.status(404).json({ error: "RFP not found" });
  const rows = all(
    "SELECT vendor_id, question_id, value, comment FROM scores WHERE rfp_id = ? AND evaluator_id = ?",
    rfp.id, req.user!.id
  );
  res.json(rows);
});

scoresRouter.put("/scores", (req, res) => {
  const vendorId = Number(req.body?.vendor_id);
  const questionId = Number(req.body?.question_id);
  const q = get<Question>(
    `SELECT q.* FROM questions q JOIN sections s ON s.id = q.section_id WHERE q.id = ?`,
    questionId
  );
  const rfp = get<Rfp>(
    `SELECT r.* FROM rfps r
     JOIN sections s ON s.rfp_id = r.id
     JOIN questions q ON q.section_id = s.id WHERE q.id = ?`,
    questionId
  );
  const vendor = get<{ rfp_id: number }>("SELECT rfp_id FROM vendors WHERE id = ?", vendorId);
  if (!q || !rfp || !vendor || vendor.rfp_id !== rfp.id)
    return res.status(404).json({ error: "Vendor or question not found in the same RFP" });

  const u = req.user!;
  if (!isAssignedEvaluator(u.id, rfp.id) && !canManage(req, rfp))
    return res.status(403).json({ error: "You are not an assigned evaluator for this RFP" });

  const value = validateValue(q, rfp.score_max, req.body?.value);
  if (value === null)
    return res.status(400).json({ error: "This question type is not scored by evaluators" });
  const comment = String(req.body?.comment ?? "").trim();

  run(
    `INSERT INTO scores (rfp_id, vendor_id, question_id, evaluator_id, value, comment, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT (vendor_id, question_id, evaluator_id)
     DO UPDATE SET value = excluded.value, comment = excluded.comment, updated_at = datetime('now')`,
    rfp.id, vendorId, questionId, u.id, value, comment
  );
  res.json({ vendor_id: vendorId, question_id: questionId, value, comment });
});

// ---- consensus / moderation view ----------------------------------------

// Aggregated matrix: every evaluator's score plus the consensus value, per cell.
scoresRouter.get("/rfps/:rfpId/scores-matrix", (req, res) => {
  const rfp = get<Rfp>("SELECT * FROM rfps WHERE id = ?", req.params.rfpId);
  if (!rfp) return res.status(404).json({ error: "RFP not found" });

  const evaluators = all<{ id: number; name: string }>(
    `SELECT u.id, u.name FROM evaluator_assignments a JOIN users u ON u.id = a.user_id
     WHERE a.rfp_id = ? ORDER BY u.name`,
    rfp.id
  );
  const scores = all<{ vendor_id: number; question_id: number; evaluator_id: number; value: number; comment: string }>(
    "SELECT vendor_id, question_id, evaluator_id, value, comment FROM scores WHERE rfp_id = ?",
    rfp.id
  );
  const consensus = all<{ vendor_id: number; question_id: number; value: number; comment: string }>(
    "SELECT vendor_id, question_id, value, comment FROM consensus_scores WHERE rfp_id = ?",
    rfp.id
  );
  res.json({ evaluators, scores, consensus });
});

scoresRouter.put("/consensus", (req, res) => {
  const questionId = Number(req.body?.question_id);
  const vendorId = Number(req.body?.vendor_id);
  const q = get<Question>("SELECT * FROM questions WHERE id = ?", questionId);
  const rfp = get<Rfp>(
    `SELECT r.* FROM rfps r JOIN sections s ON s.rfp_id = r.id
     JOIN questions q ON q.section_id = s.id WHERE q.id = ?`,
    questionId
  );
  const vendor = get<{ rfp_id: number }>("SELECT rfp_id FROM vendors WHERE id = ?", vendorId);
  if (!q || !rfp || !vendor || vendor.rfp_id !== rfp.id)
    return res.status(404).json({ error: "Vendor or question not found" });
  if (!canManage(req, rfp))
    return res.status(403).json({ error: "Only the RFP owner or an admin can set consensus scores" });

  const value = validateValue(q, rfp.score_max, req.body?.value);
  if (value === null)
    return res.status(400).json({ error: "This question type does not take a consensus score" });
  const comment = String(req.body?.comment ?? "").trim();

  run(
    `INSERT INTO consensus_scores (rfp_id, vendor_id, question_id, value, comment, decided_by, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT (vendor_id, question_id)
     DO UPDATE SET value = excluded.value, comment = excluded.comment, decided_by = excluded.decided_by, updated_at = datetime('now')`,
    rfp.id, vendorId, questionId, value, comment, req.user!.id
  );
  logAudit(req, { rfpId: rfp.id, entityType: "consensus", entityId: questionId, action: "set_consensus", detail: { vendorId, value } });
  res.json({ vendor_id: vendorId, question_id: questionId, value, comment });
});

// ---- scoring progress per evaluator -------------------------------------

scoresRouter.get("/rfps/:rfpId/progress", (req, res) => {
  const rfp = get<Rfp>("SELECT * FROM rfps WHERE id = ?", req.params.rfpId);
  if (!rfp) return res.status(404).json({ error: "RFP not found" });

  // Scorable = (scored|boolean) questions × active vendors.
  const scorableQuestions = get<{ n: number }>(
    `SELECT COUNT(*) AS n FROM questions q JOIN sections s ON s.id = q.section_id
     WHERE s.rfp_id = ? AND q.response_type IN ('scored','boolean')`,
    rfp.id
  )!.n;
  const activeVendors = get<{ n: number }>(
    "SELECT COUNT(*) AS n FROM vendors WHERE rfp_id = ? AND status='active'", rfp.id
  )!.n;
  const total = scorableQuestions * activeVendors;

  const evaluators = all<{ id: number; name: string }>(
    `SELECT u.id, u.name FROM evaluator_assignments a JOIN users u ON u.id = a.user_id
     WHERE a.rfp_id = ? ORDER BY u.name`, rfp.id
  );
  const progress = evaluators.map((e) => {
    const done = get<{ n: number }>(
      `SELECT COUNT(*) AS n FROM scores sc
       JOIN vendors v ON v.id = sc.vendor_id AND v.status='active'
       WHERE sc.rfp_id = ? AND sc.evaluator_id = ?`, rfp.id, e.id
    )!.n;
    return { evaluator_id: e.id, name: e.name, done, total };
  });
  res.json({ total, progress });
});

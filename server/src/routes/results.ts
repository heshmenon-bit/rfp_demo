import { Router } from "express";
import { get } from "../db.js";
import { requireAuth } from "../auth.js";
import { computeResults } from "../scoring.js";
import { buildEvaluationReport } from "../excel.js";
import type { Rfp } from "../types.js";

export const resultsRouter = Router();
resultsRouter.use(requireAuth);

resultsRouter.get("/rfps/:rfpId/results", (req, res) => {
  const rfp = get<Rfp>("SELECT * FROM rfps WHERE id = ?", req.params.rfpId);
  if (!rfp) return res.status(404).json({ error: "RFP not found" });
  res.json({
    rfp: {
      id: rfp.id,
      title: rfp.title,
      status: rfp.status,
      score_max: rfp.score_max,
      technical_weight: rfp.technical_weight,
      commercial_weight: rfp.commercial_weight,
      awarded_vendor_id: rfp.awarded_vendor_id,
    },
    results: computeResults(rfp.id),
  });
});

resultsRouter.get("/rfps/:rfpId/report", async (req, res) => {
  const rfp = get<Rfp>("SELECT * FROM rfps WHERE id = ?", req.params.rfpId);
  if (!rfp) return res.status(404).json({ error: "RFP not found" });
  const buf = await buildEvaluationReport(rfp);
  const fname = `${(rfp.code || rfp.title).replace(/[^a-z0-9]+/gi, "_")}_evaluation_report.xlsx`;
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="${fname}"`);
  res.send(buf);
});

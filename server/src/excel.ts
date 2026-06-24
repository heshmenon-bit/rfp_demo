import ExcelJS from "exceljs";
import { all, get } from "./db.js";
import { computeResults } from "./scoring.js";
import type { Question, Rfp, Section } from "./types.js";

interface FlatQuestion extends Question {
  section_name: string;
  section_kind: string;
}

function flatQuestions(rfpId: number): FlatQuestion[] {
  const sections = all<Section>(
    "SELECT * FROM sections WHERE rfp_id = ? ORDER BY sort_order, id",
    rfpId
  );
  const out: FlatQuestion[] = [];
  for (const s of sections) {
    const qs = all<Question>(
      "SELECT * FROM questions WHERE section_id = ? ORDER BY sort_order, id",
      s.id
    );
    for (const q of qs) out.push({ ...q, section_name: s.name, section_kind: s.kind });
  }
  return out;
}

const TYPE_HINT: Record<string, string> = {
  scored: "Free text — narrative response",
  boolean: "Enter Yes or No",
  text: "Free text — informational",
  price: "Enter amount in the Value column",
};

/** Build the standard supplier response template (.xlsx) for an RFP. */
export async function buildResponseTemplate(rfp: Rfp): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "UOB RFP Evaluation Platform";

  const info = wb.addWorksheet("Instructions");
  info.columns = [{ width: 100 }];
  info.addRow([`${rfp.code ? rfp.code + " — " : ""}${rfp.title}`]).font = { bold: true, size: 14 };
  info.addRow([rfp.description || ""]);
  info.addRow([""]);
  info.addRow(["Instructions for suppliers:"]).font = { bold: true };
  [
    "1. Complete the 'Response' column for every question on the Response sheet.",
    "2. For Yes/No questions, enter Yes or No. These may be mandatory eligibility gates.",
    "3. For pricing rows, enter the figure (SGD) in the 'Value (SGD)' column.",
    "4. Do not modify the 'QID', 'Code' or 'Question' columns — they are used for import.",
    "5. Return the completed workbook to the UOB procurement contact.",
  ].forEach((t) => info.addRow([t]));

  const ws = wb.addWorksheet("Response");
  ws.columns = [
    { header: "QID", key: "qid", width: 8 },
    { header: "Section", key: "section", width: 26 },
    { header: "Code", key: "code", width: 10 },
    { header: "Question", key: "question", width: 60 },
    { header: "Type", key: "type", width: 14 },
    { header: "Guidance", key: "guidance", width: 40 },
    { header: "Response", key: "response", width: 50 },
    { header: "Value (SGD)", key: "value", width: 16 },
  ];
  ws.getRow(1).font = { bold: true };
  ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F3A5F" } };
  ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };

  for (const q of flatQuestions(rfp.id)) {
    const row = ws.addRow({
      qid: q.id,
      section: q.section_name,
      code: q.code,
      question: (q.is_mandatory ? "★ MANDATORY — " : "") + q.text,
      type: q.response_type,
      guidance: q.guidance || TYPE_HINT[q.response_type] || "",
      response: "",
      value: "",
    });
    row.alignment = { vertical: "top", wrapText: true };
  }
  ws.views = [{ state: "frozen", ySplit: 1 }];

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf as ArrayBuffer);
}

export interface ParsedResponse {
  question_id: number;
  response_text: string;
  response_value: number | null;
}

/** Parse a completed response workbook back into per-question responses. */
export async function parseResponseTemplate(
  rfpId: number,
  buffer: Buffer
): Promise<{ parsed: ParsedResponse[]; unmatched: number; matched: number }> {
  const wb = new ExcelJS.Workbook();
  // @types/node's generic Buffer vs exceljs's Buffer typing differ; runtime is identical.
  await wb.xlsx.load(buffer as any);
  const ws = wb.getWorksheet("Response") ?? wb.worksheets[wb.worksheets.length - 1];
  if (!ws) return { parsed: [], unmatched: 0, matched: 0 };

  // Map header names → column numbers from the first row.
  const header = ws.getRow(1);
  const colOf: Record<string, number> = {};
  header.eachCell((cell, col) => {
    colOf[String(cell.value ?? "").trim().toLowerCase()] = col;
  });
  const qidCol = colOf["qid"];
  const codeCol = colOf["code"];
  const respCol = colOf["response"];
  const valueCol = colOf["value (sgd)"] ?? colOf["value"];

  // Valid question ids / codes for this RFP, to guard against pasted junk.
  const validById = new Map<number, true>();
  const idByCode = new Map<string, number>();
  for (const q of flatQuestions(rfpId)) {
    validById.set(q.id, true);
    if (q.code) idByCode.set(q.code.toLowerCase(), q.id);
  }

  const parsed: ParsedResponse[] = [];
  let unmatched = 0;
  const cellText = (v: ExcelJS.CellValue): string => {
    if (v == null) return "";
    if (typeof v === "object" && "richText" in (v as any))
      return (v as any).richText.map((r: any) => r.text).join("");
    if (typeof v === "object" && "text" in (v as any)) return String((v as any).text);
    return String(v);
  };

  for (let i = 2; i <= ws.rowCount; i++) {
    const row = ws.getRow(i);
    let qid = qidCol ? Number(cellText(row.getCell(qidCol).value)) : NaN;
    if (!validById.has(qid) && codeCol) {
      const code = cellText(row.getCell(codeCol).value).trim().toLowerCase();
      if (idByCode.has(code)) qid = idByCode.get(code)!;
    }
    if (!validById.has(qid)) {
      if (respCol && cellText(row.getCell(respCol).value).trim()) unmatched++;
      continue;
    }
    const text = respCol ? cellText(row.getCell(respCol).value).trim() : "";
    let value: number | null = null;
    if (valueCol) {
      const raw = cellText(row.getCell(valueCol).value).replace(/[, ]/g, "").trim();
      if (raw !== "") {
        const n = Number(raw);
        if (Number.isFinite(n)) value = n;
      }
    }
    if (text === "" && value === null) continue;
    parsed.push({ question_id: qid, response_text: text, response_value: value });
  }
  return { parsed, unmatched, matched: parsed.length };
}

/** Build a full evaluation report workbook (ranking summary + score detail). */
export async function buildEvaluationReport(rfp: Rfp): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "UOB RFP Evaluation Platform";
  const results = computeResults(rfp.id);

  const summary = wb.addWorksheet("Summary");
  summary.addRow([`${rfp.code ? rfp.code + " — " : ""}${rfp.title}`]).font = { bold: true, size: 14 };
  summary.addRow([`Status: ${rfp.status}    Technical/Commercial: ${rfp.technical_weight}/${rfp.commercial_weight}`]);
  summary.addRow([]);
  const head = summary.addRow(["Rank", "Vendor", "Technical %", "Commercial %", "Overall %", "Status"]);
  head.font = { bold: true };
  const ordered = [...results].sort((a, b) => {
    if (a.disqualified !== b.disqualified) return a.disqualified ? 1 : -1;
    return (b.overall_pct ?? -1) - (a.overall_pct ?? -1);
  });
  for (const r of ordered) {
    summary.addRow([
      r.disqualified ? "—" : r.rank ?? "",
      r.vendor_name,
      r.technical_pct == null ? "" : Number(r.technical_pct.toFixed(1)),
      r.commercial_pct == null ? "" : Number(r.commercial_pct.toFixed(1)),
      r.overall_pct == null ? "" : Number(r.overall_pct.toFixed(1)),
      r.disqualified ? `DISQUALIFIED: ${r.knockout_reasons.join("; ")}` : "Qualified",
    ]);
  }
  summary.columns.forEach((c) => (c.width = 22));
  summary.getColumn(2).width = 30;
  summary.getColumn(6).width = 50;

  const detail = wb.addWorksheet("Score detail");
  const dHead = detail.addRow(["Vendor", "Section", "Code", "Question", "Type", "Effective", "Evaluators"]);
  dHead.font = { bold: true };
  for (const r of results) {
    for (const s of r.sections) {
      for (const q of s.questions) {
        detail.addRow([
          r.vendor_name,
          s.name,
          q.code,
          q.text,
          q.response_type,
          q.effective == null ? "" : Number(q.effective.toFixed(2)),
          q.evaluator_count,
        ]);
      }
    }
  }
  detail.columns.forEach((c) => (c.width = 18));
  detail.getColumn(4).width = 50;

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf as ArrayBuffer);
}

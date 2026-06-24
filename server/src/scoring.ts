import { all, get } from "./db.js";
import type { Question, Rfp, Section, Vendor } from "./types.js";

export interface QuestionResult {
  question_id: number;
  code: string;
  text: string;
  response_type: string;
  is_mandatory: boolean;
  weight: number;
  effective: number | null; // consensus, else avg of evaluator scores, else (for price) the price
  normalized: number | null; // 0..1 contribution, null if not yet scored / not scorable
  evaluator_count: number;
  mandatory_failed: boolean;
}

export interface SectionResult {
  section_id: number;
  name: string;
  kind: "technical" | "commercial";
  weight: number;
  normalized: number | null; // 0..1
  questions: QuestionResult[];
}

export interface VendorResult {
  vendor_id: number;
  vendor_name: string;
  status: string;
  disqualified: boolean;
  knockout_reasons: string[];
  technical_pct: number | null;
  commercial_pct: number | null;
  overall_pct: number | null;
  rank: number | null;
  sections: SectionResult[];
}

interface EffectiveCell {
  value: number | null;
  count: number; // number of evaluator scores contributing
}

/**
 * Effective value for a (vendor, question):
 *   1. consensus value if one has been recorded, else
 *   2. the average of evaluator scores, else
 *   3. null (not yet scored).
 * Price questions are handled separately from response_value, not here.
 */
function buildEffectiveMap(rfpId: number) {
  const consensus = all<{ vendor_id: number; question_id: number; value: number }>(
    "SELECT vendor_id, question_id, value FROM consensus_scores WHERE rfp_id = ?",
    rfpId
  );
  const scores = all<{ vendor_id: number; question_id: number; value: number }>(
    "SELECT vendor_id, question_id, value FROM scores WHERE rfp_id = ?",
    rfpId
  );

  const agg = new Map<string, { sum: number; count: number }>();
  for (const s of scores) {
    const k = `${s.vendor_id}:${s.question_id}`;
    const cur = agg.get(k) ?? { sum: 0, count: 0 };
    cur.sum += s.value;
    cur.count += 1;
    agg.set(k, cur);
  }

  const map = new Map<string, EffectiveCell>();
  for (const [k, v] of agg) {
    map.set(k, { value: v.count ? v.sum / v.count : null, count: v.count });
  }
  // consensus overrides the evaluator average.
  for (const c of consensus) {
    const k = `${c.vendor_id}:${c.question_id}`;
    const existing = map.get(k);
    map.set(k, { value: c.value, count: existing?.count ?? 0 });
  }
  return map;
}

export function computeResults(rfpId: number): VendorResult[] {
  const rfp = get<Rfp>("SELECT * FROM rfps WHERE id = ?", rfpId);
  if (!rfp) return [];

  const sections = all<Section>(
    "SELECT * FROM sections WHERE rfp_id = ? ORDER BY sort_order, id",
    rfpId
  );
  const questionsBySection = new Map<number, Question[]>();
  for (const s of sections) {
    questionsBySection.set(
      s.id,
      all<Question>(
        "SELECT * FROM questions WHERE section_id = ? ORDER BY sort_order, id",
        s.id
      )
    );
  }
  const vendors = all<Vendor>(
    "SELECT * FROM vendors WHERE rfp_id = ? ORDER BY id",
    rfpId
  );
  const responses = all<{ vendor_id: number; question_id: number; response_value: number | null }>(
    `SELECT r.vendor_id, r.question_id, r.response_value
     FROM responses r JOIN vendors v ON v.id = r.vendor_id WHERE v.rfp_id = ?`,
    rfpId
  );
  const responseValue = new Map<string, number | null>();
  for (const r of responses) {
    responseValue.set(`${r.vendor_id}:${r.question_id}`, r.response_value);
  }

  const effective = buildEffectiveMap(rfpId);
  const scoreMax = rfp.score_max || 5;

  // Determine knockouts first (manual disqualification + failed mandatory gates).
  const knockout = new Map<number, string[]>();
  for (const v of vendors) {
    const reasons: string[] = [];
    if (v.status === "disqualified") {
      reasons.push(v.disqualified_reason || "Manually disqualified");
    }
    for (const s of sections) {
      for (const q of questionsBySection.get(s.id) ?? []) {
        if (!q.is_mandatory) continue;
        const cell = effective.get(`${v.id}:${q.id}`);
        if (cell?.value == null) continue; // not yet evaluated → not a knockout yet
        const failed =
          q.response_type === "boolean" ? cell.value < 0.5 : cell.value <= 0;
        if (failed) reasons.push(`Failed mandatory: ${q.code || ""} ${q.text}`.trim());
      }
    }
    if (reasons.length) knockout.set(v.id, reasons);
  }

  // Price normalization uses the lowest price among non-knocked-out vendors.
  const minPrice = new Map<number, number>(); // question_id -> min positive price
  for (const s of sections) {
    for (const q of questionsBySection.get(s.id) ?? []) {
      if (q.response_type !== "price") continue;
      let min = Infinity;
      for (const v of vendors) {
        if (knockout.has(v.id)) continue;
        const val = responseValue.get(`${v.id}:${q.id}`);
        if (val != null && val > 0 && val < min) min = val;
      }
      if (min !== Infinity) minPrice.set(q.id, min);
    }
  }

  const normForQuestion = (vendorId: number, q: Question): number | null => {
    const key = `${vendorId}:${q.id}`;
    if (q.response_type === "text") return null;
    if (q.response_type === "price") {
      const price = responseValue.get(key);
      const min = minPrice.get(q.id);
      if (price == null || price <= 0 || min == null) return null;
      return Math.min(1, min / price);
    }
    const cell = effective.get(key);
    if (cell?.value == null) return null;
    if (q.response_type === "boolean") return Math.max(0, Math.min(1, cell.value));
    return Math.max(0, Math.min(1, cell.value / scoreMax)); // scored
  };

  const results: VendorResult[] = vendors.map((v) => {
    const reasons = knockout.get(v.id) ?? [];
    const disqualified = reasons.length > 0;

    const sectionResults: SectionResult[] = sections.map((s) => {
      const qs = questionsBySection.get(s.id) ?? [];
      const qResults: QuestionResult[] = qs.map((q) => {
        const cell = effective.get(`${v.id}:${q.id}`);
        const normalized = normForQuestion(v.id, q);
        let effVal: number | null;
        if (q.response_type === "price") effVal = responseValue.get(`${v.id}:${q.id}`) ?? null;
        else effVal = cell?.value ?? null;
        const mandatoryFailed =
          q.is_mandatory &&
          cell?.value != null &&
          (q.response_type === "boolean" ? cell.value < 0.5 : cell.value <= 0);
        return {
          question_id: q.id,
          code: q.code,
          text: q.text,
          response_type: q.response_type,
          is_mandatory: !!q.is_mandatory,
          weight: q.weight,
          effective: effVal,
          normalized,
          evaluator_count: cell?.count ?? 0,
          mandatory_failed: !!mandatoryFailed,
        };
      });

      // Weighted average over scorable questions that have a value.
      let wSum = 0;
      let acc = 0;
      for (const qr of qResults) {
        if (qr.normalized == null) continue;
        acc += qr.normalized * qr.weight;
        wSum += qr.weight;
      }
      return {
        section_id: s.id,
        name: s.name,
        kind: s.kind,
        weight: s.weight,
        normalized: wSum > 0 ? acc / wSum : null,
        questions: qResults,
      };
    });

    const aggregate = (kind: "technical" | "commercial"): number | null => {
      let wSum = 0;
      let acc = 0;
      for (const sr of sectionResults) {
        if (sr.kind !== kind || sr.normalized == null) continue;
        acc += sr.normalized * sr.weight;
        wSum += sr.weight;
      }
      return wSum > 0 ? acc / wSum : null;
    };

    const tech = aggregate("technical");
    const comm = aggregate("commercial");

    // Combine using the RFP technical/commercial split; fall back gracefully if
    // one side has no scorable content yet.
    let overall: number | null = null;
    const tw = rfp.technical_weight;
    const cw = rfp.commercial_weight;
    if (tech != null && comm != null && tw + cw > 0) {
      overall = (tech * tw + comm * cw) / (tw + cw);
    } else if (tech != null) overall = tech;
    else if (comm != null) overall = comm;

    return {
      vendor_id: v.id,
      vendor_name: v.name,
      status: v.status,
      disqualified,
      knockout_reasons: reasons,
      technical_pct: tech == null ? null : tech * 100,
      commercial_pct: comm == null ? null : comm * 100,
      overall_pct: overall == null ? null : overall * 100,
      rank: null,
      sections: sectionResults,
    };
  });

  // Rank qualified vendors by overall; disqualified vendors are unranked.
  const ranked = results
    .filter((r) => !r.disqualified && r.overall_pct != null)
    .sort((a, b) => (b.overall_pct ?? 0) - (a.overall_pct ?? 0));
  let lastVal: number | null = null;
  let lastRank = 0;
  ranked.forEach((r, i) => {
    if (lastVal !== null && Math.abs((r.overall_pct ?? 0) - lastVal) < 1e-9) {
      r.rank = lastRank;
    } else {
      r.rank = i + 1;
      lastRank = r.rank;
    }
    lastVal = r.overall_pct ?? 0;
  });

  return results;
}

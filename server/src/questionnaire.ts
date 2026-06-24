import { all, run } from "./db.js";
import type { Section, Question, TemplateDefinition } from "./types.js";

/** Write a template definition's sections and questions into an existing RFP. */
export function applyDefinitionToRfp(rfpId: number, def: TemplateDefinition): void {
  def.sections.forEach((s, si) => {
    const sec = run(
      `INSERT INTO sections (rfp_id, name, description, kind, weight, sort_order)
       VALUES (?, ?, ?, ?, ?, ?)`,
      rfpId,
      s.name,
      s.description ?? "",
      s.kind,
      s.weight,
      si
    );
    s.questions.forEach((q, qi) => {
      run(
        `INSERT INTO questions (section_id, code, text, guidance, response_type, weight, is_mandatory, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        sec.lastInsertRowid,
        q.code ?? "",
        q.text,
        q.guidance ?? "",
        q.response_type,
        q.weight,
        q.is_mandatory ? 1 : 0,
        qi
      );
    });
  });
}

/** Serialise an RFP's current questionnaire back into a reusable template definition. */
export function rfpToDefinition(rfp: {
  score_max: number;
  technical_weight: number;
  commercial_weight: number;
  id: number;
}): TemplateDefinition {
  const sections = all<Section>(
    "SELECT * FROM sections WHERE rfp_id = ? ORDER BY sort_order, id",
    rfp.id
  );
  return {
    score_max: rfp.score_max,
    technical_weight: rfp.technical_weight,
    commercial_weight: rfp.commercial_weight,
    sections: sections.map((s) => ({
      name: s.name,
      description: s.description,
      kind: s.kind,
      weight: s.weight,
      questions: all<Question>(
        "SELECT * FROM questions WHERE section_id = ? ORDER BY sort_order, id",
        s.id
      ).map((q) => ({
        code: q.code,
        text: q.text,
        guidance: q.guidance,
        response_type: q.response_type,
        weight: q.weight,
        is_mandatory: !!q.is_mandatory,
      })),
    })),
  };
}

import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import type { MyScore, RfpDetail, Vendor, VendorResponseRow } from "../types";

const key = (v: number, q: number) => `${v}:${q}`;

export default function ScoringTab({ rfp }: { rfp: RfpDetail }) {
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [activeVendor, setActiveVendor] = useState<number | null>(null);
  const [scores, setScores] = useState<Record<string, MyScore>>({});
  const [responses, setResponses] = useState<Record<number, VendorResponseRow>>({});
  const [error, setError] = useState<string | null>(null);
  const [savedKey, setSavedKey] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [vs, my] = await Promise.all([api.listVendors(rfp.id), api.myScores(rfp.id)]);
        const active = vs.filter((v) => v.status === "active");
        setVendors(active);
        setActiveVendor(active[0]?.id ?? null);
        const map: Record<string, MyScore> = {};
        for (const s of my) map[key(s.vendor_id, s.question_id)] = s;
        setScores(map);
      } catch (e) { setError((e as Error).message); }
    })();
  }, [rfp.id]);

  useEffect(() => {
    if (activeVendor == null) return;
    api.vendorResponses(activeVendor).then((rows) => {
      const map: Record<number, VendorResponseRow> = {};
      for (const r of rows) map[r.question_id] = r;
      setResponses(map);
    }).catch(() => {});
  }, [activeVendor]);

  async function save(vendorId: number, questionId: number, value: number, comment: string) {
    const k = key(vendorId, questionId);
    setScores((s) => ({ ...s, [k]: { vendor_id: vendorId, question_id: questionId, value, comment } }));
    try {
      await api.setScore({ vendor_id: vendorId, question_id: questionId, value, comment });
      setSavedKey(k);
      setTimeout(() => setSavedKey((c) => (c === k ? null : c)), 800);
      setError(null);
    } catch (e) { setError((e as Error).message); }
  }

  const scorableSections = useMemo(
    () => rfp.sections
      .map((s) => ({ ...s, questions: s.questions.filter((q) => q.response_type === "scored" || q.response_type === "boolean") }))
      .filter((s) => s.questions.length > 0),
    [rfp.sections]
  );

  if (vendors.length === 0) return <p className="muted">No active vendors to score.</p>;
  if (scorableSections.length === 0) return <p className="muted">No scorable questions in this questionnaire.</p>;

  return (
    <div className="stack-lg">
      <p className="help-text">
        Score each vendor independently. Your scores are private until the committee moves to consensus.
        Scale: 0–{rfp.score_max}. Mandatory ★ items are pass/fail gates.
      </p>
      {error && <div className="alert-error">{error}</div>}

      <div className="vendor-tabs">
        {vendors.map((v) => (
          <button key={v.id} className={`vendor-tab ${activeVendor === v.id ? "active" : ""}`}
            onClick={() => setActiveVendor(v.id)}>{v.name}</button>
        ))}
      </div>

      {activeVendor != null && scorableSections.map((s) => (
        <section key={s.id} className="panel">
          <h3 className="panel-title">{s.name}</h3>
          <table className="table score-table">
            <thead>
              <tr><th>Question</th><th>Supplier response</th><th className="score-col">Score</th><th>Comment</th></tr>
            </thead>
            <tbody>
              {s.questions.map((q) => {
                const k = key(activeVendor, q.id);
                const cur = scores[k];
                const resp = responses[q.id];
                return (
                  <tr key={q.id} className={savedKey === k ? "row-saved" : ""}>
                    <td>
                      {q.is_mandatory ? <span className="mand-flag">★</span> : null} {q.code} {q.text}
                    </td>
                    <td className="resp-cell">{resp?.response_text || <span className="muted">No response</span>}</td>
                    <td className="score-col">
                      {q.response_type === "boolean" ? (
                        <select className="input input-narrow" value={cur ? String(cur.value) : ""}
                          onChange={(e) => save(activeVendor, q.id, Number(e.target.value), cur?.comment ?? "")}>
                          <option value="">—</option>
                          <option value="1">Pass</option>
                          <option value="0">Fail</option>
                        </select>
                      ) : (
                        <input className="input input-tiny" type="number" min={0} max={rfp.score_max} step={1}
                          value={cur ? cur.value : ""}
                          onChange={(e) => setScores((sc) => ({ ...sc, [k]: { vendor_id: activeVendor, question_id: q.id, value: Number(e.target.value), comment: cur?.comment ?? "" } }))}
                          onBlur={(e) => save(activeVendor, q.id, Number(e.target.value), cur?.comment ?? "")} />
                      )}
                    </td>
                    <td>
                      <input className="input grow" placeholder="Rationale (optional)"
                        defaultValue={cur?.comment ?? ""}
                        onBlur={(e) => save(activeVendor, q.id, cur?.value ?? 0, e.target.value)} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
}

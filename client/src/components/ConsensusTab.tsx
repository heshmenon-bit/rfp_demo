import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import type { RfpDetail, ScoreMatrix, Vendor } from "../types";

export default function ConsensusTab({ rfp }: { rfp: RfpDetail }) {
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [activeVendor, setActiveVendor] = useState<number | null>(null);
  const [matrix, setMatrix] = useState<ScoreMatrix | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    try {
      const [vs, m] = await Promise.all([api.listVendors(rfp.id), api.scoreMatrix(rfp.id)]);
      const active = vs.filter((v) => v.status === "active");
      setVendors(active);
      setActiveVendor((cur) => cur ?? active[0]?.id ?? null);
      setMatrix(m);
    } catch (e) { setError((e as Error).message); }
  }
  useEffect(() => { load(); }, [rfp.id]);

  const scoreLookup = useMemo(() => {
    const m = new Map<string, number>();
    matrix?.scores.forEach((s) => m.set(`${s.vendor_id}:${s.question_id}:${s.evaluator_id}`, s.value));
    return m;
  }, [matrix]);
  const consensusLookup = useMemo(() => {
    const m = new Map<string, number>();
    matrix?.consensus.forEach((c) => m.set(`${c.vendor_id}:${c.question_id}`, c.value));
    return m;
  }, [matrix]);

  async function setConsensus(questionId: number, value: number) {
    if (activeVendor == null) return;
    try {
      await api.setConsensus({ vendor_id: activeVendor, question_id: questionId, value });
      await load();
    } catch (e) { setError((e as Error).message); }
  }

  const scorable = rfp.sections
    .map((s) => ({ ...s, questions: s.questions.filter((q) => q.response_type === "scored" || q.response_type === "boolean") }))
    .filter((s) => s.questions.length > 0);

  if (!matrix) return <p className="muted">Loading…</p>;
  if (vendors.length === 0) return <p className="muted">No active vendors.</p>;
  const evaluators = matrix.evaluators;

  return (
    <div className="stack-lg">
      <p className="help-text">
        Review each evaluator's independent score and agree a consensus value. The consensus overrides
        the average in the final result. Mandatory ★ items: a consensus of Fail disqualifies the vendor.
      </p>
      {error && <div className="alert-error">{error}</div>}
      {evaluators.length === 0 && <div className="alert-warn">No evaluators assigned — assign them on the Overview tab.</div>}

      <div className="vendor-tabs">
        {vendors.map((v) => (
          <button key={v.id} className={`vendor-tab ${activeVendor === v.id ? "active" : ""}`}
            onClick={() => setActiveVendor(v.id)}>{v.name}</button>
        ))}
      </div>

      {activeVendor != null && scorable.map((s) => (
        <section key={s.id} className="panel">
          <h3 className="panel-title">{s.name}</h3>
          <div className="matrix-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Question</th>
                  {evaluators.map((e) => <th key={e.id} className="num">{e.name}</th>)}
                  <th className="num">Avg</th>
                  <th className="num">Consensus</th>
                </tr>
              </thead>
              <tbody>
                {s.questions.map((q) => {
                  const vals = evaluators
                    .map((e) => scoreLookup.get(`${activeVendor}:${q.id}:${e.id}`))
                    .filter((v): v is number => v !== undefined);
                  const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
                  const cons = consensusLookup.get(`${activeVendor}:${q.id}`);
                  const diverged = vals.length > 1 && Math.max(...vals) - Math.min(...vals) >= (q.response_type === "boolean" ? 1 : 2);
                  return (
                    <tr key={q.id} className={diverged ? "row-diverged" : ""}>
                      <td>{q.is_mandatory ? <span className="mand-flag">★</span> : null} {q.code} {q.text}</td>
                      {evaluators.map((e) => {
                        const val = scoreLookup.get(`${activeVendor}:${q.id}:${e.id}`);
                        return <td key={e.id} className="num">{val === undefined ? "—" : q.response_type === "boolean" ? (val ? "Pass" : "Fail") : val}</td>;
                      })}
                      <td className="num">{avg === null ? "—" : avg.toFixed(1)}</td>
                      <td className="num">
                        {q.response_type === "boolean" ? (
                          <select className="input input-narrow" value={cons === undefined ? "" : String(cons)}
                            onChange={(e) => setConsensus(q.id, Number(e.target.value))}>
                            <option value="">—</option>
                            <option value="1">Pass</option>
                            <option value="0">Fail</option>
                          </select>
                        ) : (
                          <input className="input input-tiny" type="number" min={0} max={rfp.score_max}
                            defaultValue={cons ?? ""} placeholder={avg !== null ? avg.toFixed(1) : ""}
                            onBlur={(e) => e.target.value !== "" && setConsensus(q.id, Number(e.target.value))} />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}

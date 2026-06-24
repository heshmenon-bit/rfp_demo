import { useEffect, useState } from "react";
import { api } from "../api";
import type { RfpDetail, ResultsResponse, VendorResult } from "../types";

export default function ResultsTab({ rfp, isManager, reload }: { rfp: RfpDetail; isManager: boolean; reload: () => Promise<void> }) {
  const [data, setData] = useState<ResultsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);

  async function load() {
    try { setData(await api.results(rfp.id)); setError(null); }
    catch (e) { setError((e as Error).message); }
  }
  useEffect(() => { load(); }, [rfp.id, rfp.status]);

  async function award(v: VendorResult) {
    if (!confirm(`Award this RFP to "${v.vendor_name}"? This sets the RFP status to Awarded.`)) return;
    try { await api.setStatus(rfp.id, "awarded", v.vendor_id); await reload(); await load(); }
    catch (e) { setError((e as Error).message); }
  }

  if (error) return <div className="alert-error">{error}</div>;
  if (!data) return <p className="muted">Calculating…</p>;

  const qualified = data.results.filter((r) => !r.disqualified).sort((a, b) => (b.overall_pct ?? -1) - (a.overall_pct ?? -1));
  const disqualified = data.results.filter((r) => r.disqualified);
  const maxOverall = qualified[0]?.overall_pct ?? 0;
  const pct = (n: number | null) => (n == null ? "—" : `${n.toFixed(1)}%`);

  return (
    <div className="stack-lg">
      <div className="results-head">
        <p className="help-text no-margin">
          Weighted result: {data.rfp.technical_weight}% technical + {data.rfp.commercial_weight}% commercial.
          Commercial price questions are normalised (lowest price scores highest).
        </p>
        <a className="btn btn-ghost btn-sm" href={`/api/rfps/${rfp.id}/report`}>↓ Export report (.xlsx)</a>
      </div>

      {qualified.length === 0 ? (
        <p className="muted">No qualified vendors scored yet.</p>
      ) : (
        <div className="ranking">
          {qualified.map((r) => (
            <div key={r.vendor_id} className={`rank-card ${data.rfp.awarded_vendor_id === r.vendor_id ? "awarded" : ""}`}>
              <div className="rank-row" onClick={() => setExpanded(expanded === r.vendor_id ? null : r.vendor_id)}>
                <span className={`rank-badge rank-${r.rank}`}>#{r.rank}</span>
                <span className="rank-name">
                  {r.vendor_name}
                  {data.rfp.awarded_vendor_id === r.vendor_id && <span className="award-tag">★ Awarded</span>}
                </span>
                <span className="rank-bar-wrap">
                  <span className="rank-bar" style={{ width: `${maxOverall ? ((r.overall_pct ?? 0) / maxOverall) * 100 : 0}%` }} />
                </span>
                <span className="rank-scores">
                  <span className="rank-score">{pct(r.overall_pct)}</span>
                  <span className="rank-sub">T {pct(r.technical_pct)} · C {pct(r.commercial_pct)}</span>
                </span>
              </div>

              {expanded === r.vendor_id && (
                <div className="breakdown-wrap">
                  {r.sections.map((s) => (
                    <table key={s.section_id} className="table breakdown">
                      <thead>
                        <tr>
                          <th>{s.name} <span className="muted">({s.kind})</span></th>
                          <th className="num">Effective</th>
                          <th className="num">Weight</th>
                          <th className="num">Normalised</th>
                        </tr>
                      </thead>
                      <tbody>
                        {s.questions.map((q) => (
                          <tr key={q.question_id} className={q.mandatory_failed ? "row-fail" : ""}>
                            <td>{q.is_mandatory ? <span className="mand-flag">★</span> : null} {q.code} {q.text}</td>
                            <td className="num">{q.effective == null ? "—" : q.effective.toFixed(2)}</td>
                            <td className="num">{q.weight}</td>
                            <td className="num">{q.normalized == null ? "—" : `${(q.normalized * 100).toFixed(0)}%`}</td>
                          </tr>
                        ))}
                        <tr className="table-footer">
                          <td>Section score</td><td></td><td></td>
                          <td className="num">{s.normalized == null ? "—" : `${(s.normalized * 100).toFixed(0)}%`}</td>
                        </tr>
                      </tbody>
                    </table>
                  ))}
                  {isManager && rfp.status !== "closed" && (
                    <button className="btn btn-primary btn-sm" onClick={() => award(r)}>Award to {r.vendor_name}</button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {disqualified.length > 0 && (
        <section className="stack">
          <h3 className="section-heading">Disqualified</h3>
          {disqualified.map((r) => (
            <div key={r.vendor_id} className="panel disq-card">
              <strong>{r.vendor_name}</strong>
              <ul className="reasons">
                {r.knockout_reasons.map((reason, i) => <li key={i}>{reason}</li>)}
              </ul>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

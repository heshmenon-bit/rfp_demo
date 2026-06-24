import { useEffect, useState } from "react";
import { api } from "../api";
import {
  RFP_STATUS_FLOW, STATUS_LABEL,
  type RfpDetail, type RfpStatus, type User,
} from "../types";

interface Props {
  rfp: RfpDetail;
  isManager: boolean;
  reload: () => Promise<void>;
}

export default function OverviewTab({ rfp, isManager, reload }: Props) {
  const [users, setUsers] = useState<User[]>([]);
  const [progress, setProgress] = useState<{ name: string; done: number; total: number }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  // edit form
  const [form, setForm] = useState({
    title: rfp.title, code: rfp.code, category: rfp.category, description: rfp.description,
    technical_weight: rfp.technical_weight, commercial_weight: rfp.commercial_weight, score_max: rfp.score_max,
  });

  useEffect(() => {
    api.listUsers().then(setUsers).catch(() => {});
    api.progress(rfp.id).then((p) => setProgress(p.progress)).catch(() => {});
  }, [rfp.id]);

  async function changeStatus(status: RfpStatus) {
    if (status === "awarded") {
      alert("To award, go to the Results tab and select the winning vendor.");
      return;
    }
    try {
      await api.setStatus(rfp.id, status);
      await reload();
    } catch (e) { setError((e as Error).message); }
  }

  async function saveMeta(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.updateRfp(rfp.id, { ...form });
      setEditing(false);
      await reload();
    } catch (e) { setError((e as Error).message); }
  }

  async function assign(userId: number) {
    if (!userId) return;
    await api.assignEvaluator(rfp.id, userId);
    await reload();
  }
  async function unassign(userId: number) {
    await api.unassignEvaluator(rfp.id, userId);
    await reload();
  }

  async function saveTemplate() {
    const name = prompt("Template name:", rfp.title);
    if (!name) return;
    await api.saveAsTemplate(rfp.id, name);
    alert("Saved as a reusable template.");
  }

  const assignedIds = new Set(rfp.evaluators.map((e) => e.id));
  const assignable = users.filter((u) => u.active !== 0 && !assignedIds.has(u.id));

  return (
    <div className="stack-lg">
      {error && <div className="alert-error">{error}</div>}

      {/* Lifecycle */}
      <section className="panel">
        <div className="panel-head">
          <h2 className="panel-title no-margin">Lifecycle</h2>
        </div>
        <ol className="stepper">
          {RFP_STATUS_FLOW.map((s) => {
            const idx = RFP_STATUS_FLOW.indexOf(s);
            const cur = RFP_STATUS_FLOW.indexOf(rfp.status);
            const state = idx < cur ? "done" : idx === cur ? "current" : "future";
            return (
              <li key={s} className={`step step-${state}`}>
                <span className="step-dot" />
                <span className="step-label">{STATUS_LABEL[s]}</span>
              </li>
            );
          })}
        </ol>
        {isManager && (
          <div className="status-actions">
            <label className="muted">Set status:</label>
            <select className="input input-narrow" value={rfp.status}
              onChange={(e) => changeStatus(e.target.value as RfpStatus)}>
              {RFP_STATUS_FLOW.map((s) => (
                <option key={s} value={s}>{STATUS_LABEL[s]}</option>
              ))}
            </select>
            <button className="btn btn-ghost btn-sm" onClick={saveTemplate}>Save as template</button>
          </div>
        )}
      </section>

      <div className="cols-2">
        {/* Details */}
        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title no-margin">Details</h2>
            {isManager && !editing && (
              <button className="btn btn-ghost btn-sm" onClick={() => setEditing(true)}>Edit</button>
            )}
          </div>
          {editing ? (
            <form onSubmit={saveMeta} className="stack">
              <label className="field"><span>Title</span>
                <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
              <div className="form-grid-2">
                <label className="field"><span>Code</span>
                  <input className="input" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} /></label>
                <label className="field"><span>Category</span>
                  <input className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></label>
                <label className="field"><span>Technical weight %</span>
                  <input className="input" type="number" value={form.technical_weight}
                    onChange={(e) => setForm({ ...form, technical_weight: Number(e.target.value) })} /></label>
                <label className="field"><span>Commercial weight %</span>
                  <input className="input" type="number" value={form.commercial_weight}
                    onChange={(e) => setForm({ ...form, commercial_weight: Number(e.target.value) })} /></label>
                <label className="field"><span>Score scale (max)</span>
                  <input className="input" type="number" value={form.score_max}
                    onChange={(e) => setForm({ ...form, score_max: Number(e.target.value) })} /></label>
              </div>
              <label className="field"><span>Description</span>
                <textarea className="input" rows={3} value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
              <div className="row-gap">
                <button className="btn btn-primary" type="submit">Save</button>
                <button className="btn btn-ghost" type="button" onClick={() => setEditing(false)}>Cancel</button>
              </div>
            </form>
          ) : (
            <dl className="detail-list">
              <div><dt>Owner</dt><dd>{rfp.owner?.name ?? "—"}</dd></div>
              <div><dt>Category</dt><dd>{rfp.category || "—"}</dd></div>
              <div><dt>Technical / Commercial</dt><dd>{rfp.technical_weight}% / {rfp.commercial_weight}%</dd></div>
              <div><dt>Score scale</dt><dd>0 – {rfp.score_max}</dd></div>
              <div><dt>Description</dt><dd>{rfp.description || "—"}</dd></div>
            </dl>
          )}
        </section>

        {/* Evaluation committee */}
        <section className="panel">
          <h2 className="panel-title">Evaluation committee</h2>
          {rfp.evaluators.length === 0 ? (
            <p className="muted">No evaluators assigned yet.</p>
          ) : (
            <ul className="chip-list">
              {rfp.evaluators.map((e) => (
                <li key={e.id} className="person-chip">
                  <span>{e.name}</span>
                  {isManager && (
                    <button className="chip-x" onClick={() => unassign(e.id)} title="Remove">×</button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {isManager && assignable.length > 0 && (
            <select className="input" value="" onChange={(e) => assign(Number(e.target.value))}>
              <option value="">+ Assign evaluator…</option>
              {assignable.map((u) => (
                <option key={u.id} value={u.id}>{u.name} ({u.role})</option>
              ))}
            </select>
          )}

          <h3 className="subhead">Scoring progress</h3>
          {progress.length === 0 ? (
            <p className="muted">No progress yet.</p>
          ) : (
            <div className="stack">
              {progress.map((p) => (
                <div key={p.name} className="progress-row">
                  <span className="progress-name">{p.name}</span>
                  <span className="progress-bar-wrap">
                    <span className="progress-bar" style={{ width: `${p.total ? (p.done / p.total) * 100 : 0}%` }} />
                  </span>
                  <span className="progress-num">{p.done}/{p.total}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

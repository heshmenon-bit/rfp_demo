import { useState } from "react";
import { api } from "../api";
import type { Question, RfpDetail, Section, SectionKind, ResponseType } from "../types";

interface Props {
  rfp: RfpDetail;
  isManager: boolean;
  reload: () => Promise<void>;
}

const TYPES: ResponseType[] = ["scored", "boolean", "text", "price"];

export default function QuestionnaireTab({ rfp, isManager, reload }: Props) {
  const editable = isManager && rfp.status === "draft";
  const [error, setError] = useState<string | null>(null);
  const [newSection, setNewSection] = useState({ name: "", kind: "technical" as SectionKind, weight: 1 });

  const wrap = (fn: () => Promise<unknown>) => async () => {
    try { await fn(); await reload(); setError(null); }
    catch (e) { setError((e as Error).message); }
  };

  async function addSection(e: React.FormEvent) {
    e.preventDefault();
    if (!newSection.name.trim()) return;
    await wrap(() => api.addSection(rfp.id, newSection))();
    setNewSection({ name: "", kind: "technical", weight: 1 });
  }

  const technical = rfp.sections.filter((s) => s.kind === "technical");
  const commercial = rfp.sections.filter((s) => s.kind === "commercial");

  return (
    <div className="stack-lg">
      {!editable && (
        <p className="help-text">
          {rfp.status === "draft"
            ? "Read-only — only the RFP owner or an admin can edit the questionnaire."
            : "The questionnaire is locked because the RFP has been issued."}
        </p>
      )}
      {error && <div className="alert-error">{error}</div>}

      {(["technical", "commercial"] as SectionKind[]).map((kind) => {
        const sections = kind === "technical" ? technical : commercial;
        const total = sections.reduce((s, x) => s + x.weight, 0);
        return (
          <section key={kind} className="stack">
            <h2 className="section-heading">
              {kind === "technical" ? "Technical evaluation" : "Commercial evaluation"}
              <span className="muted"> · {kind === "technical" ? rfp.technical_weight : rfp.commercial_weight}% of overall</span>
            </h2>
            {sections.length === 0 && <p className="muted">No {kind} sections.</p>}
            {sections.map((s) => (
              <SectionBlock key={s.id} section={s} totalWeight={total} scoreMax={rfp.score_max}
                editable={editable} wrap={wrap} reload={reload} setError={setError} />
            ))}
          </section>
        );
      })}

      {editable && (
        <section className="panel">
          <h2 className="panel-title">Add section</h2>
          <form onSubmit={addSection} className="form-row">
            <input className="input grow" placeholder="Section name" value={newSection.name}
              onChange={(e) => setNewSection({ ...newSection, name: e.target.value })} />
            <select className="input" value={newSection.kind}
              onChange={(e) => setNewSection({ ...newSection, kind: e.target.value as SectionKind })}>
              <option value="technical">Technical</option>
              <option value="commercial">Commercial</option>
            </select>
            <input className="input input-narrow" type="number" step="1" min="0" placeholder="Weight"
              value={newSection.weight} onChange={(e) => setNewSection({ ...newSection, weight: Number(e.target.value) })} />
            <button className="btn btn-primary" type="submit">Add</button>
          </form>
        </section>
      )}
    </div>
  );
}

function SectionBlock({
  section, totalWeight, scoreMax, editable, wrap, reload, setError,
}: {
  section: Section;
  totalWeight: number;
  scoreMax: number;
  editable: boolean;
  wrap: (fn: () => Promise<unknown>) => () => Promise<void>;
  reload: () => Promise<void>;
  setError: (s: string | null) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [nq, setNq] = useState({ code: "", text: "", response_type: "scored" as ResponseType, weight: 1, is_mandatory: false });

  async function addQuestion(e: React.FormEvent) {
    e.preventDefault();
    if (!nq.text.trim()) return;
    try {
      await api.addQuestion(section.id, nq);
      setNq({ code: "", text: "", response_type: "scored", weight: 1, is_mandatory: false });
      setAdding(false);
      await reload();
    } catch (e) { setError((e as Error).message); }
  }

  const share = totalWeight > 0 ? ((section.weight / totalWeight) * 100).toFixed(0) : "—";

  return (
    <div className="panel">
      <div className="panel-head">
        <h3 className="panel-title no-margin">
          {section.name} <span className="muted">· {share}% of {section.kind}</span>
        </h3>
        {editable && (
          <div className="row-gap">
            <input className="input input-tiny" type="number" defaultValue={section.weight}
              title="Section weight"
              onBlur={(e) => wrap(() => api.updateSection(section.id, { weight: Number(e.target.value) }))()} />
            <button className="btn btn-ghost btn-sm"
              onClick={() => { if (confirm(`Delete section "${section.name}"?`)) wrap(() => api.deleteSection(section.id))(); }}>
              Delete
            </button>
          </div>
        )}
      </div>

      {section.questions.length === 0 ? (
        <p className="muted">No questions.</p>
      ) : (
        <table className="table">
          <thead>
            <tr><th>Code</th><th>Question</th><th>Type</th><th className="num">Weight</th>
              <th className="num">Mandatory</th>{editable && <th></th>}</tr>
          </thead>
          <tbody>
            {section.questions.map((q) => (
              <QuestionRow key={q.id} q={q} editable={editable} wrap={wrap} reload={reload} setError={setError} />
            ))}
          </tbody>
        </table>
      )}

      {editable && (
        adding ? (
          <form onSubmit={addQuestion} className="form-row inset">
            <input className="input input-narrow" placeholder="Code" value={nq.code}
              onChange={(e) => setNq({ ...nq, code: e.target.value })} />
            <input className="input grow" placeholder="Question text" value={nq.text}
              onChange={(e) => setNq({ ...nq, text: e.target.value })} />
            <select className="input" value={nq.response_type}
              onChange={(e) => setNq({ ...nq, response_type: e.target.value as ResponseType })}>
              {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <input className="input input-tiny" type="number" step="0.5" min="0" value={nq.weight}
              onChange={(e) => setNq({ ...nq, weight: Number(e.target.value) })} />
            <label className="check"><input type="checkbox" checked={nq.is_mandatory}
              onChange={(e) => setNq({ ...nq, is_mandatory: e.target.checked })} /> Mandatory</label>
            <button className="btn btn-primary btn-sm" type="submit">Add</button>
            <button className="btn btn-ghost btn-sm" type="button" onClick={() => setAdding(false)}>Cancel</button>
          </form>
        ) : (
          <button className="btn btn-ghost btn-sm" onClick={() => setAdding(true)}>+ Add question</button>
        )
      )}
      {section.questions.some((q) => q.response_type === "scored") && (
        <p className="help-text">Scored questions use the 0–{scoreMax} scale.</p>
      )}
    </div>
  );
}

function QuestionRow({
  q, editable, wrap, reload, setError,
}: {
  q: Question;
  editable: boolean;
  wrap: (fn: () => Promise<unknown>) => () => Promise<void>;
  reload: () => Promise<void>;
  setError: (s: string | null) => void;
}) {
  const save = async (patch: Record<string, unknown>) => {
    try { await api.updateQuestion(q.id, patch); await reload(); }
    catch (e) { setError((e as Error).message); }
  };
  if (!editable) {
    return (
      <tr>
        <td>{q.code}</td>
        <td>{q.is_mandatory ? <span className="mand-flag">★</span> : null} {q.text}</td>
        <td><span className="type-chip">{q.response_type}</span></td>
        <td className="num">{q.weight}</td>
        <td className="num">{q.is_mandatory ? "Yes" : "—"}</td>
      </tr>
    );
  }
  return (
    <tr>
      <td><input className="input input-narrow" defaultValue={q.code} onBlur={(e) => save({ code: e.target.value })} /></td>
      <td><input className="input grow" defaultValue={q.text} onBlur={(e) => save({ text: e.target.value })} /></td>
      <td>
        <select className="input" defaultValue={q.response_type} onChange={(e) => save({ response_type: e.target.value })}>
          {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      </td>
      <td className="num"><input className="input input-tiny" type="number" step="0.5" defaultValue={q.weight}
        onBlur={(e) => save({ weight: Number(e.target.value) })} /></td>
      <td className="num"><input type="checkbox" defaultChecked={!!q.is_mandatory}
        onChange={(e) => save({ is_mandatory: e.target.checked })} /></td>
      <td className="num"><button className="btn btn-ghost btn-sm"
        onClick={() => { if (confirm("Delete question?")) wrap(() => api.deleteQuestion(q.id))(); }}>Delete</button></td>
    </tr>
  );
}

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import type { Rfp, TemplateSummary } from "../types";
import StatusBadge from "../components/StatusBadge";

export default function RfpList() {
  const { can } = useAuth();
  const [rfps, setRfps] = useState<Rfp[]>([]);
  const [templates, setTemplates] = useState<TemplateSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);

  // new RFP form
  const [title, setTitle] = useState("");
  const [code, setCode] = useState("");
  const [category, setCategory] = useState("");
  const [templateId, setTemplateId] = useState<string>("");

  async function load() {
    try {
      const [r, t] = await Promise.all([api.listRfps(), api.listTemplates()]);
      setRfps(r);
      setTemplates(t);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      await api.createRfp({
        title: title.trim(),
        code: code.trim(),
        category: category.trim(),
        template_id: templateId ? Number(templateId) : undefined,
      });
      setTitle(""); setCode(""); setCategory(""); setTemplateId("");
      setShowNew(false);
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function remove(rfp: Rfp) {
    if (!confirm(`Delete "${rfp.title}" and all its data? This cannot be undone.`)) return;
    await api.deleteRfp(rfp.id);
    await load();
  }

  return (
    <div className="stack-lg">
      <div className="page-head">
        <div>
          <h1 className="page-title">RFP Evaluations</h1>
          <p className="muted">Technology supplier evaluations and selection.</p>
        </div>
        {can("admin", "owner") && (
          <button className="btn btn-primary" onClick={() => setShowNew((s) => !s)}>
            {showNew ? "Cancel" : "+ New RFP"}
          </button>
        )}
      </div>

      {showNew && (
        <section className="panel">
          <h2 className="panel-title">Create RFP</h2>
          <form onSubmit={create} className="stack">
            <div className="form-grid-2">
              <label className="field">
                <span>Title *</span>
                <input className="input" value={title} onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. RFP for DevSecOps Cloud" />
              </label>
              <label className="field">
                <span>Reference code</span>
                <input className="input" value={code} onChange={(e) => setCode(e.target.value)}
                  placeholder="RFP-2026-001" />
              </label>
              <label className="field">
                <span>Category</span>
                <input className="input" value={category} onChange={(e) => setCategory(e.target.value)}
                  placeholder="Cloud & Platform" />
              </label>
              <label className="field">
                <span>Start from template</span>
                <select className="input" value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
                  <option value="">Blank questionnaire</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}{t.is_builtin ? " (builtin)" : ""}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div>
              <button className="btn btn-primary" type="submit">Create RFP</button>
            </div>
          </form>
        </section>
      )}

      {error && <div className="alert-error">{error}</div>}

      {loading ? (
        <p className="muted">Loading…</p>
      ) : rfps.length === 0 ? (
        <p className="muted">No RFPs yet.</p>
      ) : (
        <div className="card-grid">
          {rfps.map((rfp) => (
            <div key={rfp.id} className="card">
              <Link to={`/rfps/${rfp.id}`} className="card-link">
                <div className="card-top">
                  {rfp.code && <span className="code-chip">{rfp.code}</span>}
                  <StatusBadge status={rfp.status} />
                </div>
                <h3 className="card-title">{rfp.title}</h3>
                {rfp.category && <p className="card-desc">{rfp.category}</p>}
                <div className="card-meta">
                  <span>{rfp.section_count ?? 0} sections</span>
                  <span>·</span>
                  <span>{rfp.vendor_count ?? 0} vendors</span>
                  {rfp.owner_name && (<><span>·</span><span>{rfp.owner_name}</span></>)}
                </div>
              </Link>
              {can("admin", "owner") && (
                <button className="btn btn-ghost btn-sm card-delete" onClick={() => remove(rfp)}>
                  Delete
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import type { RfpDetail, Vendor, VendorResponseRow } from "../types";

export default function VendorsTab({ rfp, isManager }: { rfp: RfpDetail; isManager: boolean }) {
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);

  async function load() {
    try { setVendors(await api.listVendors(rfp.id)); setError(null); }
    catch (e) { setError((e as Error).message); }
  }
  useEffect(() => { load(); }, [rfp.id]);

  async function addVendor(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await api.addVendor(rfp.id, { name: name.trim(), contact: contact.trim() });
      setName(""); setContact("");
      await load();
    } catch (e) { setError((e as Error).message); }
  }

  return (
    <div className="stack-lg">
      <div className="results-head">
        <p className="help-text no-margin">
          Suppliers respond using the standard template; upload each completed file to auto-populate responses.
        </p>
        <a className="btn btn-ghost btn-sm" href={`/api/rfps/${rfp.id}/response-template`}>
          ↓ Download response template
        </a>
      </div>

      {error && <div className="alert-error">{error}</div>}

      {isManager && (
        <section className="panel">
          <h2 className="panel-title">Add vendor</h2>
          <form onSubmit={addVendor} className="form-row">
            <input className="input grow" placeholder="Vendor / supplier name" value={name}
              onChange={(e) => setName(e.target.value)} />
            <input className="input grow" placeholder="Contact (optional)" value={contact}
              onChange={(e) => setContact(e.target.value)} />
            <button className="btn btn-primary" type="submit">Add</button>
          </form>
        </section>
      )}

      {vendors.length === 0 ? (
        <p className="muted">No vendors yet.</p>
      ) : (
        <div className="stack">
          {vendors.map((v) => (
            <VendorRow key={v.id} vendor={v} isManager={isManager}
              open={openId === v.id} onToggle={() => setOpenId(openId === v.id ? null : v.id)}
              onChanged={load} />
          ))}
        </div>
      )}
    </div>
  );
}

function VendorRow({
  vendor, isManager, open, onToggle, onChanged,
}: {
  vendor: Vendor;
  isManager: boolean;
  open: boolean;
  onToggle: () => void;
  onChanged: () => Promise<void>;
}) {
  const [responses, setResponses] = useState<VendorResponseRow[]>([]);
  const [docs, setDocs] = useState<{ id: number; original_name: string; size: number }[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const docRef = useRef<HTMLInputElement>(null);

  async function loadDetail() {
    setResponses(await api.vendorResponses(vendor.id));
    setDocs(await api.listDocuments(vendor.id));
  }
  useEffect(() => { if (open) loadDetail().catch((e) => setError((e as Error).message)); }, [open]);

  async function onImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const r = await api.importResponses(vendor.id, file);
      setMsg(`Imported ${r.matched} responses${r.unmatched ? `, ${r.unmatched} unmatched row(s) skipped` : ""}.`);
      await loadDetail();
      await onChanged();
    } catch (err) { setError((err as Error).message); }
    finally { if (importRef.current) importRef.current.value = ""; }
  }

  async function onUploadDoc(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try { await api.uploadDocument(vendor.id, file); await loadDetail(); await onChanged(); }
    catch (err) { setError((err as Error).message); }
    finally { if (docRef.current) docRef.current.value = ""; }
  }

  async function disqualify() {
    const reason = prompt("Reason for disqualification:");
    if (reason === null) return;
    await api.disqualifyVendor(vendor.id, reason);
    await onChanged();
  }
  async function reinstate() { await api.reinstateVendor(vendor.id); await onChanged(); }
  async function remove() {
    if (!confirm(`Delete vendor "${vendor.name}"?`)) return;
    await api.deleteVendor(vendor.id);
    await onChanged();
  }

  async function editResponse(row: VendorResponseRow, field: "response_text" | "response_value", value: string) {
    await api.setResponse(vendor.id, {
      question_id: row.question_id,
      response_text: field === "response_text" ? value : row.response_text ?? "",
      response_value: field === "response_value" ? value : row.response_value ?? "",
    });
    await loadDetail();
  }

  return (
    <div className="panel vendor-row">
      <div className="vendor-head" onClick={onToggle}>
        <div>
          <span className="vendor-name">{vendor.name}</span>
          {vendor.status === "disqualified" && <span className="status-badge status-closed">Disqualified</span>}
        </div>
        <div className="vendor-meta">
          <span>{vendor.response_count ?? 0} responses</span>
          <span>·</span>
          <span>{vendor.document_count ?? 0} docs</span>
          <span className="expand-caret">{open ? "▾" : "▸"}</span>
        </div>
      </div>

      {open && (
        <div className="vendor-detail">
          {error && <div className="alert-error">{error}</div>}
          {msg && <div className="alert-ok">{msg}</div>}
          {vendor.disqualified_reason && (
            <div className="alert-warn">Disqualified: {vendor.disqualified_reason}</div>
          )}

          {isManager && (
            <div className="toolbar">
              <button className="btn btn-ghost btn-sm" onClick={() => importRef.current?.click()}>↑ Import responses (.xlsx)</button>
              <input ref={importRef} type="file" accept=".xlsx" hidden onChange={onImport} />
              <button className="btn btn-ghost btn-sm" onClick={() => docRef.current?.click()}>↑ Upload document</button>
              <input ref={docRef} type="file" hidden onChange={onUploadDoc} />
              {vendor.status === "active"
                ? <button className="btn btn-ghost btn-sm" onClick={disqualify}>Disqualify</button>
                : <button className="btn btn-ghost btn-sm" onClick={reinstate}>Reinstate</button>}
              <button className="btn btn-ghost btn-sm danger" onClick={remove}>Delete</button>
            </div>
          )}

          {docs.length > 0 && (
            <div className="doc-list">
              {docs.map((d) => (
                <a key={d.id} className="doc-chip" href={`/api/documents/${d.id}/download`}>
                  📎 {d.original_name}
                </a>
              ))}
            </div>
          )}

          <h4 className="subhead">Responses</h4>
          {responses.length === 0 ? (
            <p className="muted">No questions / responses.</p>
          ) : (
            <table className="table">
              <thead>
                <tr><th>Code</th><th>Question</th><th>Response</th><th className="num">Value</th></tr>
              </thead>
              <tbody>
                {responses.map((r) => (
                  <tr key={r.question_id}>
                    <td>{r.code}</td>
                    <td>{r.is_mandatory ? <span className="mand-flag">★</span> : null} {r.text}
                      <div className="cell-sub">{r.section_name}</div></td>
                    <td>
                      {isManager ? (
                        <input className="input grow" defaultValue={r.response_text ?? ""}
                          onBlur={(e) => editResponse(r, "response_text", e.target.value)} />
                      ) : (r.response_text || <span className="muted">—</span>)}
                    </td>
                    <td className="num">
                      {r.response_type === "price" ? (
                        isManager ? (
                          <input className="input input-tiny" type="number" defaultValue={r.response_value ?? ""}
                            onBlur={(e) => editResponse(r, "response_value", e.target.value)} />
                        ) : (r.response_value ?? "—")
                      ) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from "react";
import { api } from "../api";
import type { AuditEntry } from "../types";

export default function AuditTab({ rfpId }: { rfpId: number }) {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.rfpAudit(rfpId).then(setEntries).catch((e) => setError((e as Error).message));
  }, [rfpId]);

  if (error) return <div className="alert-error">{error}</div>;

  return (
    <div className="stack">
      <p className="help-text">Immutable record of every action taken on this RFP.</p>
      {entries.length === 0 ? (
        <p className="muted">No activity recorded yet.</p>
      ) : (
        <table className="table">
          <thead>
            <tr><th>When</th><th>User</th><th>Action</th><th>Entity</th><th>Detail</th></tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.id}>
                <td className="nowrap muted">{e.created_at}</td>
                <td>{e.user_name}</td>
                <td><span className="type-chip">{e.action}</span></td>
                <td className="muted">{e.entity_type}{e.entity_id ? ` #${e.entity_id}` : ""}</td>
                <td className="cell-sub">{e.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

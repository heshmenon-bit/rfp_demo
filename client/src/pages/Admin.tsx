import { useEffect, useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth";
import type { AuditEntry, Role, TemplateSummary, User } from "../types";

const ROLES: Role[] = ["admin", "owner", "evaluator", "viewer"];

export default function Admin() {
  const { can } = useAuth();
  const isAdmin = can("admin");
  return (
    <div className="stack-lg">
      <h1 className="page-title">Administration</h1>
      {isAdmin && <UsersPanel />}
      {isAdmin && <TemplatesPanel />}
      <GlobalAuditPanel />
    </div>
  );
}

function UsersPanel() {
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", email: "", role: "evaluator" as Role, password: "" });

  async function load() { try { setUsers(await api.listUsers()); } catch (e) { setError((e as Error).message); } }
  useEffect(() => { load(); }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.createUser(form);
      setForm({ name: "", email: "", role: "evaluator", password: "" });
      await load();
    } catch (e) { setError((e as Error).message); }
  }
  async function toggleActive(u: User) {
    await api.updateUser(u.id, { active: u.active ? 0 : 1 });
    await load();
  }
  async function changeRole(u: User, role: Role) {
    await api.updateUser(u.id, { role });
    await load();
  }

  return (
    <section className="panel">
      <h2 className="panel-title">Users &amp; roles</h2>
      {error && <div className="alert-error">{error}</div>}
      <table className="table">
        <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th></tr></thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <td className="cell-strong">{u.name}</td>
              <td className="muted">{u.email}</td>
              <td>
                <select className="input input-narrow" value={u.role} onChange={(e) => changeRole(u, e.target.value as Role)}>
                  {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </td>
              <td>
                <button className="btn btn-ghost btn-sm" onClick={() => toggleActive(u)}>
                  {u.active ? "Active" : "Disabled"}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3 className="subhead">Add user</h3>
      <form onSubmit={create} className="form-row">
        <input className="input grow" placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <input className="input grow" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <select className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
          {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
        <input className="input" type="password" placeholder="Password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        <button className="btn btn-primary" type="submit">Add</button>
      </form>
    </section>
  );
}

function TemplatesPanel() {
  const [templates, setTemplates] = useState<TemplateSummary[]>([]);
  async function load() { setTemplates(await api.listTemplates()); }
  useEffect(() => { load().catch(() => {}); }, []);
  async function remove(t: TemplateSummary) {
    if (!confirm(`Delete template "${t.name}"?`)) return;
    await api.deleteTemplate(t.id);
    await load();
  }
  return (
    <section className="panel">
      <h2 className="panel-title">Questionnaire templates</h2>
      <table className="table">
        <thead><tr><th>Name</th><th>Category</th><th>Type</th><th></th></tr></thead>
        <tbody>
          {templates.map((t) => (
            <tr key={t.id}>
              <td className="cell-strong">{t.name}</td>
              <td className="muted">{t.category}</td>
              <td>{t.is_builtin ? <span className="type-chip">builtin</span> : <span className="type-chip">custom</span>}</td>
              <td className="num">
                {!t.is_builtin && <button className="btn btn-ghost btn-sm" onClick={() => remove(t)}>Delete</button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function GlobalAuditPanel() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api.globalAudit().then(setEntries).catch((e) => setError((e as Error).message));
  }, []);
  return (
    <section className="panel">
      <h2 className="panel-title">Global audit trail</h2>
      {error && <div className="alert-error">{error}</div>}
      <table className="table">
        <thead><tr><th>When</th><th>User</th><th>RFP</th><th>Action</th><th>Detail</th></tr></thead>
        <tbody>
          {entries.map((e) => (
            <tr key={e.id}>
              <td className="nowrap muted">{e.created_at}</td>
              <td>{e.user_name}</td>
              <td className="muted">{e.rfp_id ?? "—"}</td>
              <td><span className="type-chip">{e.action}</span></td>
              <td className="cell-sub">{e.detail}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

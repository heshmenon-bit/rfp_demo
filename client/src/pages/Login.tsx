import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth";

const DEMO = [
  ["Admin", "admin@uob.com", "admin123"],
  ["RFP Owner", "owner@uob.com", "owner123"],
  ["Evaluator", "eval1@uob.com", "eval123"],
  ["Viewer", "viewer@uob.com", "view123"],
];

export default function Login() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("admin@uob.com");
  const [password, setPassword] = useState("admin123");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (user) {
    navigate("/");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email.trim().toLowerCase(), password);
      navigate("/");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="login-brand">
          <span className="brand-mark">◇</span> UOB RFP Evaluation
        </div>
        <p className="muted login-sub">Technology supplier evaluation platform</p>
        <form onSubmit={submit} className="stack">
          <label className="field">
            <span>Email</span>
            <input className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
          </label>
          <label className="field">
            <span>Password</span>
            <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          {error && <div className="alert-error">{error}</div>}
          <button className="btn btn-primary btn-block" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <div className="demo-accounts">
          <span className="muted">Demo accounts (click to fill):</span>
          <div className="demo-grid">
            {DEMO.map(([label, em, pw]) => (
              <button
                key={em}
                className="demo-chip"
                onClick={() => { setEmail(em); setPassword(pw); }}
                type="button"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

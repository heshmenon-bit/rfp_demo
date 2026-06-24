import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "./auth";

const ROLE_LABEL: Record<string, string> = {
  admin: "Administrator",
  owner: "RFP Owner",
  evaluator: "Evaluator",
  viewer: "Viewer / Auditor",
};

export default function AppLayout() {
  const { user, logout, can } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate("/login");
  }

  return (
    <div className="app">
      <header className="app-header">
        <Link to="/" className="brand">
          <span className="brand-mark">◇</span>
          <span>UOB RFP Evaluation</span>
        </Link>
        <nav className="top-nav">
          <NavLink to="/" end className={({ isActive }) => (isActive ? "active" : "")}>
            RFPs
          </NavLink>
          {can("admin", "viewer") && (
            <NavLink to="/admin" className={({ isActive }) => (isActive ? "active" : "")}>
              Admin
            </NavLink>
          )}
        </nav>
        <div className="user-box">
          <div className="user-meta">
            <span className="user-name">{user?.name}</span>
            <span className="user-role">{ROLE_LABEL[user?.role ?? ""]}</span>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={handleLogout}>
            Sign out
          </button>
        </div>
      </header>
      <main className="app-main">
        <Outlet />
      </main>
    </div>
  );
}

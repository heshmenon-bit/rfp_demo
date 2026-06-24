import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import type { RfpDetail } from "../types";
import StatusBadge from "../components/StatusBadge";
import OverviewTab from "../components/OverviewTab";
import QuestionnaireTab from "../components/QuestionnaireTab";
import VendorsTab from "../components/VendorsTab";
import ScoringTab from "../components/ScoringTab";
import ConsensusTab from "../components/ConsensusTab";
import ResultsTab from "../components/ResultsTab";
import AuditTab from "../components/AuditTab";

type TabKey = "overview" | "questionnaire" | "vendors" | "scoring" | "consensus" | "results" | "audit";

export default function RfpWorkspace() {
  const { rfpId } = useParams();
  const id = Number(rfpId);
  const { user, can } = useAuth();
  const [rfp, setRfp] = useState<RfpDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey>("overview");

  const reload = useCallback(async () => {
    try {
      setRfp(await api.getRfp(id));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);

  useEffect(() => { reload(); }, [reload]);

  if (error) {
    return (
      <div className="stack">
        <div className="alert-error">{error}</div>
        <Link to="/" className="btn btn-ghost">← Back to RFPs</Link>
      </div>
    );
  }
  if (!rfp) return <p className="muted">Loading…</p>;

  const isManager = can("admin") || (can("owner") && rfp.owner_id === user?.id);
  const isEvaluator = rfp.evaluators.some((e) => e.id === user?.id);

  const tabs: { key: TabKey; label: string; show: boolean }[] = [
    { key: "overview", label: "Overview", show: true },
    { key: "questionnaire", label: "Questionnaire", show: true },
    { key: "vendors", label: "Vendors & Responses", show: true },
    { key: "scoring", label: "My Scoring", show: isEvaluator || isManager },
    { key: "consensus", label: "Consensus", show: isManager },
    { key: "results", label: "Results", show: true },
    { key: "audit", label: "Audit", show: true },
  ];

  return (
    <div className="stack-lg">
      <div>
        <Link to="/" className="back-link">← All RFPs</Link>
        <div className="workspace-title-row">
          <div>
            <h1 className="workspace-title">
              {rfp.code && <span className="code-chip">{rfp.code}</span>} {rfp.title}
            </h1>
            {rfp.category && <p className="muted">{rfp.category}</p>}
          </div>
          <StatusBadge status={rfp.status} />
        </div>
      </div>

      <nav className="tabs">
        {tabs.filter((t) => t.show).map((t) => (
          <button key={t.key} className={`tab ${tab === t.key ? "tab-active" : ""}`} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </nav>

      <div className="tab-panel">
        {tab === "overview" && <OverviewTab rfp={rfp} isManager={isManager} reload={reload} />}
        {tab === "questionnaire" && <QuestionnaireTab rfp={rfp} isManager={isManager} reload={reload} />}
        {tab === "vendors" && <VendorsTab rfp={rfp} isManager={isManager} />}
        {tab === "scoring" && <ScoringTab rfp={rfp} />}
        {tab === "consensus" && isManager && <ConsensusTab rfp={rfp} />}
        {tab === "results" && <ResultsTab rfp={rfp} isManager={isManager} reload={reload} />}
        {tab === "audit" && <AuditTab rfpId={rfp.id} />}
      </div>
    </div>
  );
}

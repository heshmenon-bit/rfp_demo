# UOB RFP Evaluation Platform

An end-to-end web application for running technology **supplier evaluations** — built
for UOB-style RFPs (e.g. Agile Professional Services, DevSecOps Cloud, AI in SDM uplift).

It covers the full lifecycle: author a weighted questionnaire, register suppliers,
import their responses from a standard Excel template, have an evaluation committee
score independently, agree a consensus, apply mandatory knock-out gates, fold in a
normalised commercial (price) score, and produce a ranked recommendation with a full
audit trail and Excel report.

## Quick start (Windows)

The easiest way — **double-click in `rfp-tool/`:**

| File | What it does |
|------|--------------|
| **`run-rfp.cmd`** | Builds (first time) and runs the app as **one process on http://localhost:4000**. Keep the window open; close it to stop. |
| **`run-rfp-hidden.vbs`** | Same, but **no console window** — runs in the background and opens your browser. |
| **`stop-rfp.cmd`** | Stops the background server (use with the hidden launcher). |
| **`build-rfp.cmd`** | Re-installs deps and rebuilds. Run after any source-code change. |

First run takes a minute (install + build); after that it starts in seconds.
Open **http://localhost:4000**.

### Demo logins (click-to-fill on the sign-in page)

| Role | Email | Password |
|------|-------|----------|
| Administrator | `admin@uob.com` | `admin123` |
| RFP Owner | `owner@uob.com` | `owner123` |
| Evaluator | `eval1@uob.com` / `eval2@uob.com` | `eval123` |
| Viewer / Auditor | `viewer@uob.com` | `view123` |

> Change these and set a real `JWT_SECRET` before any non-demo use.

## Developer mode

```bash
npm run install:all        # install server + client
npm run dev                # backend :4000 + Vite dev server :5173 (hot reload)
# open http://localhost:5173
```

```bash
npm run build              # compile server (dist/) + bundle client (client/dist/)
npm start                  # run the single production process on :4000
```

In production the Express server serves the built React app from the same origin, so
the whole platform is one process on one port (no separate dev server, no CORS).

## Stack

- **Frontend:** Vite + React + TypeScript (`client/`)
- **Backend:** Express + TypeScript (`server/`), SQLite via the built-in **`node:sqlite`**
  (no native build step — works on Windows-on-ARM)
- **Auth:** bcrypt + JWT cookie with role-based access (Admin / Owner / Evaluator / Viewer); SSO-ready seam
- **Excel:** ExcelJS for the supplier response template and the evaluation report
- Data lives in `server/data/rfp.db`; uploaded documents in `server/data/uploads/`

## How the evaluation works

- **Questionnaire** = weighted **sections** → **questions**. Question types: `scored`
  (0–N scale), `boolean` (pass/fail), `price` (commercial), `text` (informational).
- **Mandatory** questions are knock-out gates: a Fail (by consensus, or by average if
  no consensus) disqualifies the supplier regardless of other scores.
- **Technical score** = weighted roll-up of scored/boolean questions across technical sections.
- **Commercial score** = price questions **normalised** (lowest price scores highest), weighted.
- **Overall** = `technical_weight% × technical + commercial_weight% × commercial`.
- Each committee member scores independently; the **consensus** step lets the owner agree
  a single value per question (overriding the average). Everything mutating is written to
  an immutable **audit log**.

## Project layout

```
rfp-tool/
├─ run-rfp.cmd / run-rfp-hidden.vbs / stop-rfp.cmd / build-rfp.cmd
├─ package.json              # root scripts (install:all, dev, build, start)
├─ server/                   # Express API + node:sqlite
│  └─ src/
│     ├─ index.ts            # app entry (+ serves client build in production)
│     ├─ db.ts               # schema + connection
│     ├─ auth.ts             # JWT auth + RBAC middleware
│     ├─ scoring.ts          # technical/commercial/knock-out/consensus engine
│     ├─ excel.ts            # response template + report (ExcelJS)
│     ├─ templates-data.ts   # 3 builtin questionnaire templates
│     └─ routes/             # auth, users, rfps, vendors, scores, results, templates, audit
└─ client/                   # React app
   └─ src/
      ├─ pages/              # Login, RfpList, RfpWorkspace, Admin
      └─ components/         # Overview, Questionnaire, Vendors, Scoring, Consensus, Results, Audit tabs
```

## Notes for productionising

1. **SSO** — replace token issuance + the `authenticate` resolver in `server/src/auth.ts`
   with UOB Azure AD (OIDC/SAML). The seam is isolated.
2. **Database** — `node:sqlite` is great for a pilot; the thin data layer ports to
   PostgreSQL / SQL Server for scale.
3. Set `JWT_SECRET`, replace seeded passwords, and put it behind HTTPS.

import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { mkdirSync } from "node:fs";

const __dirname = dirname(fileURLToPath(import.meta.url));
export const dataDir = join(__dirname, "..", "data");
export const uploadsDir = join(dataDir, "uploads");
mkdirSync(dataDir, { recursive: true });
mkdirSync(uploadsDir, { recursive: true });

export const db = new DatabaseSync(join(dataDir, "rfp.db"));
db.exec("PRAGMA journal_mode = WAL");
db.exec("PRAGMA foreign_keys = ON");

/**
 * Full schema for the RFP evaluation platform.
 *
 * Hierarchy: users own rfps; an rfp has sections; a section has questions.
 * Vendors belong to an rfp and have responses (one per question, imported from
 * the standard template). Committee members are evaluator_assignments; each
 * records scores per (vendor, question); consensus_scores hold the agreed value.
 * Everything mutating is recorded in audit_log. templates store reusable
 * questionnaire definitions as JSON.
 */
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    email         TEXT NOT NULL UNIQUE,
    name          TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role          TEXT NOT NULL DEFAULT 'evaluator'
                    CHECK (role IN ('admin','owner','evaluator','viewer')),
    active        INTEGER NOT NULL DEFAULT 1,
    created_at    TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS rfps (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    code              TEXT NOT NULL DEFAULT '',
    title             TEXT NOT NULL,
    description       TEXT NOT NULL DEFAULT '',
    category          TEXT NOT NULL DEFAULT '',
    status            TEXT NOT NULL DEFAULT 'draft'
                        CHECK (status IN ('draft','issued','responses','evaluating','consensus','awarded','closed')),
    owner_id          INTEGER REFERENCES users(id) ON DELETE SET NULL,
    score_max         INTEGER NOT NULL DEFAULT 5,
    technical_weight  REAL NOT NULL DEFAULT 70,
    commercial_weight REAL NOT NULL DEFAULT 30,
    awarded_vendor_id INTEGER,
    created_at        TEXT NOT NULL DEFAULT (datetime('now')),
    issued_at         TEXT,
    closed_at         TEXT
  );

  CREATE TABLE IF NOT EXISTS sections (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    rfp_id      INTEGER NOT NULL REFERENCES rfps(id) ON DELETE CASCADE,
    name        TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    kind        TEXT NOT NULL DEFAULT 'technical'
                  CHECK (kind IN ('technical','commercial')),
    weight      REAL NOT NULL DEFAULT 1,
    sort_order  INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS questions (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    section_id    INTEGER NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
    code          TEXT NOT NULL DEFAULT '',
    text          TEXT NOT NULL,
    guidance      TEXT NOT NULL DEFAULT '',
    response_type TEXT NOT NULL DEFAULT 'scored'
                    CHECK (response_type IN ('scored','boolean','text','price')),
    weight        REAL NOT NULL DEFAULT 1,
    is_mandatory  INTEGER NOT NULL DEFAULT 0,
    sort_order    INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS vendors (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    rfp_id              INTEGER NOT NULL REFERENCES rfps(id) ON DELETE CASCADE,
    name                TEXT NOT NULL,
    contact             TEXT NOT NULL DEFAULT '',
    notes               TEXT NOT NULL DEFAULT '',
    status              TEXT NOT NULL DEFAULT 'active'
                          CHECK (status IN ('active','disqualified')),
    disqualified_reason TEXT NOT NULL DEFAULT '',
    created_at          TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS responses (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    vendor_id      INTEGER NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    question_id    INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    response_text  TEXT NOT NULL DEFAULT '',
    response_value REAL,
    UNIQUE (vendor_id, question_id)
  );

  CREATE TABLE IF NOT EXISTS documents (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    vendor_id     INTEGER NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    filename      TEXT NOT NULL,
    original_name TEXT NOT NULL,
    size          INTEGER NOT NULL DEFAULT 0,
    uploaded_at   TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS evaluator_assignments (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    rfp_id  INTEGER NOT NULL REFERENCES rfps(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE (rfp_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS scores (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    rfp_id       INTEGER NOT NULL REFERENCES rfps(id) ON DELETE CASCADE,
    vendor_id    INTEGER NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    question_id  INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    evaluator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    value        REAL NOT NULL DEFAULT 0,
    comment      TEXT NOT NULL DEFAULT '',
    updated_at   TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (vendor_id, question_id, evaluator_id)
  );

  CREATE TABLE IF NOT EXISTS consensus_scores (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    rfp_id      INTEGER NOT NULL REFERENCES rfps(id) ON DELETE CASCADE,
    vendor_id   INTEGER NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    value       REAL NOT NULL DEFAULT 0,
    comment     TEXT NOT NULL DEFAULT '',
    decided_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
    updated_at  TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (vendor_id, question_id)
  );

  CREATE TABLE IF NOT EXISTS audit_log (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER,
    user_name   TEXT NOT NULL DEFAULT 'system',
    rfp_id      INTEGER,
    entity_type TEXT NOT NULL,
    entity_id   INTEGER,
    action      TEXT NOT NULL,
    detail      TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS templates (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    category    TEXT NOT NULL DEFAULT '',
    definition  TEXT NOT NULL,
    is_builtin  INTEGER NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_sections_rfp ON sections(rfp_id);
  CREATE INDEX IF NOT EXISTS idx_questions_section ON questions(section_id);
  CREATE INDEX IF NOT EXISTS idx_vendors_rfp ON vendors(rfp_id);
  CREATE INDEX IF NOT EXISTS idx_responses_vendor ON responses(vendor_id);
  CREATE INDEX IF NOT EXISTS idx_scores_rfp ON scores(rfp_id);
  CREATE INDEX IF NOT EXISTS idx_scores_lookup ON scores(vendor_id, question_id);
  CREATE INDEX IF NOT EXISTS idx_consensus_rfp ON consensus_scores(rfp_id);
  CREATE INDEX IF NOT EXISTS idx_assign_rfp ON evaluator_assignments(rfp_id);
  CREATE INDEX IF NOT EXISTS idx_audit_rfp ON audit_log(rfp_id);
`);

// Small helpers over node:sqlite's prepared statements. node:sqlite returns
// lastInsertRowid as number|bigint; we coerce to number for our id ranges.
export function all<T = any>(sql: string, ...params: any[]): T[] {
  return db.prepare(sql).all(...params) as T[];
}
export function get<T = any>(sql: string, ...params: any[]): T | undefined {
  return db.prepare(sql).get(...params) as T | undefined;
}
export function run(sql: string, ...params: any[]): { changes: number; lastInsertRowid: number } {
  const r = db.prepare(sql).run(...params);
  return { changes: Number(r.changes), lastInsertRowid: Number(r.lastInsertRowid) };
}

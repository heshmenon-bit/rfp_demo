import { get, run } from "./db.js";
import { hashPassword } from "./auth.js";
import { BUILTIN_TEMPLATES } from "./templates-data.js";

/**
 * Seed an initial admin account, a few demo committee members, and the builtin
 * questionnaire templates. Safe to call on every boot — it only inserts what's
 * missing.
 */
export function seedIfEmpty(): void {
  const userCount = get<{ n: number }>("SELECT COUNT(*) AS n FROM users")?.n ?? 0;
  if (userCount === 0) {
    const demo: [string, string, string, string][] = [
      ["admin@uob.com", "Platform Admin", "admin", "admin123"],
      ["owner@uob.com", "Priya Owner", "owner", "owner123"],
      ["eval1@uob.com", "Evaluator One", "evaluator", "eval123"],
      ["eval2@uob.com", "Evaluator Two", "evaluator", "eval123"],
      ["viewer@uob.com", "Audit Viewer", "viewer", "view123"],
    ];
    for (const [email, name, role, pw] of demo) {
      run(
        "INSERT INTO users (email, name, role, password_hash) VALUES (?, ?, ?, ?)",
        email,
        name,
        role,
        hashPassword(pw)
      );
    }
    console.log("Seeded demo users (see README for credentials).");
  }

  const templateCount =
    get<{ n: number }>("SELECT COUNT(*) AS n FROM templates WHERE is_builtin = 1")?.n ?? 0;
  if (templateCount === 0) {
    for (const t of BUILTIN_TEMPLATES) {
      run(
        "INSERT INTO templates (name, description, category, definition, is_builtin) VALUES (?, ?, ?, ?, 1)",
        t.name,
        t.description,
        t.category,
        JSON.stringify(t.definition)
      );
    }
    console.log(`Seeded ${BUILTIN_TEMPLATES.length} builtin templates.`);
  }
}

// Allow running `npm run seed` directly.
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("seed.ts")) {
  seedIfEmpty();
  console.log("Seed complete.");
}

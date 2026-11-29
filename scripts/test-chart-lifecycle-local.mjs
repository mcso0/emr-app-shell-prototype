// CHART-PR-043 stage 2A SQL contracts.
// Each contract runs as `begin; <migrations>; <contract>; rollback;`, so the
// rehearsal database is unchanged after a run. The migrations run as the
// `postgres` role, the role that applies them on the hosted database:
//   1. *_chart_state_lifecycle.sql             functions, grants, log table
//   2. *_chart_state_lifecycle_transition.sql  the data transition
import { readFileSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const args = process.argv.slice(2);
const option = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const container = option("--container", "supabase_db_emr-app-shell-prototype");
const database = option("--database", "chart_lifecycle_rehearsal");
if (!/^[A-Za-z0-9_.-]+$/.test(container ?? "") || !/^chart_lifecycle_[a-z0-9_]+$/.test(database ?? "")) {
  throw new Error("Supply an owned --database chart_lifecycle_*. Shared databases are forbidden.");
}

// The migration files are renamed to their hosted versions after apply; find them by name.
const migrationsDir = resolve("supabase/migrations");
const readMigration = (suffix) => {
  const files = readdirSync(migrationsDir).filter((name) => new RegExp(`^\\d+_${suffix}\\.sql$`).test(name));
  if (files.length !== 1) throw new Error(`Expected one *_${suffix}.sql migration, found ${files.length}.`);
  return readFileSync(resolve(migrationsDir, files[0]), "utf8");
};
const asMigrationRole = (sql) => `set local role postgres;\n${sql}\nreset role;`;
const functionsMigration = asMigrationRole(readMigration("chart_state_lifecycle"));
const transitionMigration = asMigrationRole(readMigration("chart_state_lifecycle_transition"));

const only = option("--only");
const fixtures = readdirSync("tests/sql")
  .filter((name) => /^chart_lifecycle_(?!2b_).*_contract\.sql$/.test(name))
  .filter((name) => !only || name.includes(only))
  .sort();
if (fixtures.length === 0) throw new Error("No chart_lifecycle_*_contract.sql fixture matched.");

// Contract directives, each on its own line:
//   --! functions-migration-only   the contract starts with only migration 1 applied
//                                  (the state between the two stage 2A files)
//   --! run-transition-migration   runs migration 2 at that point
//   --! run-restore-script         runs the stage 2A restore script at that point
// Everything runs as the migration role, inside the contract's transaction.
const functionsOnlyDirective = /^--! functions-migration-only\s*$/m;
const transitionDirective = /^--! run-transition-migration\s*$/gm;
const restoreDirective = /^--! run-restore-script\s*$/gm;
const restoreScript = () =>
  asMigrationRole(
    readFileSync(resolve("supabase/snippets/chart-pr-043_stage2a_restore.sql"), "utf8")
      .replace(/^begin;\s*$/m, "")
      .replace(/^commit;\s*$/m, ""),
  );

for (const fixture of fixtures) {
  const source = readFileSync(resolve("tests/sql", fixture), "utf8");
  const migrations = functionsOnlyDirective.test(source)
    ? functionsMigration
    : `${functionsMigration}\n${transitionMigration}`;
  const body = source
    .replace(/^begin;\s*$/m, "")
    .replace(transitionDirective, () => transitionMigration)
    .replace(restoreDirective, restoreScript)
    .replace(/^rollback;\s*$/mi, "set constraints all immediate;\nrollback;");
  // A copied database is owned by its creator, so `postgres` lacks CREATE on
  // `public` there. The grant restores the hosted condition and is rolled back.
  const sql = `\\set ON_ERROR_STOP on\nbegin;\ngrant create on schema public to postgres;\n${migrations}\n${body}`;
  const result = spawnSync(
    "docker",
    ["exec", "-i", container, "psql", "-X", "-U", "supabase_admin", "-d", database, "-v", "ON_ERROR_STOP=1"],
    { input: sql, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 },
  );
  const expected = `PASS ${fixture.replace(/\.sql$/, "")}`;
  if (result.status !== 0 || !result.stdout.includes(expected) || !result.stdout.includes("ROLLBACK")) {
    process.stderr.write(result.stdout.slice(-3000) + result.stderr.slice(-5000));
    throw new Error(`${fixture} failed or lacked its explicit completion/rollback marker`);
  }
  console.log(expected);
}

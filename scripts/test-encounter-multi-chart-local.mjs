// CHART-PR-037 multi-chart SQL contracts on the CHART-PR-043 model.
// The owned rehearsal database chart_lifecycle_* (a dump of the local
// development database) already has the multi-chart migrations. Each contract
// runs as `begin; <CHART-PR-043 migrations>; <contract>; rollback;`, so the
// database is unchanged after a run. The migrations run as the `postgres` role,
// as in scripts/test-chart-lifecycle-local.mjs.
//
// encounter_multi_chart_migration_contract (with its .before.sql) checks the
// 2026-09 data migration itself. It needs a database from before that
// migration (the CHART-PR-037 rehearsal) and is not run here.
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

const migrationsDir = resolve("supabase/migrations");
const readMigration = (suffix) => {
  const files = readdirSync(migrationsDir).filter((name) => new RegExp(`^\\d+_${suffix}\\.sql$`).test(name));
  if (files.length !== 1) throw new Error(`Expected one *_${suffix}.sql migration, found ${files.length}.`);
  return readFileSync(resolve(migrationsDir, files[0]), "utf8");
};
const migrations = [
  "chart_state_lifecycle",
  "chart_state_lifecycle_transition",
  "chart_reopen_and_completed_chart_lock",
  "chart_completion_cleanup",
].map((suffix) => `set local role postgres;\n${readMigration(suffix)}\nreset role;`).join("\n");

const only = option("--only");
const fixtures = readdirSync("tests/sql")
  .filter((name) => /^encounter_multi_chart_.*_contract\.sql$/.test(name))
  .filter((name) => name !== "encounter_multi_chart_migration_contract.sql")
  .filter((name) => !only || name.includes(only))
  .sort();
if (fixtures.length === 0) throw new Error("No encounter_multi_chart_*_contract.sql fixture matched.");

for (const fixture of fixtures) {
  const body = readFileSync(resolve("tests/sql", fixture), "utf8")
    .replace(/^begin;\s*$/m, "")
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

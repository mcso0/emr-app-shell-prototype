#!/usr/bin/env node
// Compares two capture folders and groups equal changes, so the result fits in a PR description.
// Usage: node scripts/style-snapshot/diff.mjs <before dir> <after dir> [--geometry] [--examples 3]
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    geometry: { type: "boolean", default: false },
    examples: { type: "string", default: "3" },
  },
});
const [before, after] = positionals;
if (!before || !after) throw new Error("Usage: diff.mjs <before dir> <after dir>");

const GEOMETRY = new Set(["x", "y", "w", "h"]);
const files = new Set([...readdirSync(before), ...readdirSync(after)].filter((name) => name.endsWith(".json")));
const groups = new Map();
const moved = new Map();
const summary = { scenarios: 0, entries: 0, changedEntries: 0, added: [], removed: [], missing: [] };

for (const file of [...files].sort()) {
  const id = file.replace(/\.json$/, "");
  if (!existsSync(join(before, file)) || !existsSync(join(after, file))) {
    summary.missing.push(id);
    continue;
  }
  const left = JSON.parse(readFileSync(join(before, file), "utf8"));
  const right = JSON.parse(readFileSync(join(after, file), "utf8"));
  summary.scenarios += 1;
  summary.entries += Object.keys(left).length;
  for (const key of Object.keys(right)) if (!(key in left)) summary.added.push(`${id} › ${key}`);
  for (const [key, value] of Object.entries(left)) {
    const next = right[key];
    if (!next) {
      summary.removed.push(`${id} › ${key}`);
      continue;
    }
    const kind = key.slice(0, key.indexOf(":"));
    let changed = false;
    let shifted = false;
    for (const property of Object.keys(value)) {
      if (value[property] === next[property]) continue;
      if (GEOMETRY.has(property)) {
        shifted = true;
        if (!values.geometry) continue;
      }
      changed = true;
      const change = `${kind} | ${property} | ${value[property]} → ${next[property]}`;
      const group = groups.get(change) ?? { count: 0, scenarios: new Set(), examples: [] };
      group.count += 1;
      group.scenarios.add(id);
      if (group.examples.length < Number(values.examples)) group.examples.push(`${id} › ${key}`);
      groups.set(change, group);
    }
    if (changed) summary.changedEntries += 1;
    if (shifted) moved.set(id, (moved.get(id) ?? 0) + 1);
  }
}

const list = (title, items) => {
  if (items.length === 0) return;
  console.log(`\n${title}: ${items.length}`);
  for (const item of items.slice(0, 20)) console.log(`- ${item}`);
  if (items.length > 20) console.log(`- … ${items.length - 20} more`);
};

const total = [...moved.values()].reduce((sum, count) => sum + count, 0);
console.log(
  `${summary.scenarios} scenarios, ${summary.entries} entries, ${summary.changedEntries} with a style change, ` +
    `${total} with a position or size change.`,
);
for (const [change, group] of [...groups].sort((a, b) => b[1].count - a[1].count)) {
  console.log(`\n${group.count}× ${change} (${group.scenarios.size} scenarios)`);
  for (const example of group.examples) console.log(`   ${example}`);
}
if (!values.geometry && moved.size > 0) {
  console.log("\nPosition or size changes per scenario (use --geometry for details):");
  for (const [id, count] of moved) console.log(`- ${id}: ${count}`);
}
list("Scenarios captured on one side only", summary.missing);
list("Entries only after", summary.added);
list("Entries only before", summary.removed);

const same = groups.size === 0 && total === 0 && !summary.added.length && !summary.removed.length && !summary.missing.length;
console.log(same ? "\nNo difference." : "\nDifferences found.");
process.exit(same ? 0 : 1);

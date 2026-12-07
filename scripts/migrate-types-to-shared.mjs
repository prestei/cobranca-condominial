#!/usr/bin/env node
/**
 * Inventário de tipagens ainda definidas em src/server/services (fora de src/shared/types).
 * Rode: node scripts/migrate-types-to-shared.mjs
 * Convenção: somente tipos em src/shared/types/*.ts; serviços reexportam com `export type { … } from "@/shared/types/…"`.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = join(import.meta.dirname, "..");
const servicesRoot = join(root, "src/server/services");
const sharedTypes = join(root, "src/shared/types");

const exportTypeRe = /^export (type|interface) /gm;
const skip = new Set(["node_modules"]);

function walk(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, acc);
    else if (name.endsWith(".ts") || name.endsWith(".tsx")) acc.push(full);
  }
  return acc;
}

const byDomain = new Map();
for (const file of walk(servicesRoot)) {
  const text = readFileSync(file, "utf8");
  const matches = [...text.matchAll(exportTypeRe)];
  if (matches.length === 0) continue;
  const rel = relative(servicesRoot, file);
  const domain = rel.split("/")[0];
  if (!byDomain.has(domain)) byDomain.set(domain, []);
  byDomain.get(domain).push({ file: rel, count: matches.length });
}

const sharedFiles = readdirSync(sharedTypes).filter((f) => f.endsWith(".ts"));

console.log("src/shared/types:", sharedFiles.length, "arquivos");
console.log("Domínios com export type/interface ainda em services:\n");
let total = 0;
for (const [domain, items] of [...byDomain.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
  const n = items.reduce((s, i) => s + i.count, 0);
  total += n;
  console.log(`  ${domain}: ${n} (${items.length} arquivos)`);
}
console.log(`\nTotal aproximado: ${total} declarações exportadas em services`);
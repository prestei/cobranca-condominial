#!/usr/bin/env node
/** Move `services/*.service.ts` e `spreadsheet.ts` soltos para dentro das pastas do domínio. */
import { existsSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const services = join(root, "src/server/services");

const moves = [
  ["agreements.service.ts", "agreements/service.ts"],
  ["audit.service.ts", "audit/service.ts"],
  ["condominiums.service.ts", "condominiums/service.ts"],
  ["dashboard.service.ts", "dashboard/service.ts"],
  ["debts.service.ts", "debts/service.ts"],
  ["distribution.service.ts", "distribution/service.ts"],
  ["help.service.ts", "help/service.ts"],
  ["legal.service.ts", "legal/service.ts"],
  ["negotiations.service.ts", "negotiations/service.ts"],
  ["notifications.service.ts", "notifications/service.ts"],
  ["permissions.service.ts", "permissions/service.ts"],
  ["queue.service.ts", "queue/service.ts"],
  ["reports.service.ts", "reports/service.ts"],
  ["returns.service.ts", "returns/service.ts"],
  ["roles.service.ts", "roles/service.ts"],
  ["service-tickets.service.ts", "service-tickets/service.ts"],
  ["unit-history.service.ts", "unit-history/service.ts"],
  ["units.service.ts", "units/service.ts"],
  ["users.service.ts", "users/service.ts"],
  ["spreadsheet.ts", "spreadsheet/index.ts"],
];

for (const [fromName, toRel] of moves) {
  const from = join(services, fromName);
  const to = join(services, toRel);
  if (!existsSync(from)) continue;

  if (existsSync(to)) {
    console.warn(`Removendo duplicata na raiz: ${fromName} (já existe ${toRel})`);
    rmSync(from);
    continue;
  }

  renameSync(from, to);
  console.log(`${fromName} → ${toRel}`);
}

console.log("Layout de services normalizado.");
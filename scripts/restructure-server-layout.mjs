#!/usr/bin/env node
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const srcLib = join(root, "src/lib");
const serverRoot = join(root, "src/server");
const sharedRoot = join(root, "src/shared");

const domainMoves = [
  ["debitos", "debts"],
  ["atendimentos", "service-tickets"],
  ["negociacoes", "negotiations"],
  ["juridico", "legal"],
  ["condominios", "condominiums"],
  ["unidades", "units"],
  ["dashboard", "dashboard"],
  ["permissions", "permissions"],
  ["ajuda", "help"],
  ["acordos", "agreements"],
  ["auditoria", "audit"],
  ["cargos", "roles"],
  ["distribuicao", "distribution"],
  ["fila", "queue"],
  ["historico-unidade", "unit-history"],
  ["importacao-centro", "import-center"],
  ["importacoes", "imports"],
  ["inadimplencia", "delinquency"],
  ["indicadores", "indicators"],
  ["notificacoes", "notifications"],
  ["openrouter", "openrouter"],
  ["planilha", "spreadsheet"],
  ["privacidade", "privacy"],
  ["relatorios", "reports"],
  ["responsaveis", "responsible-parties"],
  ["retornos", "returns"],
  ["usuarios", "users"],
  ["colaboradores", "collaborators"],
];

function ensureDir(path) {
  if (!existsSync(path)) mkdirSync(path, { recursive: true });
}

function movePath(from, to) {
  if (!existsSync(from)) return;
  ensureDir(join(to, ".."));
  if (existsSync(to)) rmSync(to, { recursive: true, force: true });
  renameSync(from, to);
}

ensureDir(join(serverRoot, "services"));
ensureDir(join(serverRoot, "repositories"));
ensureDir(join(serverRoot, "validators"));
ensureDir(join(serverRoot, "lib"));
ensureDir(join(serverRoot, "types"));
ensureDir(join(sharedRoot, "types"));
ensureDir(join(sharedRoot, "constants"));
ensureDir(join(sharedRoot, "lib"));

if (existsSync(join(srcLib, "db/repositories"))) {
  movePath(join(srcLib, "db/repositories"), join(serverRoot, "repositories"));
}
if (existsSync(join(srcLib, "db"))) {
  movePath(join(srcLib, "db"), join(serverRoot, "lib/database"));
}
movePath(join(srcLib, "auth"), join(serverRoot, "lib/auth"));
movePath(join(srcLib, "api"), join(serverRoot, "lib/api"));

for (const [legacy, modern] of domainMoves) {
  const from = join(srcLib, legacy);
  if (!existsSync(from)) continue;
  const moduleDir = join(serverRoot, "services", modern);
  movePath(from, moduleDir);
  // Fachada fica em `<domínio>/service.ts` (não na raiz de services/).
}

const sharedEntries = [
  "datetime",
  "charts",
  "avatar",
  "download-blob.ts",
  "download-blob.test.ts",
  "moeda-input.ts",
  "moeda-input.test.mjs",
  "cep.ts",
  "telefone.ts",
  "periodo.ts",
  "perfil-operacional.ts",
  "contato-responsavel.ts",
  "exportar.ts",
  "fonts",
];

for (const name of sharedEntries) {
  const from = join(srcLib, name);
  if (!existsSync(from)) continue;
  const dest = name.includes(".")
    ? join(sharedRoot, "lib", name)
    : join(sharedRoot, "lib", name);
  movePath(from, dest);
}

const dataRoot = join(root, "src/data");
if (existsSync(dataRoot)) {
  for (const entry of readdirSync(dataRoot)) {
    movePath(join(dataRoot, entry), join(sharedRoot, "types", entry));
  }
  try {
    rmSync(dataRoot, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
}

if (existsSync(srcLib)) {
  for (const entry of readdirSync(srcLib)) {
    const from = join(srcLib, entry);
    const to = join(serverRoot, "lib", entry);
    movePath(from, to);
  }
  try {
    rmSync(srcLib, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
}

// permissions entry service (barrel)
const permissionsBarrel = join(serverRoot, "services", "permissions", "service.ts");
if (!existsSync(permissionsBarrel)) {
  const content = `export { temPermissao } from "./permissions/check";
export { resolverPermissoesUsuario } from "./permissions/resolver";
`;
  writeFileSync(permissionsBarrel, content);
}

// help entry service (barrel)
const helpBarrel = join(serverRoot, "services", "help", "service.ts");
if (!existsSync(helpBarrel)) {
  const content = `export { formatAssistantMessage } from "./help/format-assistant-message";
export { montarMensagensAssistente } from "./help/assistant-prompt";
`;
  writeFileSync(helpBarrel, content);
}

console.log("Restructure layout: moves completed.");
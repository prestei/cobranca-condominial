#!/usr/bin/env node
/** Gera entradas paths em tsconfig para @/lib/* e @/data/* após reestruturação. */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const tsconfigPath = join(root, "tsconfig.json");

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

/** Fachada de cada módulo: `src/server/services/<domínio>/service.ts` */
const serviceDomains = {
  debitos: "debts",
  atendimentos: "service-tickets",
  negociacoes: "negotiations",
  juridico: "legal",
  condominios: "condominiums",
  unidades: "units",
  dashboard: "dashboard",
  acordos: "agreements",
  auditoria: "audit",
  cargos: "roles",
  distribuicao: "distribution",
  fila: "queue",
  "historico-unidade": "unit-history",
  notificacoes: "notifications",
  relatorios: "reports",
  retornos: "returns",
  usuarios: "users",
  colaboradores: "collaborators",
};

const paths = {
  "@/*": ["./src/*"],
  "@/server/*": ["./src/server/*"],
  "@/shared/*": ["./src/shared/*"],
  "@/lib/db/repositories/*": ["./src/server/repositories/*"],
  "@/lib/db/*": ["./src/server/repositories/*"],
  "@/lib/auth/*": ["./src/server/auth/*"],
  "@/lib/api/*": ["./src/server/middleware/*"],
  "@/data/catalogo": ["./src/shared/lib/catalogo"],
  "@/data/catalogo-store": ["./src/server/repositories/catalog-store"],
};

for (const [legacy, modern] of domainMoves) {
  paths[`@/lib/${legacy}/*`] = [`./src/server/services/${modern}/*`];
  paths[`@/lib/${legacy}`] = [`./src/server/services/${modern}/index`];
  const serviceFolder = serviceDomains[legacy];
  if (serviceFolder) {
    paths[`@/lib/${legacy}/service`] = [`./src/server/services/${serviceFolder}/service`];
  }
}

paths["@/lib/planilha/ler-planilha"] = ["./src/server/services/spreadsheet/index"];
paths["@/lib/planilha/ler-xlsx"] = ["./src/server/services/spreadsheet/index"];
paths["@/lib/planilha/zip-minimo"] = ["./src/server/services/spreadsheet/index"];
paths["@/lib/planilha/*"] = ["./src/server/services/spreadsheet/*"];

/** Caminhos legados após consolidação em `scripts/consolidate-imports-and-drop-service-tests.mjs` */
const importacaoShims = [
  ["importacoes/detectar-formato", "importacoes/limites"],
  ["importacoes/iso-data-base", "importacoes/hash-arquivo"],
  ["importacoes/debitos-service.types", "importacoes/debitos-service"],
  ["importacoes/preview-importacao-modulo.types", "importacoes/preview-importacao-modulo"],
  ["importacoes/config-wizard-importacao", "importacoes/wizard"],
  ["importacoes/detectar-modulo-conteudo", "importacoes/wizard"],
  ["importacoes/ler-conteudo-arquivo", "importacoes/entrada-arquivo"],
  ["importacoes/resolver-entrada-importacao", "importacoes/entrada-arquivo"],
  ["importacoes/api-corpo-importacao", "importacoes/entrada-arquivo"],
  [
    "importacoes/inadimplencia/pdf-para-matriz-inadimplencia",
    "importacoes/inadimplencia/interpretar-relatorio-gestao-condominial",
  ],
  [
    "importacoes/inadimplencia/provisionamento-previa-markers",
    "importacoes/inadimplencia/provisionamento-previa",
  ],
  [
    "importacoes/inadimplencia/reverter-provisionamento-previa-debitos",
    "importacoes/inadimplencia/provisionamento-previa",
  ],
];
for (const [legacy, target] of importacaoShims) {
  paths[`@/lib/${legacy}`] = [`./src/server/services/${target}`];
}

/** Colaboradores / RE — um único `service.ts` */
for (const legado of ["re", "re-server", "re-sequencia"]) {
  paths[`@/lib/colaboradores/${legado}`] = ["./src/server/services/collaborators/service"];
}

const sharedRedirects = [
  ["datetime", "lib/fuso-operacional"],
  ["charts", "lib/axis-scale"],
  ["avatar", "lib/avatar"],
  ["download-blob", "lib/download-blob"],
  ["moeda-input", "lib/moeda-input"],
  ["cep", "lib/cep"],
  ["telefone", "lib/telefone"],
  ["periodo", "lib/periodo"],
  ["perfil-operacional", "lib/perfil-operacional"],
  ["contato-responsavel", "lib/contato-responsavel"],
  ["exportar", "lib/exportar"],
  ["fonts", "lib/open-sans"],
];

for (const [legacy, modern] of sharedRedirects) {
  paths[`@/lib/${legacy}`] = [`./src/shared/${modern}`];
  paths[`@/lib/${legacy}/*`] = [`./src/shared/${modern}`];
}

const tsconfig = JSON.parse(readFileSync(tsconfigPath, "utf8"));
tsconfig.compilerOptions.paths = paths;
writeFileSync(tsconfigPath, `${JSON.stringify(tsconfig, null, 2)}\n`);
console.log("Updated tsconfig paths:", Object.keys(paths).length, "entries");
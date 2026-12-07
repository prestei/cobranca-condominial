#!/usr/bin/env node
/**
 * Consolida arquivos pequenos em src/server/services e atualiza imports @/lib/<domínio>/.
 */
import { readFileSync, writeFileSync, unlinkSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { execSync } from "node:child_process";

const root = join(import.meta.dirname, "..");

function mergeFiles(targetPath, sourcePaths, banner) {
  const parts = sourcePaths.map((p) => {
    const full = join(root, p);
    if (!existsSync(full)) throw new Error(`Missing ${p}`);
    let text = readFileSync(full, "utf8");
    text = text.replace(/^import[\s\S]*?from\s+["'][^"']+["'];\s*\n/gm, "");
    return text.trim();
  });
  const header = banner ? `/* ${banner} */\n` : "";
  writeFileSync(join(root, targetPath), `${header}${parts.join("\n\n")}\n`);
  for (const p of sourcePaths) {
    unlinkSync(join(root, p));
  }
  console.log("merged →", targetPath, "from", sourcePaths.length, "files");
}

function replaceImports(map) {
  const files = execSync('git ls-files "src/**/*.ts" "src/**/*.tsx"', { cwd: root, encoding: "utf8" })
    .trim()
    .split("\n")
    .filter(Boolean);
  for (const rel of files) {
    const abs = join(root, rel);
    if (!existsSync(abs)) continue;
    let text = readFileSync(abs, "utf8");
    let changed = false;
    for (const [from, to] of map) {
      if (text.includes(from)) {
        text = text.split(from).join(to);
        changed = true;
      }
    }
    if (changed) writeFileSync(join(root, rel), text);
  }
}

// --- spreadsheet: um único módulo ---
const spreadsheetParts = [
  "src/server/services/spreadsheet/zip-minimo.ts",
  "src/server/services/spreadsheet/ler-planilha.ts",
  "src/server/services/spreadsheet/ler-xlsx.ts",
];
let spreadsheet = spreadsheetParts
  .map((p) => readFileSync(join(root, p), "utf8"))
  .join("\n\n");
spreadsheet = spreadsheet.replace(
  /import \{ PlanilhaLimiteError \} from "@\/lib\/planilha\/ler-planilha";\nimport \{ lerEntradasZip, ZipMinimoError \} from "@\/lib\/planilha\/zip-minimo";\n\n/,
  "",
);
writeFileSync(join(root, "src/server/services/spreadsheet.ts"), spreadsheet);
for (const p of spreadsheetParts) unlinkSync(join(root, p));

// --- queue ---
mergeFiles(
  "src/server/services/queue/fila-helpers.ts",
  [
    "src/server/services/queue/unidade-fila-atendimento.ts",
    "src/server/services/queue/situacao-operacional.ts",
    "src/server/services/queue/formatar-data-hora-lista.ts",
    "src/server/services/queue/formatar-proximo-retorno.ts",
    "src/server/services/queue/debitos-inadimplencia-unidade.ts",
    "src/server/services/queue/escopo-retorno-operacional.ts",
  ],
  "Helpers da fila de cobrança (formatação, escopo, elegibilidade)",
);

// --- dashboard labels ---
mergeFiles(
  "src/server/services/dashboard/labels.ts",
  [
    "src/server/services/dashboard/faixas-atraso-dashboard.ts",
    "src/server/services/dashboard/faixas-atraso.ts",
    "src/server/services/dashboard/pendencias-labels.ts",
  ],
  "Rótulos e faixas do dashboard",
);

// --- audit ---
mergeFiles(
  "src/server/services/audit/utils.ts",
  ["src/server/services/audit/autor.ts", "src/server/services/audit/periodo.ts"],
  "Utilitários de auditoria",
);

// --- permissions access ---
mergeFiles(
  "src/server/services/permissions/access.ts",
  [
    "src/server/services/permissions/resolver.ts",
    "src/server/services/permissions/permissoes-com-cadastros.ts",
    "src/server/services/permissions/usuario.ts",
  ],
  "Resolução de permissões (PG + catálogo em memória)",
);
writeFileSync(
  join(root, "src/server/services/permissions/index.ts"),
  `export * from "@/lib/permissions/modulos";
export * from "@/lib/permissions/parse";
export * from "@/lib/permissions/check";
export * from "@/lib/permissions/access";
`,
);

// --- users helpers ---
mergeFiles(
  "src/server/services/users/users-helpers.ts",
  [
    "src/server/services/users/advogado-condominios-client.ts",
    "src/server/services/users/apresentacao.ts",
    "src/server/services/users/ensure-server-sync.ts",
  ],
  "Apresentação e sync de colaboradores",
);

// --- notifications ---
mergeFiles(
  "src/server/services/notifications/helpers.ts",
  [
    "src/server/services/notifications/recipient-eligibility.ts",
    "src/server/services/notifications/notification-deep-link.ts",
    "src/server/services/notifications/timezone.ts",
  ],
  "Helpers de notificações",
);

// --- indicators ---
mergeFiles(
  "src/server/services/indicators/helpers.ts",
  [
    "src/server/services/indicators/meta.ts",
    "src/server/services/indicators/atribuicao-historica.ts",
    "src/server/services/indicators/regras-evento.ts",
  ],
  "Metas e regras de indicadores",
);

// --- legal ---
mergeFiles(
  "src/server/services/legal/helpers.ts",
  ["src/server/services/legal/valor-encaminhamento.ts", "src/server/services/legal/document-file-limits.ts"],
  "Helpers jurídicos",
);

// --- negotiations small ---
mergeFiles(
  "src/server/services/negotiations/helpers.ts",
  [
    "src/server/services/negotiations/proposta-acordo-quitado.ts",
    "src/server/services/negotiations/intervencao-advogado-juridico.ts",
    "src/server/services/negotiations/proposta-status-permission.ts",
    "src/server/services/negotiations/resumo-campos.ts",
    "src/server/services/negotiations/next-step-decision-labels.ts",
  ],
  "Helpers de negociação",
);

// --- debts sync ---
mergeFiles(
  "src/server/services/debts/sync-helpers.ts",
  [
    "src/server/services/debts/operational-situation-sync.ts",
    "src/server/services/debts/unit-situation-reavaluation.ts",
    "src/server/services/debts/unidade-em-negociacao.ts",
    "src/server/services/debts/settlement-eligibility.ts",
  ],
  "Sincronização operacional de débitos/unidades",
);

// --- service-tickets wallet ---
mergeFiles(
  "src/server/services/service-tickets/wallet.ts",
  [
    "src/server/services/service-tickets/encerrar-carteira-vigente.ts",
    "src/server/services/service-tickets/restaurar-carteira-recusa-negociacao.ts",
  ],
  "Carteira vigente do atendente",
);

// --- imports module facades ---
mergeFiles(
  "src/server/services/imports/module-facades.ts",
  [
    "src/server/services/imports/data-base.ts",
    "src/server/services/imports/condominios-service.ts",
    "src/server/services/imports/responsaveis-service.ts",
    "src/server/services/imports/unidades-service.ts",
    "src/server/services/imports/log-tecnico.ts",
  ],
  "Fachadas finas por módulo de importação",
);

// --- distribution labels into job-periodico ---
const jobPath = "src/server/services/distribution/job-periodico.ts";
const labelsPath = "src/server/services/distribution/labels.ts";
if (existsSync(join(root, labelsPath))) {
  const labels = readFileSync(join(root, labelsPath), "utf8").replace(/^import[\s\S]*?;\s*\n/gm, "");
  const job = readFileSync(join(root, jobPath), "utf8");
  writeFileSync(join(root, jobPath), `${job.trim()}\n\n${labels.trim()}\n`);
  unlinkSync(join(root, labelsPath));
}

// --- condominiums ensure-server-sync ---
const ensurePath = "src/server/services/condominiums/ensure-server-sync.ts";
const issuedPath = "src/server/services/condominiums/issued-amounts.ts";
if (existsSync(join(root, ensurePath))) {
  const extra = readFileSync(join(root, ensurePath), "utf8");
  writeFileSync(issuedPath, `${readFileSync(issuedPath, "utf8").trim()}\n\n${extra.trim()}\n`);
  unlinkSync(join(root, ensurePath));
}

// --- help captura-path ---
const captura = "src/server/services/help/captura-path.ts";
const capture = "src/server/services/help/capture-screen-context.ts";
if (existsSync(join(root, captura))) {
  writeFileSync(capture, `${readFileSync(capture, "utf8").trim()}\n\n${readFileSync(captura, "utf8").trim()}\n`);
  unlinkSync(join(root, captura));
}

// --- import-center historico types ---
const ht1 = "src/server/services/import-center/historico-types.ts";
const ht2 = "src/server/services/import-center/historico-consulta-types.ts";
if (existsSync(join(root, ht2))) {
  writeFileSync(ht1, `${readFileSync(ht1, "utf8").trim()}\n\n${readFileSync(ht2, "utf8").trim()}\n`);
  unlinkSync(join(root, ht2));
}

// --- top-level service barrels ---
writeFileSync(
  join(root, "src/server/services/permissions/service.ts"),
  `export { temPermissao } from "./permissions/check";
export { resolverPermissoesUsuario, permissoesDoUsuarioId, permissoesDoUsuarioComCadastros } from "./permissions/access";
`,
);

const importReplacements = [
  ["@/lib/planilha/ler-planilha", "@/server/services/spreadsheet"],
  ["@/lib/planilha/ler-xlsx", "@/server/services/spreadsheet"],
  ["@/lib/planilha/zip-minimo", "@/server/services/spreadsheet"],
  ["@/lib/fila/unidade-fila-atendimento", "@/lib/fila/fila-helpers"],
  ["@/lib/fila/situacao-operacional", "@/lib/fila/fila-helpers"],
  ["@/lib/fila/formatar-data-hora-lista", "@/lib/fila/fila-helpers"],
  ["@/lib/fila/formatar-proximo-retorno", "@/lib/fila/fila-helpers"],
  ["@/lib/fila/debitos-inadimplencia-unidade", "@/lib/fila/fila-helpers"],
  ["@/lib/fila/escopo-retorno-operacional", "@/lib/fila/fila-helpers"],
  ["@/lib/dashboard/faixas-atraso-dashboard", "@/lib/dashboard/labels"],
  ["@/lib/dashboard/faixas-atraso", "@/lib/dashboard/labels"],
  ["@/lib/dashboard/pendencias-labels", "@/lib/dashboard/labels"],
  ["@/lib/auditoria/autor", "@/lib/auditoria/utils"],
  ["@/lib/auditoria/periodo", "@/lib/auditoria/utils"],
  ["@/lib/permissions/resolver", "@/lib/permissions/access"],
  ["@/lib/permissions/usuario", "@/lib/permissions/access"],
  ["@/lib/permissions/permissoes-com-cadastros", "@/lib/permissions/access"],
  ["@/lib/usuarios/advogado-condominios-client", "@/lib/usuarios/users-helpers"],
  ["@/lib/usuarios/apresentacao", "@/lib/usuarios/users-helpers"],
  ["@/lib/usuarios/ensure-server-sync", "@/lib/usuarios/users-helpers"],
  ["@/lib/notificacoes/recipient-eligibility", "@/lib/notificacoes/helpers"],
  ["@/lib/notificacoes/notification-deep-link", "@/lib/notificacoes/helpers"],
  ["@/lib/notificacoes/timezone", "@/lib/notificacoes/helpers"],
  ["@/lib/indicadores/meta", "@/lib/indicadores/helpers"],
  ["@/lib/indicadores/atribuicao-historica", "@/lib/indicadores/helpers"],
  ["@/lib/indicadores/regras-evento", "@/lib/indicadores/helpers"],
  ["@/lib/juridico/valor-encaminhamento", "@/lib/juridico/helpers"],
  ["@/lib/juridico/document-file-limits", "@/lib/juridico/helpers"],
  ["@/lib/negociacoes/proposta-acordo-quitado", "@/lib/negociacoes/helpers"],
  ["@/lib/negociacoes/intervencao-advogado-juridico", "@/lib/negociacoes/helpers"],
  ["@/lib/negociacoes/proposta-status-permission", "@/lib/negociacoes/helpers"],
  ["@/lib/negociacoes/resumo-campos", "@/lib/negociacoes/helpers"],
  ["@/lib/negociacoes/next-step-decision-labels", "@/lib/negociacoes/helpers"],
  ["@/lib/debitos/operational-situation-sync", "@/lib/debitos/sync-helpers"],
  ["@/lib/debitos/unit-situation-reavaluation", "@/lib/debitos/sync-helpers"],
  ["@/lib/debitos/unidade-em-negociacao", "@/lib/debitos/sync-helpers"],
  ["@/lib/debitos/settlement-eligibility", "@/lib/debitos/sync-helpers"],
  ["@/lib/atendimentos/encerrar-carteira-vigente", "@/lib/atendimentos/wallet"],
  ["@/lib/atendimentos/restaurar-carteira-recusa-negociacao", "@/lib/atendimentos/wallet"],
  ["@/lib/importacoes/data-base", "@/lib/importacoes/module-facades"],
  ["@/lib/importacoes/condominios-service", "@/lib/importacoes/module-facades"],
  ["@/lib/importacoes/responsaveis-service", "@/lib/importacoes/module-facades"],
  ["@/lib/importacoes/unidades-service", "@/lib/importacoes/module-facades"],
  ["@/lib/importacoes/log-tecnico", "@/lib/importacoes/module-facades"],
  ["@/lib/colaboradores/re-server", "@/lib/colaboradores/service"],
  ["@/lib/colaboradores/re-sequencia", "@/lib/colaboradores/service"],
  ["@/lib/colaboradores/re", "@/lib/colaboradores/service"],
  ["@/lib/condominios/ensure-server-sync", "@/lib/condominios/issued-amounts"],
  ["@/lib/ajuda/captura-path", "@/lib/ajuda/capture-screen-context"],
  ["@/lib/importacao-centro/historico-consulta-types", "@/lib/importacao-centro/historico-types"],
  ["@/lib/distribuicao/labels", "@/lib/distribuicao/job-periodico"],
];

replaceImports(importReplacements);

// Fix merged files: restore imports at top of consolidated modules
const fixImports = [
  {
    path: "src/server/services/queue/fila-helpers.ts",
    header: `import { unidadeNaFilaCobrancaAtiva, hojeIso, situacaoRetorno, debitoAbertoNaData, debitoEmAberto, escopoCondominios, type Cadastros, type Debito, type Unidade, type Atendimento } from "@/data/catalogo";
import { unidadeEmNegociacaoOperacionalFromUnidade } from "@/lib/debitos/sync-helpers";
import { debitoInadimplenciaAtiva } from "@/lib/debitos/operational-situation";
import { temPermissao } from "@/lib/permissions/check";
import { permissoesDoUsuarioId } from "@/lib/permissions/access";

`,
  },
  {
    path: "src/server/services/permissions/access.ts",
    header: `import { Cadastros } from "@/data/catalogo";
import { permissionsForUserId } from "@/lib/db/repositories/identity-repository";
import { tryGetRequestCatalog } from "@/lib/db/request-catalog";
import { parsePermissoesJson, permissoesVazias } from "@/lib/permissions/parse";
import type { PermissoesCargo } from "@/lib/permissions/modulos";

`,
  },
];

for (const { path, header } of fixImports) {
  const full = join(root, path);
  const body = readFileSync(full, "utf8").replace(/^\/\*[\s\S]*?\*\/\s*\n/, "");
  writeFileSync(full, header + body);
}

console.log("Consolidation done. Run build and fix any duplicate exports manually.");
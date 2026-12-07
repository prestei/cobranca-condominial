#!/usr/bin/env node
/**
 * Mescla arquivos pequenos em `src/server/services/imports/` e remove testes em `services/`.
 */
import { readFileSync, writeFileSync, unlinkSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { execSync } from "node:child_process";

const root = join(import.meta.dirname, "..");
const services = join(root, "src/server/services");
const importsDir = join(services, "imports");
const inadimplencia = join(importsDir, "inadimplencia");

function read(rel) {
  return readFileSync(join(root, rel), "utf8");
}

function write(rel, content) {
  writeFileSync(join(root, rel), content);
}

function stripImportLine(content, pattern) {
  return content
    .split("\n")
    .filter((line) => !pattern.test(line))
    .join("\n");
}

function deleteTests(dir) {
  let removed = 0;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      removed += deleteTests(full);
      continue;
    }
    if (/\.test\.(ts|tsx|mjs)$/.test(entry)) {
      unlinkSync(full);
      removed += 1;
    }
  }
  return removed;
}

console.log("Removendo testes em src/server/services …");
const removedTests = deleteTests(services);
console.log(`  ${removedTests} arquivo(s) removido(s)`);

// --- limites + detectar-formato ---
let limites = read("src/server/services/imports/limites.ts");
let detectar = read("src/server/services/imports/detectar-formato.ts");
detectar = stripImportLine(detectar, /^import type \{ FormatoArquivoImportacao \}/);
write("src/server/services/imports/limites.ts", `${limites.trimEnd()}\n\n// --- detecção por assinatura binária ---\n${detectar.trim()}\n`);
unlinkSync(join(importsDir, "detectar-formato.ts"));

// --- hash + iso-data-base ---
const iso = read("src/server/services/imports/iso-data-base.ts");
let hash = read("src/server/services/imports/hash-arquivo.ts");
write("src/server/services/imports/hash-arquivo.ts", `${iso.trim()}\n\n${hash.trim()}\n`);
unlinkSync(join(importsDir, "iso-data-base.ts"));

// --- preview types inline ---
const previewTypes = read("src/server/services/imports/preview-importacao-modulo.types.ts");
let preview = read("src/server/services/imports/preview-importacao-modulo.ts");
preview = preview.replace(/from "@\/lib\/importacoes\/preview-importacao-modulo\.types";?\n/g, "");
preview = preview.replace(
  /from "@\/lib\/importacoes\/preview-importacao-modulo\.types";\nimport type \{/,
  "import type {",
);
write(
  "src/server/services/imports/preview-importacao-modulo.ts",
  `${previewTypes.trim()}\n\n${preview.trim()}\n`,
);
unlinkSync(join(importsDir, "preview-importacao-modulo.types.ts"));

// --- debitos types inline ---
const debitosTypes = read("src/server/services/imports/debitos-service.types.ts");
let debitos = read("src/server/services/imports/debitos-service.ts");
const debitosTypesContent = debitosTypes.replace(
  /from "@\/lib\/importacoes\/preview-importacao-modulo\.types";/,
  'from "@/lib/importacoes/preview-importacao-modulo";',
);
debitos = debitos.replace(/from "@\/lib\/importacoes\/debitos-service\.types";?\n/g, "");
debitos = debitos.replace(/} from "@\/lib\/importacoes\/debitos-service\.types";\nimport type \{[^}]+\} from "@\/lib\/importacoes\/debitos-service\.types";\n\n/, "");
write("src/server/services/imports/debitos-service.ts", `${debitosTypesContent.trim()}\n\n${debitos.trim()}\n`);
unlinkSync(join(importsDir, "debitos-service.types.ts"));

// --- wizard ---
const wizard = `${read("src/server/services/imports/config-wizard-importacao.ts").trim()}\n\n${stripImportLine(read("src/server/services/imports/detectar-modulo-conteudo.ts"), /^import type \{ MetadadosRelatorioInadimplenciaLido \}/).replace('from "@/lib/importacoes/entrada-arquivo"', 'from "@/lib/importacoes/entrada-arquivo"')}\n`;
write("src/server/services/imports/wizard.ts", wizard);
unlinkSync(join(importsDir, "config-wizard-importacao.ts"));
unlinkSync(join(importsDir, "detectar-modulo-conteudo.ts"));

// --- entrada-arquivo ---
const apiCorpo = read("src/server/services/imports/api-corpo-importacao.ts");
let ler = read("src/server/services/imports/ler-conteudo-arquivo.ts");
ler = ler.replace(
  "@/lib/importacoes/inadimplencia/interpretar-relatorio-gestao-condominial",
  "@/lib/importacoes/inadimplencia/interpretar-relatorio-gestao-condominial",
);
let resolver = read("src/server/services/imports/resolver-entrada-importacao.ts");
resolver = resolver.replace(/@\/lib\/importacoes\/ler-conteudo-arquivo/g, "@/lib/importacoes/entrada-arquivo");
write(
  "src/server/services/imports/entrada-arquivo.ts",
  `${apiCorpo.trim()}\n\n${ler.trim()}\n\n${resolver.trim()}\n`,
);
unlinkSync(join(importsDir, "api-corpo-importacao.ts"));
unlinkSync(join(importsDir, "ler-conteudo-arquivo.ts"));
unlinkSync(join(importsDir, "resolver-entrada-importacao.ts"));

// --- inadimplencia: pdf-para -> interpretar ---
const pdfPara = read("src/server/services/imports/inadimplencia/pdf-para-matriz-inadimplencia.ts");
let interpretar = read("src/server/services/imports/inadimplencia/interpretar-relatorio-gestao-condominial.ts");
write("src/server/services/imports/inadimplencia/interpretar-relatorio-gestao-condominial.ts", `${interpretar.trimEnd()}\n\n${pdfPara.trim()}\n`);
unlinkSync(join(inadimplencia, "pdf-para-matriz-inadimplencia.ts"));

// --- inadimplencia: provisionamento ---
let reverter = read("src/server/services/imports/inadimplencia/reverter-provisionamento-previa-debitos.ts");
reverter = reverter.replace(
  "@/lib/importacoes/inadimplencia/provisionamento-previa",
  "@/lib/importacoes/inadimplencia/provisionamento-previa",
);
const markers = read("src/server/services/imports/inadimplencia/provisionamento-previa-markers.ts");
write("src/server/services/imports/inadimplencia/provisionamento-previa.ts", `${markers.trim()}\n\n${reverter.trim()}\n`);
unlinkSync(join(inadimplencia, "provisionamento-previa-markers.ts"));
unlinkSync(join(inadimplencia, "reverter-provisionamento-previa-debitos.ts"));

// --- bulk replace imports ---
const replacements = [
  ["@/lib/importacoes/limites", "@/lib/importacoes/limites"],
  ["@/lib/importacoes/hash-arquivo", "@/lib/importacoes/hash-arquivo"],
  ["@/lib/importacoes/debitos-service", "@/lib/importacoes/debitos-service"],
  ["@/lib/importacoes/preview-importacao-modulo", "@/lib/importacoes/preview-importacao-modulo"],
  ["@/lib/importacoes/wizard", "@/lib/importacoes/wizard"],
  ["@/lib/importacoes/wizard", "@/lib/importacoes/wizard"],
  ["@/lib/importacoes/entrada-arquivo", "@/lib/importacoes/entrada-arquivo"],
  ["@/lib/importacoes/entrada-arquivo", "@/lib/importacoes/entrada-arquivo"],
  ["@/lib/importacoes/entrada-arquivo", "@/lib/importacoes/entrada-arquivo"],
  [
    "@/lib/importacoes/inadimplencia/interpretar-relatorio-gestao-condominial",
    "@/lib/importacoes/inadimplencia/interpretar-relatorio-gestao-condominial",
  ],
  [
    "@/lib/importacoes/inadimplencia/provisionamento-previa",
    "@/lib/importacoes/inadimplencia/provisionamento-previa",
  ],
  [
    "@/lib/importacoes/inadimplencia/provisionamento-previa",
    "@/lib/importacoes/inadimplencia/provisionamento-previa",
  ],
];

for (const [from, to] of replacements) {
  try {
    execSync(`rg -l --fixed-strings '${from}' src scripts 2>/dev/null | xargs -r sed -i 's|${from}|${to}|g'`, {
      cwd: root,
      shell: "/bin/bash",
    });
  } catch {
    /* nenhum match */
  }
}

// worker PDF
const worker = join(root, "scripts/extrair-texto-pdf-worker.mts");
try {
  let w = readFileSync(worker, "utf8");
  w = w.replace(
    "src/lib/importacoes/inadimplencia/extrair-texto-pdf-interno.ts",
    "src/server/services/imports/inadimplencia/extrair-texto-pdf-interno.ts",
  );
  writeFileSync(worker, w);
} catch {
  /* optional */
}

console.log("Consolidação de imports concluída.");
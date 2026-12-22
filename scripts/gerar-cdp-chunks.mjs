#!/usr/bin/env node
/**
 * Atualiza arquivos CDP (chunks) a partir de Code.gs para colar no editor Apps Script.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";

const root = resolve(process.cwd(), "google-apps-script/termo-acordo-confissao-divida");
const code = readFileSync(resolve(root, "Code.gs"), "utf8");
const b64 = Buffer.from(code, "utf8").toString("base64");
const build = code.match(/SCRIPT_BUILD_MINUTA_\s*=\s*"([^"]+)"/)?.[1] ?? "?";

const CHUNK = 32_000;
const chunks = [];
for (let i = 0; i < b64.length; i += CHUNK) {
  chunks.push(b64.slice(i, i + CHUNK));
}

const cdpDir = resolve(root, "cdp");
mkdirSync(cdpDir, { recursive: true });

const chunkExprs = chunks.map((part, i) => {
  const path = resolve(cdpDir, `cdp-chunk-${i}.expr`);
  const expr = `(function(){window.__gasB64=(window.__gasB64||'')+${JSON.stringify(part)};return 'chunk-${i}';})()`;
  writeFileSync(path, expr, "utf8");
  return path;
});

const applyInner = readFileSync(resolve(cdpDir, "cdp-apply.expr"), "utf8")
  .replace(/^\(function\(\)\{/, "")
  .replace(/\}\)\(\)\s*$/, "");
const allExpr = `(function(){try{window.__gasB64='';${chunks
  .map((part) => `(function(){window.__gasB64=(window.__gasB64||'')+${JSON.stringify(part)};})()`)
  .join(";")};${applyInner};}catch(e){return String(e);}})()`;

writeFileSync(resolve(cdpDir, "b64-chunks.json"), JSON.stringify({ build, chunks: chunks.length, totalB64: b64.length }), "utf8");
writeFileSync(resolve(cdpDir, "cdp-sync-all.expr"), allExpr, "utf8");

console.log("Build:", build);
console.log("Code.gs bytes:", code.length);
console.log("B64 chunks:", chunks.length);
console.log("Wrote:", chunkExprs.join(", "));
console.log("cdp-sync-all.expr updated");
#!/usr/bin/env node
/**
 * Gera expressão para colar no console do Apps Script (Monaco) e sincronizar Code.gs.
 * Uso: node scripts/build-gas-sync-expr.mjs > /tmp/gas-sync.js
 * Depois: Implantar → Nova versão do aplicativo da Web.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(process.cwd(), "google-apps-script/termo-acordo-confissao-divida");
const code = readFileSync(resolve(root, "Code.gs"), "utf8");
const b64 = Buffer.from(code, "utf8").toString("base64");

const outPath = resolve(root, "cdp/cdp-sync-expr.txt");
const expr = `(function(){var code=decodeURIComponent(escape(atob(${JSON.stringify(b64)})));monaco.editor.getModels()[0].setValue(code);var m=code.match(/SCRIPT_BUILD_MINUTA_\\s*=\\s*"([^"]+)"/);return 'synced '+(m?m[1]:'?');})()`;

writeFileSync(outPath, expr, "utf8");
const build = code.match(/SCRIPT_BUILD_MINUTA_\s*=\s*"([^"]+)"/);
console.log("Build:", build?.[1] ?? "?");
console.log("Bytes Code.gs:", code.length);
console.log("Escrito:", outPath);
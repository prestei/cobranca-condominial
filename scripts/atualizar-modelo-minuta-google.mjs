#!/usr/bin/env node
/**
 * Atualiza o Google Docs do modelo (marcadores nos itens a/b ou templateização completa).
 * Requer Code.gs v16+ implantado no Apps Script (Nova versão do aplicativo da Web).
 *
 * Uso:
 *   node scripts/atualizar-modelo-minuta-google.mjs marcadoresPagamento
 *   node scripts/atualizar-modelo-minuta-google.mjs templateizarModelo
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

function carregarEnv() {
  const path = resolve(process.cwd(), ".env");
  let raw = "";
  try {
    raw = readFileSync(path, "utf8");
  } catch {
    console.error("Arquivo .env não encontrado.");
    process.exit(1);
  }
  const env = {};
  for (const line of raw.split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq < 0) continue;
    env[t.slice(0, eq).trim()] = t.slice(eq + 1).trim();
  }
  return env;
}

const acao = process.argv[2] || "marcadoresPagamento";
const docId = process.argv[3] || "1gG6O_Z1FVy4hoC50hVZneqGBCpBSJ5OLZ11LOI1vMWo";
const env = carregarEnv();
const url = env.MINUTA_GOOGLE_SCRIPT_WEB_APP_URL;
const token = env.MINUTA_GOOGLE_SCRIPT_TOKEN;

if (!url || !token) {
  console.error("Defina MINUTA_GOOGLE_SCRIPT_WEB_APP_URL e MINUTA_GOOGLE_SCRIPT_TOKEN no .env");
  process.exit(1);
}

const body = JSON.stringify({
  token,
  acao,
  googleDocumentId: docId,
});

const res = await fetch(url, {
  method: "POST",
  headers: { "Content-Type": "application/json", Accept: "application/json" },
  redirect: "follow",
  body,
});

const text = await res.text();
let json;
try {
  json = JSON.parse(text);
} catch {
  console.error("Resposta não JSON (HTTP", res.status + "):", text.slice(0, 500));
  process.exit(1);
}

console.log(JSON.stringify(json, null, 2));

if (!res.ok || json.error) {
  process.exit(1);
}
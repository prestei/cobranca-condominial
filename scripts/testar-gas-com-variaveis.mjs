#!/usr/bin/env node
/** Mede POST ao Apps Script com payload completo (como o servidor envia). */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { performance } from "node:perf_hooks";
async function loadGasFetch() {
  try {
    const { Agent, fetch: undiciFetch } = await import("undici");
    const dispatcher = new Agent({
      headersTimeout: Number(process.env.GAS_TIMEOUT_MS ?? 600_000),
      bodyTimeout: Number(process.env.GAS_TIMEOUT_MS ?? 600_000),
      connectTimeout: 120_000,
    });
    return (url, init) => undiciFetch(url, { ...init, dispatcher });
  } catch {
    process.env.UNDICI_HEADERS_TIMEOUT = String(process.env.GAS_TIMEOUT_MS ?? 600_000);
    process.env.UNDICI_BODY_TIMEOUT = String(process.env.GAS_TIMEOUT_MS ?? 600_000);
    return fetch;
  }
}

function loadEnv() {
  const raw = readFileSync(resolve(process.cwd(), ".env"), "utf8");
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

const env = loadEnv();
const base = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const propostaId = process.env.PROPOSTA_ID?.trim();
if (!propostaId) {
  console.error("PROPOSTA_ID obrigatório");
  process.exit(1);
}

const jar = new Map();
function storeCookies(res) {
  for (const line of res.headers.getSetCookie?.() ?? []) {
    const part = line.split(";")[0];
    const eq = part.indexOf("=");
    if (eq > 0) jar.set(part.slice(0, eq), part.slice(eq + 1));
  }
}
const cookie = () => [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");

async function login() {
  const res = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ codigo: "PRESTEI", password: "prestei2026*" }),
  });
  storeCookies(res);
  if (!res.ok) throw new Error(`login ${res.status}`);
}

async function main() {
  await login();
  const vRes = await fetch(`${base}/api/propostas/${propostaId}/minuta/variaveis`, {
    headers: { cookie: cookie() },
  });
  const payload = await vRes.json();
  if (!vRes.ok) throw new Error(JSON.stringify(payload));

  const body = {
    token: env.MINUTA_GOOGLE_SCRIPT_TOKEN,
    propostaId,
    googleDocumentId: payload.googleDocumentId,
    variaveis: payload.variaveis,
    anexoComposicaoDebitos: payload.anexoComposicaoDebitos,
    tituloModelo: payload.tituloModelo,
    modo: "exportar",
  };
  const bodyBytes = JSON.stringify(body).length;
  const t0 = performance.now();
  const gasFetch = await loadGasFetch();
  const res = await gasFetch(env.MINUTA_GOOGLE_SCRIPT_WEB_APP_URL, {
    method: "POST",
    redirect: "follow",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
  });
  const ms = Math.round(performance.now() - t0);
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    console.log({ ms, bodyBytes, preview: text.slice(0, 300) });
    process.exit(1);
  }
  console.log({
    ms,
    bodyBytes,
    keys: Object.keys(json),
    build: json.build,
    documentId: json.documentId,
    error: json.error,
    pdfLen: json.pdfBase64?.length ?? 0,
    exportUrlDocx: json.exportUrlDocx?.slice(0, 80),
  });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
#!/usr/bin/env node
/**
 * Garante: export em cache não chama Apps Script e devolve link docs.google.com/export.
 * Uso: BASE_URL=http://localhost:3000 PROPOSTA_ID=… node scripts/verificar-minuta-export.mjs
 */
import { performance } from "node:perf_hooks";

const base = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const propostaId = process.env.PROPOSTA_ID?.trim();
if (!propostaId) {
  console.error("Defina PROPOSTA_ID (proposta Aceita com minuta_google_document_id preenchido).");
  process.exit(1);
}

const jar = new Map();
function storeCookies(res) {
  const raw = res.headers.getSetCookie?.() ?? [];
  for (const line of raw) {
    const part = line.split(";")[0];
    const eq = part.indexOf("=");
    if (eq > 0) jar.set(part.slice(0, eq), part.slice(eq + 1));
  }
}
const cookieHeader = () =>
  [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");

async function login() {
  const res = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ codigo: "PRESTEI", password: "prestei2026*" }),
  });
  storeCookies(res);
  if (!res.ok) throw new Error(`Login falhou: ${res.status}`);
}

async function exportar() {
  const t0 = performance.now();
  const res = await fetch(`${base}/api/propostas/${propostaId}/minuta/export?formato=docx`, {
    headers: { cookie: cookieHeader() },
  });
  const ms = Math.round(performance.now() - t0);
  const body = await res.text();
  if (!res.ok) throw new Error(`Export ${res.status}: ${body.slice(0, 200)}`);
  const json = JSON.parse(body);
  if (!json.emCache) {
    throw new Error("Esperava emCache:true (preencha minuta_google_document_id ou gere o termo uma vez).");
  }
  if (!String(json.exportUrl).includes("docs.google.com/document/") || !json.exportUrl.includes("/export?")) {
    throw new Error(`exportUrl inválida: ${json.exportUrl}`);
  }
  if (body.length > 4000) {
    throw new Error(`Resposta grande demais (${body.length} bytes) — arquivo não deve passar pelo servidor.`);
  }
  return { ms, json };
}

async function downloadRedirect() {
  const res = await fetch(`${base}/api/propostas/${propostaId}/minuta/download?formato=docx`, {
    redirect: "manual",
    headers: { cookie: cookieHeader() },
  });
  if (res.status !== 302) throw new Error(`Download deveria 302, veio ${res.status}`);
  const loc = res.headers.get("location") ?? "";
  if (!loc.includes("docs.google.com/document/") || !loc.includes("/export?")) {
    throw new Error(`Redirect inválido: ${loc}`);
  }
  return loc;
}

try {
  await login();
  const { ms, json } = await exportar();
  const redirect = await downloadRedirect();
  console.log(
    JSON.stringify(
      {
        ok: true,
        propostaId,
        exportMs: ms,
        emCache: json.emCache,
        exportUrl: json.exportUrl,
        downloadRedirect: redirect,
        bodyBytes: JSON.stringify(json).length,
      },
      null,
      2,
    ),
  );
  if (ms > 5000) {
    console.error("Aviso: export em cache levou mais de 5s.");
    process.exit(1);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
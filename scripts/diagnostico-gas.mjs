#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

function env() {
  const raw = readFileSync(resolve(process.cwd(), ".env"), "utf8");
  const out = {};
  for (const line of raw.split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq < 0) continue;
    out[t.slice(0, eq).trim()] = t.slice(eq + 1).trim();
  }
  return out;
}

const { MINUTA_GOOGLE_SCRIPT_TOKEN: token, MINUTA_GOOGLE_SCRIPT_WEB_APP_URL: url, DOMAIN: domain } = env();
const propostaId = process.env.PROPOSTA_ID?.trim() || "5fb53e3d-8d38-49c5-b235-2dde91212fbf";
const docId = process.env.GOOGLE_DOC_ID?.trim() || "1gG6O_Z1FVy4hoC50hVZneqGBCpBSJ5OLZ11LOI1vMWo";

async function post(label, body) {
  const t0 = Date.now();
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ token, ...body }),
    signal: AbortSignal.timeout(Number(process.env.GAS_TIMEOUT_MS ?? 120_000)),
  });
  const text = await res.text();
  console.log(label, { ms: Date.now() - t0, status: res.status, preview: text.slice(0, 500) });
}

const apiBase = `https://${domain || "danieljorgeadv.com"}`;
const vres = await fetch(`${apiBase}/api/propostas/${propostaId}/minuta/variaveis`, {
  headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
  signal: AbortSignal.timeout(60_000),
});
console.log("variaveis_api", { status: vres.status, preview: (await vres.text()).slice(0, 300) });

await post("ping", { acao: "ping" });
await post("light", { propostaId, googleDocumentId: docId });
await post("exportar", { propostaId, modo: "exportar", googleDocumentId: docId });
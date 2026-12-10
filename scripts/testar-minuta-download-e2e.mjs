#!/usr/bin/env node
/** Mede tempo do download da minuta via API local (302 Google ou blob). */
import { performance } from "node:perf_hooks";

const base = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const propostaId = process.env.PROPOSTA_ID?.trim();
if (!propostaId) {
  console.error("Defina PROPOSTA_ID");
  process.exit(1);
}

let sessionCookie = "";

async function login() {
  const res = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ codigo: "PRESTEI", password: "prestei2026*" }),
  });
  const setCookie = res.headers.getSetCookie?.() ?? [];
  sessionCookie = setCookie.map((c) => c.split(";")[0]).join("; ");
  if (!res.ok) throw new Error(`login ${res.status}`);
}

async function download(formato = "docx") {
  const t0 = performance.now();
  const res = await fetch(`${base}/api/propostas/${propostaId}/minuta/download?formato=${formato}`, {
    redirect: "manual",
    headers: { Cookie: sessionCookie },
  });
  const ms = Math.round(performance.now() - t0);
  return { ms, status: res.status, location: res.headers.get("location"), size: res.headers.get("content-length") };
}

try {
  await login();
  const first = await download();
  const second = await download();
  console.log(JSON.stringify({ propostaId, first, second }, null, 2));
  if (first.status === 302 && second.status === 302 && second.ms < 5000) {
    console.log("ok: cache/redirect rapido na 2a chamada");
  }
} catch (e) {
  console.error(e);
  process.exit(1);
}
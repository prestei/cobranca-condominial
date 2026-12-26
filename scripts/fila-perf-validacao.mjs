#!/usr/bin/env node
/**
 * Medições HTTP da fila (requer `npm run dev` e banco seed).
 * Uso: node scripts/fila-perf-validacao.mjs [--base=http://127.0.0.1:3000]
 */
const base =
  process.argv.find((a) => a.startsWith("--base="))?.slice("--base=".length) ?? "http://127.0.0.1:3000";
const URL_FILA_GESTAO = "/api/fila?page=1&listagemAgrupada=1&pageSize=3000";
const SENHAS = ["danieljorge*2026*", "12345"];
const repeticoes = process.argv.includes("--once") ? 1 : 3;

async function login(codigo) {
  let lastErr = "";
  for (const password of SENHAS) {
    const res = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ codigo, password }),
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok) {
      const setCookie = res.headers.getSetCookie?.() ?? [];
      const cookie = setCookie.map((c) => c.split(";")[0]).join("; ");
      return { cookie, user: body.user };
    }
    lastErr = body.error ?? String(res.status);
  }
  throw new Error(`login ${codigo}: ${lastErr}`);
}

async function medirFila(cookie, label) {
  const t0 = performance.now();
  const res = await fetch(`${base}${URL_FILA_GESTAO}`, { headers: { Cookie: cookie } });
  const wallMs = performance.now() - t0;
  const perfHeader = res.headers.get("x-fila-perf");
  const body = await res.text();
  let itemCount = null;
  try {
    const json = JSON.parse(body);
    itemCount = json.itens?.length ?? null;
  } catch {
    /* ignore */
  }
  return {
    label,
    status: res.status,
    wallMs: Math.round(wallMs),
    bodyKb: Math.round((body.length / 1024) * 10) / 10,
    itemCount,
    perf: perfHeader ? JSON.parse(perfHeader) : null,
    serverTiming: res.headers.get("server-timing"),
  };
}

async function main() {
  const { cookie, user } = await login("MILENA");
  console.log(`Sessão: ${user?.nome ?? user?.codigo ?? "MILENA"} (${base})\n`);

  // Padrão: 3 GETs (simula fan-out antigo no cliente). Use --once para medir carga única pós-correção.
  const serie = [];
  for (let i = 1; i <= repeticoes; i += 1) {
    serie.push(await medirFila(cookie, `request-${i}`));
  }

  const rows = [
    ["Cenário", "HTTP", "Wall (ms)", "Payload (KB)", "Itens", "totalMs (srv)", "montarItensMs", "loadCadastrosMs"],
    ...serie.map((r) => [
      r.label,
      r.status,
      r.wallMs,
      r.bodyKb,
      r.itemCount ?? "—",
      r.perf?.totalMs != null ? Math.round(r.perf.totalMs) : "—",
      r.perf?.montarItensMs != null ? Math.round(r.perf.montarItensMs) : "—",
      r.perf?.loadCadastrosMs != null ? Math.round(r.perf.loadCadastrosMs) : "—",
    ]),
  ];

  const colWidths = rows[0].map((_, col) => Math.max(...rows.map((row) => String(row[col]).length)));
  for (const row of rows) {
    console.log(row.map((cell, i) => String(cell).padEnd(colWidths[i])).join("  "));
  }

  console.log("\nDetalhe request-1 (X-Fila-Perf):");
  console.log(JSON.stringify(serie[0].perf, null, 2));
}

main().catch((err) => {
  console.error(err.message ?? err);
  process.exit(1);
});
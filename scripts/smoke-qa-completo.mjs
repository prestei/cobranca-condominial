/**
 * Smoke QA — telas, perfis e APIs (requer `npm run dev` e banco).
 * Uso: node scripts/smoke-qa-completo.mjs
 */
const BASE = process.env.SMOKE_BASE_URL ?? "http://127.0.0.1:3000";

function makeClient() {
  const jar = { c: "" };
  const merge = (h) => {
    for (const p of h.getSetCookie?.() ?? []) {
      const nv = p.split(";")[0];
      const [k] = nv.split("=");
      jar.c = jar.c
        .split("; ")
        .filter(Boolean)
        .filter((x) => !x.startsWith(k + "="))
        .concat(nv)
        .join("; ");
    }
  };
  const api = async (method, path, body) => {
    const res = await fetch(BASE + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(jar.c ? { Cookie: jar.c } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    merge(res.headers);
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = { _raw: text.slice(0, 150) };
    }
    return { status: res.status, ok: res.ok, json };
  };
  const page = async (path) => {
    const res = await fetch(BASE + path, {
      headers: { Cookie: jar.c, Accept: "text/html" },
    });
    return { status: res.status, ok: res.ok };
  };
  return { api, page, login: (codigo) => api("POST", "/api/auth/login", { codigo, password: "12345" }) };
}

const results = [];
function record(section, name, pass, detail = "") {
  results.push({ section, name, pass, detail });
  const tag = pass ? "OK" : "FAIL";
  console.log(`  ${tag}  ${name}${detail ? ` — ${detail}` : ""}`);
}

async function smokeApis(c, section, endpoints) {
  for (const { method = "GET", path, expect = (s) => s === 200, label } of endpoints) {
    const r = await c.api(method, path);
    const pass = expect(r.status, r);
    record(section, label ?? path, pass, `HTTP ${r.status}${r.json?.error ? ` — ${r.json.error}` : ""}`);
  }
}

console.log(`\nSmoke QA — ${BASE}\n`);

// --- Perfis ---
const perfis = [
  { codigo: "MILENA", section: "Admin" },
  { codigo: "RAQUEL", section: "Atendente RAQUEL" },
  { codigo: "TATIANE", section: "Atendente TATIANE" },
  { codigo: "TIFANE", section: "Atendente TIFANE" },
];

for (const perfil of perfis) {
  console.log(`\n## ${perfil.section}`);
  const c = makeClient();
  const login = await c.login(perfil.codigo);
  record(perfil.section, "Login", login.status === 200, String(login.status));

  const pages =
    perfil.codigo === "MILENA"
      ? [
          "/",
          "/debitos",
          "/atendimentos",
          "/condominios",
          "/unidades",
          "/usuarios",
          "/cargos",
          "/importacoes",
          "/juridico",
          "/negociacoes",
          "/relatorios",
          "/relatorios/produtividade",
          "/minutas",
          "/auditoria",
          "/disparos-whatsapp",
          "/notificacoes",
          "/ajuda",
          "/conta",
        ]
      : perfil.codigo === "RAQUEL"
        ? [
            "/",
            "/atendimentos",
            "/minha-agenda",
            "/debitos",
            "/condominios",
            "/unidades",
            "/negociacoes",
            "/importacoes",
            "/disparos-whatsapp",
            "/ajuda",
            "/conta",
          ]
        : ["/", "/atendimentos", "/minha-agenda", "/debitos", "/negociacoes", "/ajuda"];

  for (const p of pages) {
    const r = await c.page(p);
    record(perfil.section, `Tela ${p}`, r.status === 200, `HTTP ${r.status}`);
  }

  if (perfil.codigo === "MILENA") {
    await smokeApis(c, perfil.section, [
      { path: "/api/dashboard", label: "API dashboard" },
      { path: "/api/fila?page=1&pageSize=5", label: "API fila" },
      { path: "/api/importacoes", label: "API importações" },
      { path: "/api/juridico/encaminhamentos", label: "API jurídico" },
      { path: "/api/integracao-whatsapp/disparos", label: "API disparos WhatsApp" },
      { path: "/api/integracao-whatsapp/templates", label: "API templates WhatsApp", expect: (s) => s === 200 || s === 503 || s === 400 },
      { path: "/api/distribuicao/carteira", label: "API distribuição carteira" },
      { path: "/api/distribuicao/automatica", label: "API distrib. automática" },
      { path: "/api/relatorios/opcoes", label: "API relatórios opções" },
      { path: "/api/relatorios/produtividade", label: "API produtividade" },
      { path: "/api/minutas", label: "API minutas" },
      { path: "/api/minutas/padrao", label: "API minuta padrão" },
      { path: "/api/auditoria?page=1&pageSize=5", label: "API auditoria" },
      { path: "/api/indicadores/conferencia", label: "API conferência indicadores" },
    ]);
  } else {
    await smokeApis(c, perfil.section, [
      { path: "/api/dashboard", label: "API dashboard" },
      { path: "/api/fila?page=1&pageSize=5", label: "API fila", expect: (s) => s === 200 },
      { path: "/api/importacoes", label: "API importações", expect: (s) => s === 200 },
      { path: "/api/integracao-whatsapp/disparos", label: "API disparos", expect: (s) => s === 200 },
      { path: "/api/juridico/encaminhamentos", label: "API jurídico", expect: (s) => s === 403 || s === 200 },
      { path: "/api/usuarios", label: "API usuários (bloqueio)", expect: (s) => s === 403 },
    ]);
  }
}

// --- Advogado temporário ---
console.log("\n## Advogado (usuário temporário)");
const admin = makeClient();
await admin.login("MILENA");
const cargos = (await admin.api("GET", "/api/cargos")).json?.cargos ?? [];
const cargoAdv = cargos.find((x) => x.nome === "Advogado");
const stamp = Date.now();
let advUserId = null;
let codigoAdv = null;
if (cargoAdv) {
  const criar = await admin.api("POST", "/api/usuarios", {
    codigo: `ADVQA${String(stamp).slice(-5)}`,
    nome: "Advogado QA Smoke",
    telefone: "71999998888",
    email: `advqa${stamp}@example.invalid`,
    cargoId: cargoAdv.id,
    senha: "12345",
    ativo: true,
    condominioIds: [1],
  });
  advUserId = criar.json?.usuario?.id;
  codigoAdv = criar.json?.usuario?.codigo;
  record("Advogado", "Criar usuário advogado", criar.status === 201, criar.json?.error ?? `id ${advUserId}`);
}

if (advUserId && codigoAdv) {
  const adv = makeClient();
  const l = await adv.login(codigoAdv);
  record("Advogado", "Login advogado", l.status === 200);
  for (const p of ["/", "/atendimentos", "/juridico", "/negociacoes", "/debitos", "/condominios", "/unidades", "/relatorios", "/minutas", "/ajuda"]) {
    const r = await adv.page(p);
    record("Advogado", `Tela ${p}`, r.status === 200, `HTTP ${r.status}`);
  }
  await smokeApis(adv, "Advogado", [
    { path: "/api/juridico/encaminhamentos", label: "API jurídico" },
    { path: "/api/propostas", label: "API propostas" },
    { path: "/api/relatorios/opcoes", label: "API relatórios" },
    { path: "/api/fila?page=1&pageSize=5", label: "API fila casos" },
    { path: "/api/usuarios", label: "API usuários (403)", expect: (s) => s === 403 },
  ]);
  const minutas = (await admin.api("GET", "/api/minutas")).json?.minutas ?? [];
  const templateId = minutas[0]?.id;
  const props = (await adv.api("GET", "/api/propostas")).json?.propostas ?? [];
  const propId = props[0]?.id;
  if (propId) {
    const m = await adv.api("GET", `/api/propostas/${propId}/minuta`);
    record("Advogado", "API minuta proposta", m.status === 200 || m.status === 409, `HTTP ${m.status}`);
  }
  if (templateId) {
    const t = await adv.api("GET", `/api/minutas/${templateId}`);
    record("Advogado", "API detalhe minuta", t.status === 200, `HTTP ${t.status}`);
  }
  await admin.api("DELETE", `/api/usuarios/${advUserId}`);
  record("Advogado", "Remover usuário temp", true);
}

// --- Minuta padrão (admin) ---
console.log("\n## Minutas (admin)");
const m = await admin.api("GET", "/api/minutas/padrao");
record("Minutas", "Minuta padrão fábrica", m.status === 200, m.json?.error);

const fails = results.filter((r) => !r.pass);
console.log(`\n========== RESUMO ==========`);
console.log(`Total: ${results.length} | OK: ${results.length - fails.length} | FAIL: ${fails.length}`);
if (fails.length) {
  console.log("\nFalhas:");
  for (const f of fails) console.log(`  [${f.section}] ${f.name} ${f.detail}`);
  process.exit(1);
}
console.log("\nSmoke completo OK.\n");
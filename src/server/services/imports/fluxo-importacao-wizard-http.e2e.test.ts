import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

const BASE = process.env.IMPORT_E2E_BASE_URL ?? "http://localhost:3000";
const FIXTURE_ALAMEDA = path.join(
  process.cwd(),
  "src/test/fixtures/relatorio-inadimplencia-alameda-das-flores.pdf",
);
const FIXTURE_FLORATTA = path.join(
  process.cwd(),
  "src/test/fixtures/relatorio-contatos-unidades-floratta.pdf",
);

async function servidorDisponivel(): Promise<boolean> {
  try {
    const response = await fetch(`${BASE}/login`, { method: "GET", signal: AbortSignal.timeout(2_000) });
    return response.ok || response.status === 307;
  } catch {
    return false;
  }
}

async function loginAdmin(): Promise<Map<string, string>> {
  const cookies = new Map<string, string>();
  const response = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ codigo: "MILENA", password: "danieljorge*2026*" }),
  });
  assert.equal(response.ok, true, "login falhou");
  const setCookie = response.headers.getSetCookie?.() ?? [];
  for (const linha of setCookie) {
    const [par] = linha.split(";");
    const [nome, valor] = par.split("=");
    if (nome && valor) cookies.set(nome.trim(), valor.trim());
  }
  return cookies;
}

function headerCookie(cookies: Map<string, string>): string {
  return [...cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

async function enviarArquivo(
  cookies: Map<string, string>,
  modulo: "debitos" | "contatos-unidades",
  arquivoPath: string,
  nomeArquivo: string,
): Promise<{ processoId: string; hashArquivo: string; quantidadeRegistros: number }> {
  const buffer = readFileSync(arquivoPath);
  const form = new FormData();
  form.set("modulo", modulo);
  form.set("arquivo", new File([buffer], nomeArquivo, { type: "application/pdf" }));

  const response = await fetch(`${BASE}/api/importacoes/arquivo`, {
    method: "POST",
    headers: { Cookie: headerCookie(cookies) },
    body: form,
  });
  const body = (await response.json()) as {
    recebimento?: { processoId: string; hashArquivo: string; quantidadeRegistros: number };
    error?: string;
  };
  assert.equal(response.ok, true, body.error ?? "upload falhou");
  assert.ok(body.recebimento);
  return body.recebimento!;
}

test("E2E HTTP (mesmo fluxo do wizard) — inadimplência Alameda: upload + prévia com unidade 001", async (t) => {
    if (!(await servidorDisponivel())) {
      t.skip("servidor local indisponível (npm run dev)");
      return;
    }
    const cookies = await loginAdmin();
    const receb = await enviarArquivo(cookies, "debitos", FIXTURE_ALAMEDA, "relatorio-inadimplencia-alameda-das-flores.pdf");
    assert.ok(receb.quantidadeRegistros >= 200);

    const previewResponse = await fetch(`${BASE}/api/importacoes/debitos/preview`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: headerCookie(cookies) },
      body: JSON.stringify({
        origem: "PDF",
        arquivo: "relatorio-inadimplencia-alameda-das-flores.pdf",
        processoId: receb.processoId,
        hashArquivo: receb.hashArquivo,
      }),
    });
    const previewBody = (await previewResponse.json()) as {
      preview?: { linhas?: Array<{ resumo?: { unidade?: string; condominio?: string } }> };
      error?: string;
    };
    assert.equal(previewResponse.ok, true, previewBody.error);
    const linhas = previewBody.preview?.linhas ?? [];
    assert.ok(linhas.length >= 200);
    const primeira = linhas[0]?.resumo;
    assert.equal(primeira?.unidade, "001");
    assert.match(primeira?.condominio ?? "", /alameda das flores/i);
});

test("E2E HTTP — contatos Floratta: upload redireciona módulo e gera muitos registros", async (t) => {
    if (!(await servidorDisponivel())) {
      t.skip("servidor local indisponível (npm run dev)");
      return;
    }
    const cookies = await loginAdmin();
    const receb = await enviarArquivo(
      cookies,
      "contatos-unidades",
      FIXTURE_FLORATTA,
      "relatorio-contatos-unidades-floratta.pdf",
    );
    assert.ok(receb.quantidadeRegistros >= 10);

    const previewResponse = await fetch(`${BASE}/api/importacoes/contatos-unidades/preview`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: headerCookie(cookies) },
      body: JSON.stringify({
        origem: "Exportação da carteira",
        arquivo: "relatorio-contatos-unidades-floratta.pdf",
        processoId: receb.processoId,
        hashArquivo: receb.hashArquivo,
      }),
    });
    const previewBody = (await previewResponse.json()) as {
      preview?: { linhas?: Array<{ resumo?: { unidade?: string; responsavel?: string } }> };
      error?: string;
    };
    assert.equal(previewResponse.ok, true, previewBody.error);
    const pedro = (previewBody.preview?.linhas ?? []).find((l) =>
      /pedro lucas/i.test(l.resumo?.responsavel ?? ""),
    );
    assert.ok(pedro);
    assert.match(pedro.resumo?.unidade ?? "", /001-01|001 01/);
});
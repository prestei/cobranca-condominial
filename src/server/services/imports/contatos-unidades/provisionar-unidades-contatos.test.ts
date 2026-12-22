import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import type { Cadastros, Condominio } from "@/data/catalogo";
import { adaptadorImportacaoContatosUnidades } from "@/lib/importacao-centro/adaptadores/contatos-unidades";
import type { ContextoLeituraImportacao } from "@/lib/importacao-centro/contexto-leitura-importacao";
import { interpretarMatrizContatosUnidades } from "@/lib/importacoes/contatos-unidades/importar-matriz";
import { interpretarPdfContatosUnidades } from "@/lib/importacoes/contatos-unidades/interpretar-relatorio-contatos";
import { provisionarUnidadesImportacaoContatos } from "@/lib/importacoes/contatos-unidades/provisionar-unidades-contatos";

const fixturePdf = path.join(
  process.cwd(),
  "src/test/fixtures/relatorio-contatos-unidades-floratta.pdf",
);

const CONDOMINIO_CADASTRO = "Condomínio Residencial Floratta";
const CONDOMINIO_ID = 17;

function leituraComFloratta(opcoes?: { semCondominio?: boolean }): ContextoLeituraImportacao {
  const condominio: Condominio = {
    id: CONDOMINIO_ID,
    nome: CONDOMINIO_CADASTRO,
    identificadorExterno: "FLORATTA",
    status: "Ativo",
    advogados: ["Dra. Jullyane"],
    administradora: "",
    observacao: "",
    cidade: "Feira de Santana",
    estado: "BA",
  };
  const cadastros = {
    condominios: opcoes?.semCondominio ? [] : [condominio],
    unidades: [],
    responsaveis: [],
    vinculos: [],
    usuarios: [],
    cargos: [],
    debitos: [],
    importacoes: [],
    auditoria: [],
    atribuicoesCobranca: [],
  } as unknown as Cadastros;
  return {
    cadastros,
    efeitos: {
      sequencias: {
        condominio: 100,
        unidade: 5000,
        responsavel: 7000,
        vinculo: 8000,
        debito: 9000,
        importacao: 1000,
        auditoria: 1100,
        atribuicaoCobranca: 1200,
      },
      auditoriaNovos: [],
      atribuicoesNovos: [],
      importacoes: [],
    },
  } as ContextoLeituraImportacao;
}

test("contatos — provisiona unidades ausentes do Floratta e libera importação", async () => {
  const buffer = readFileSync(fixturePdf);
  const pdf = await interpretarPdfContatosUnidades(buffer);
  assert.ok(pdf);

  const leitura = leituraComFloratta();
  const { unidadesCriadas } = await provisionarUnidadesImportacaoContatos(pdf.matriz, 1, undefined, {
    leitura,
    persistirNoBanco: false,
  });
  assert.ok(unidadesCriadas.length > 50, `criadas=${unidadesCriadas.length}`);

  const condominios = [{ id: CONDOMINIO_ID, nome: CONDOMINIO_CADASTRO }];
  const unidades = leitura.cadastros.unidades.map((item) => ({
    id: item.id,
    condominioId: item.condominioId,
    identificacao: item.identificacao,
    bloco: item.bloco ?? "",
  }));
  const { importaveis, linhas } = interpretarMatrizContatosUnidades(pdf.matriz, condominios, unidades);
  const errosUnidade = linhas.filter((l) => l.erro?.includes("Unidade não encontrada"));
  assert.equal(errosUnidade.length, 0);
  assert.ok(importaveis.length >= 600, `importáveis=${importaveis.length}`);
  assert.ok(importaveis.some((p) => /pedro lucas/i.test(p.responsavel.nome)));
});

test("contatos — prepararContexto usa catálogo completo após provisionar (não só carteira)", async () => {
  const buffer = readFileSync(fixturePdf);
  const pdf = await interpretarPdfContatosUnidades(buffer);
  assert.ok(pdf);

  const leitura = leituraComFloratta();
  // Simula carteira RE com poucas unidades: escopoUnidades devolveria só estas.
  for (let i = 1; i <= 3; i += 1) {
    const id = 9000 + i;
    leitura.cadastros.unidades.push({
      id,
      condominioId: CONDOMINIO_ID,
      identificacao: String(i).padStart(2, "0"),
      bloco: "001",
      tipo: "Apartamento",
      status: "Ativa",
      situacao: "Sem cobrança",
    });
    leitura.cadastros.atribuicoesCobranca = [
      ...(leitura.cadastros.atribuicoesCobranca ?? []),
      {
        id: i,
        unidadeId: id,
        atendenteId: 42,
        atribuidoPorId: 1,
        atribuidoEm: "2024-01-01T00:00:00.000Z",
        encerradoEm: null,
        motivo: "teste",
        anteriorAtendenteId: null,
      },
    ];
  }

  await provisionarUnidadesImportacaoContatos(pdf.matriz, 1, undefined, {
    leitura,
    persistirNoBanco: false,
  });

  const contexto = adaptadorImportacaoContatosUnidades.prepararContexto(42, leitura);
  assert.ok(
    contexto.unidades.length > 50,
    `contexto.unidades=${contexto.unidades.length} (esperado catálogo completo, não só carteira)`,
  );

  const { importaveis, linhas } = interpretarMatrizContatosUnidades(
    pdf.matriz,
    contexto.condominios,
    contexto.unidades,
  );
  const errosUnidade = linhas.filter((l) => l.erro?.includes("Unidade não encontrada"));
  assert.equal(errosUnidade.length, 0);
  assert.ok(importaveis.length >= 600, `importáveis=${importaveis.length}`);
});

test("contatos — provisiona condomínio ausente e libera importação", async () => {
  const buffer = readFileSync(fixturePdf);
  const pdf = await interpretarPdfContatosUnidades(buffer);
  assert.ok(pdf);

  const leitura = leituraComFloratta({ semCondominio: true });
  const { condominiosCriados, unidadesCriadas } = await provisionarUnidadesImportacaoContatos(
    pdf.matriz,
    1,
    undefined,
    { leitura, persistirNoBanco: false, origem: "Exportação da carteira" },
  );
  assert.equal(condominiosCriados.length, 1);
  assert.match(condominiosCriados[0]!.nome, /floratta/i);
  assert.ok(unidadesCriadas.length > 50, `unidades=${unidadesCriadas.length}`);

  const condominios = leitura.cadastros.condominios.map((item) => ({ id: item.id, nome: item.nome }));
  const unidades = leitura.cadastros.unidades.map((item) => ({
    id: item.id,
    condominioId: item.condominioId,
    identificacao: item.identificacao,
    bloco: item.bloco ?? "",
  }));
  const { importaveis, linhas } = interpretarMatrizContatosUnidades(pdf.matriz, condominios, unidades);
  const errosCondominio = linhas.filter((l) => l.erro?.includes("Condomínio"));
  const errosUnidade = linhas.filter((l) => l.erro?.includes("Unidade não encontrada"));
  assert.equal(errosCondominio.length, 0);
  assert.equal(errosUnidade.length, 0);
  assert.ok(importaveis.length >= 600, `importáveis=${importaveis.length}`);
});

test("contatos — não recria unidade já cadastrada", async () => {
  const buffer = readFileSync(fixturePdf);
  const pdf = await interpretarPdfContatosUnidades(buffer);
  assert.ok(pdf);

  const leitura = leituraComFloratta();
  leitura.cadastros.unidades.push({
    id: 1001,
    condominioId: CONDOMINIO_ID,
    identificacao: "01",
    bloco: "001",
    tipo: "Apartamento",
    status: "Ativa",
    situacao: "Sem cobrança",
  });

  const { unidadesCriadas } = await provisionarUnidadesImportacaoContatos(pdf.matriz, 1, undefined, {
    leitura,
    persistirNoBanco: false,
  });
  assert.equal(
    unidadesCriadas.some((u) => u.identificacao === "01" && u.bloco === "001"),
    false,
  );
  assert.equal(
    unidadesCriadas.some((u) => u.identificacao === "001-01"),
    false,
  );
});

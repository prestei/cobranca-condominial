import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { interpretarPdfContatosUnidades } from "@/lib/importacoes/contatos-unidades/interpretar-relatorio-contatos";
import { interpretarTextoContatosUnidadesComPerfilLayout } from "@/lib/importacoes/contatos-unidades/interpretar-contatos-com-perfil-layout";
import { normalizarPerfilLayoutContatosUnidadesIa } from "@/lib/importacoes/contatos-unidades/perfil-layout-contatos-unidades-ia";
import { lerConteudoPlanilha } from "@/lib/importacoes/entrada-arquivo";
import { interpretarPdfInadimplencia } from "@/lib/importacoes/inadimplencia/interpretar-relatorio-gestao-condominial";
import { FORMATO_IMPORTACAO_RELATORIO_INADIMPLENCIA_COMPOSICAO_V1 } from "@/lib/importacoes/inadimplencia/interpretar-relatorio-composicao";

const FIXTURES = path.join(process.cwd(), "src/test/fixtures");

const TEXTO_MULTI_UNIDADE_MORADAS = `
W002C CONDOMINIO MORADAS DO PARQUE II (92)
Inadimplência com composição (detalhado)
Valores atualizados até 31/10/2026

0502 Central Park - Luis Carlos Suzart Silva
 Venc. Comp. Cód. Descrição Valor Juros Multa Atualiz. Honor. Total
 08/09/26 09/2026 582140 Cotas do Mês 990,00 17,49 19,80 0,00 205,46 1.232,75
 Total 990,00 17,49 19,80 0,00 205,46 1.232,75

0803 Central Park - Thelma Lopes da Silva
 Venc. Comp. Cód. Descrição Valor Juros Multa Atualiz. Honor. Total
 08/09/26 09/2026 582153 Cotas do Mês 415,00 7,42 8,30 0,00 86,14 516,86
 Total 415,00 7,42 8,30 0,00 86,14 516,86

0503
Hyde Park Cesar Reis Principe Costa
 Venc. Comp. Cód. Descrição Valor Juros Multa Atualiz. Honor. Total
 08/09/26 09/2026 582141 Cotas do Mês 100,00 1,00 2,00 0,00 10,00 113,00
 Total 100,00 1,00 2,00 0,00 10,00 113,00
`;

const TEXTO_CONTATOS_PAGINA_MISTA = `
W045A CONDOMINIO MORADAS CLUB AZALEIAS (56)
Contatos das unidades
 Unidade   Nome/Telefone/Celular                                Tipo           Endereço
 130.1     TERRA NOVA RODOBENS LTDA                             Proprietário   AVENIDA AZALEIAS
0101 Central Park    Jean Carlos Santos oliveira               Proprietário   RUA A
 025       VALMIR ARAUJO SOBRINHO                              Proprietário   AVENIDA AZALEIAS
`;

test("Moradas — três estilos de unidade no mesmo relatório (Central Park + Hyde 2 linhas + bloco-apto implícito)", async () => {
  const { interpretarTextoRelatorioInadimplenciaComposicao } = await import(
    "@/lib/importacoes/inadimplencia/interpretar-relatorio-composicao"
  );
  const relatorio = interpretarTextoRelatorioInadimplenciaComposicao(TEXTO_MULTI_UNIDADE_MORADAS);
  assert.equal(relatorio.formato, FORMATO_IMPORTACAO_RELATORIO_INADIMPLENCIA_COMPOSICAO_V1);
  assert.equal(relatorio.linhas.length, 3);
  const porUnidade = Object.fromEntries(
    [...new Set(relatorio.linhas.map((l) => l.unidade))].map((u) => [
      u,
      relatorio.linhas.find((l) => l.unidade === u),
    ]),
  );
  assert.equal(porUnidade["0502"]?.responsavel, "Luis Carlos Suzart Silva");
  assert.equal(porUnidade["0803"]?.responsavel, "Thelma Lopes da Silva");
  assert.equal(porUnidade["0503"]?.responsavel, "Cesar Reis Principe Costa");
  assert.deepEqual(new Set(relatorio.linhas.map((l) => l.unidade)), new Set(["0502", "0803", "0503"]));
});

test("contatos — página mista (pontuada + Moradas + simples) com perfil IA unificado", () => {
  const perfil = normalizarPerfilLayoutContatosUnidadesIa({
    estilosUnidadeInicioNome: ["pontuada", "simples_rotulo_empreendimento", "bloco_apto", "simples"],
    indentacaoContinuacaoEndereco: 40,
    indentacaoMaxFragmentoNome: 40,
  });
  assert.ok(perfil);
  const resultado = interpretarTextoContatosUnidadesComPerfilLayout(TEXTO_CONTATOS_PAGINA_MISTA, perfil, 1);
  assert.ok(resultado.linhas.length >= 3, `linhas=${resultado.linhas.length}`);
  const terra = resultado.linhas.find((l) => l.unidade === "130.1");
  assert.ok(terra, `linhas=${resultado.linhas.map((l) => l.unidade).join(",")}`);
  assert.match(terra.nome, /TERRA NOVA/i);
  const jean = resultado.linhas.find((l) => /jean carlos/i.test(l.nome));
  assert.equal(jean?.unidade, "0101");
  assert.equal(/central park/i.test(jean?.nome ?? ""), false);
  const valmir = resultado.linhas.find((l) => /valmir/i.test(l.nome));
  if (valmir) assert.equal(valmir.unidade, "025");
});

test("lerConteudoPlanilha — todos os PDFs de fixture retornam matriz utilizável", async () => {
  const pdfs = readdirSync(FIXTURES).filter((f) => f.endsWith(".pdf"));
  assert.ok(pdfs.length >= 3);
  for (const nome of pdfs) {
    const buffer = readFileSync(path.join(FIXTURES, nome));
    const lido = await lerConteudoPlanilha(buffer, "pdf");
    assert.ok(lido.quantidadeRegistros > 0, `${nome}: sem registros`);
    assert.ok(lido.matriz.length > 1, `${nome}: matriz vazia`);
    assert.equal(lido.matriz[0]?.some((c) => c.trim()), true, `${nome}: cabeçalho vazio`);
  }
});

test("lerConteudoPlanilha — Alameda preserva centenas de linhas e metadados de composição", async () => {
  const buffer = readFileSync(path.join(FIXTURES, "relatorio-inadimplencia-alameda-das-flores.pdf"));
  const lido = await lerConteudoPlanilha(buffer, "pdf");
  assert.ok(lido.quantidadeRegistros >= 200);
  assert.equal(lido.metadadosRelatorio?.tipo, FORMATO_IMPORTACAO_RELATORIO_INADIMPLENCIA_COMPOSICAO_V1);
  assert.match(lido.metadadosRelatorio?.condominioNome ?? "", /alameda das flores/i);
  const idxUnidade = lido.matriz[0]?.findIndex((c) => /unidade/i.test(c)) ?? -1;
  assert.ok(idxUnidade >= 0);
  const amostra = lido.matriz.slice(1, 40).map((linha) => linha[idxUnidade]?.trim()).filter(Boolean);
  assert.ok(amostra.every((u) => /^\d{2,4}$/.test(u)), `unidades fora do padrão: ${amostra.join(", ")}`);
});

test("determinístico vs entrada — Floratta contatos bate interpretação direta e leitura central", async () => {
  const buffer = readFileSync(path.join(FIXTURES, "relatorio-contatos-unidades-floratta.pdf"));
  const direto = await interpretarPdfContatosUnidades(buffer);
  const central = await lerConteudoPlanilha(buffer, "pdf");
  assert.ok(direto && direto.linhas.length > 10);
  assert.equal(central.quantidadeRegistros, direto.matriz.length - 1);
  assert.equal(central.matriz.length, direto.matriz.length);
  assert.deepEqual(central.matriz[0], direto.matriz[0]);
});

test("determinístico — Grand Park usa gestão (não composição) e extrai poucas unidades", async () => {
  const buffer = readFileSync(path.join(FIXTURES, "relatorio-inadimplencia-residencial-grand-park.pdf"));
  const relatorio = await interpretarPdfInadimplencia(buffer);
  const central = await lerConteudoPlanilha(buffer, "pdf");
  assert.ok(relatorio);
  assert.match(relatorio.formato, /gestao/);
  assert.ok(relatorio.linhas.length >= 1 && relatorio.linhas.length <= 30);
  assert.equal(central.quantidadeRegistros, relatorio.linhas.length);
});
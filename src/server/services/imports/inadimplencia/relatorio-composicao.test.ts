import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { FORMATO_IMPORTACAO_RELATORIO_INADIMPLENCIA_GESTAO_V1 } from "@/lib/importacoes/inadimplencia/interpretar-relatorio-gestao-condominial";
import { interpretarPdfInadimplencia } from "@/lib/importacoes/inadimplencia/interpretar-relatorio-gestao-condominial";
import {
  FORMATO_IMPORTACAO_RELATORIO_INADIMPLENCIA_COMPOSICAO_V1,
  interpretarTextoRelatorioInadimplenciaComposicao,
} from "@/lib/importacoes/inadimplencia/interpretar-relatorio-composicao";

const TEXTO_COLUNAS_FORA_DE_ORDEM = `
CONDOMÍNIO RESIDENCIAL TESTE
Inadimplência com composição (detalhado)
Valores atualizados até 04/12/26

12 - ANA SOUZA

Venc. Comp. Descrição Valor Multa Juros Total
05/11/26 11/2026 Cotas do Mês 100,00 2,00 1,00 103,00
Total 100,00 2,00 1,00 103,00
`;

const TEXTO_UNIDADE_BLOCO_APTO = `
W002C CONDOMÍNIO RESIDENCIAL FLORATTA (17)
Inadimplência com composição (detalhado)
Valores atualizados até 08/12/2026

002 01 - Luara de Oliveira Feitosa

 Venc. Comp. Cód. Descrição Valor Juros Multa Atualiz. Honor. Total
 10/11/26 11/2026 604156 Cotas do Mês 265,00 2,52 5,30 0,00 54,56 327,38
 Total 265,00 2,52 5,30 0,00 54,56 327,38
`;

const TEXTO_UNIDADE_NUMERO_ROTULO_TEXTO = `
W002C CONDOMINIO MORADAS DO PARQUE II (92)
Inadimplência com composição (detalhado)
Valores atualizados até 31/10/2026

0502 Central Park - Luis Carlos Suzart Silva

 Venc. Comp. Cód. Descrição Valor Juros Multa Atualiz. Honor. Total
 08/09/26 09/2026 582140 Cotas do Mês 990,00 17,49 19,80 0,00 205,46 1.232,75
 08/09/26 09/2026 582140 Taxa Extra 415,00 7,42 8,30 0,00 86,14 516,86
 Total 1.405,00 24,91 28,10 0,00 291,60 1.749,61
`;

test("composição lê unidade só numérica com responsável na linha seguinte", () => {
  const texto = `
CONDOMÍNIO TESTE
Valores atualizados até 01/12/2026

0803
Thelma Lopes da Silva

 Venc. Comp. Descrição Valor Juros Multa Atualiz. Honor. Total
 08/09/26 09/2026 Cotas do Mês 990,00 17,49 19,80 0,00 205,46 1.232,75
`;
  const relatorio = interpretarTextoRelatorioInadimplenciaComposicao(texto);
  assert.equal(relatorio.linhas.length, 1);
  assert.equal(relatorio.linhas[0]?.unidade, "0803");
  assert.equal(relatorio.linhas[0]?.responsavel, "Thelma Lopes da Silva");
});

test("composição lê unidade com rótulo textual (0502 Central Park - responsável)", () => {
  const relatorio = interpretarTextoRelatorioInadimplenciaComposicao(TEXTO_UNIDADE_NUMERO_ROTULO_TEXTO);
  assert.equal(relatorio.linhas.length, 2);
  assert.equal(relatorio.linhas[0]?.unidade, "0502");
  assert.equal(relatorio.linhas[0]?.responsavel, "Luis Carlos Suzart Silva");
  assert.equal(relatorio.linhas[0]?.categoria, "Cotas do Mês");
  assert.equal(relatorio.linhas[1]?.categoria, "Taxa Extra");
});

test("composição — Moradas: código na linha e lote + proprietário na seguinte sem traço", () => {
  const texto = `
W002C CONDOMINIO MORADAS DO PARQUE II (92)
Valores atualizados até 31/10/2026

0503
Hyde Park Cesar Reis Principe Costa

 Venc. Comp. Cód. Descrição Valor Juros Multa Atualiz. Honor. Total
 08/09/26 09/2026 582140 Cotas do Mês 990,00 17,49 19,80 0,00 205,46 1.232,75
 Total 990,00 17,49 19,80 0,00 205,46 1.232,75
`;
  const relatorio = interpretarTextoRelatorioInadimplenciaComposicao(texto);
  assert.equal(relatorio.linhas.length, 1);
  assert.equal(relatorio.linhas[0]?.unidade, "0503");
  assert.equal(relatorio.linhas[0]?.responsavel, "Cesar Reis Principe Costa");
});

test("composição lê unidade bloco + apartamento (002 01 - responsável)", () => {
  const relatorio = interpretarTextoRelatorioInadimplenciaComposicao(TEXTO_UNIDADE_BLOCO_APTO);
  assert.equal(relatorio.linhas.length, 1);
  assert.equal(relatorio.linhas[0]?.unidade, "002-01");
  assert.equal(relatorio.linhas[0]?.responsavel, "Luara de Oliveira Feitosa");
  assert.equal(relatorio.linhas[0]?.categoria, "Cotas do Mês");
  assert.equal(relatorio.linhas[0]?.identificadorExterno, "604156");
});

test("composição lê tabela sem coluna Comp. (Venc. + Cód. + Descrição)", () => {
  const texto = `
W002C Portal das Hortênsias (33)
Inadimplência com composição (detalhado)
Valores atualizados até 21/09/2022

118 - Jose Afonso Semolini
Venc. Cód. Descrição Valor Juros Multa Atualiz. Honor. Total
10/09/17 6880 Taxa Condominial 729,07 808,28 26,80 610,95 217,51 2.392,61
10/10/17 6881 Taxa Condominial 729,07 795,08 26,68 604,69 215,55 2.371,07
Total 1.458,14 1.603,36 53,48 1.215,64 433,06 4.763,68
`;
  const relatorio = interpretarTextoRelatorioInadimplenciaComposicao(texto);
  assert.equal(relatorio.linhas.length, 2);
  assert.equal(relatorio.linhas[0]?.unidade, "118");
  assert.equal(relatorio.linhas[0]?.referencia, "09/2017");
  assert.equal(relatorio.linhas[0]?.identificadorExterno, "6880");
});

test("composição lê cabeçalho de unidade com responsável PJ (LTDA no nome)", () => {
  const texto = `
W002C CENTER LAPA (37)
Inadimplência com composição (detalhado)
Valores atualizados até 09/08/2024; Unidade: CJTO 091

CJTO 091 - MOLNAR CONSTRUTORA E INCORPORADORA LTDA
Venc. Comp. Cód. Descrição Valor Juros Multa Atualiz. Total
01/03/15 03/2015 100768 Taxa de condominio 595,60 1.138,17 19,89 398,90 2.152,56
01/01/16 01/2016 100769 Taxa de condominio 634,78 1.005,76 19,56 343,05 2.003,15
Total 1.230,38 2.143,93 39,45 741,95 4.155,71
`;
  const relatorio = interpretarTextoRelatorioInadimplenciaComposicao(texto);
  assert.equal(relatorio.linhas.length, 2);
  assert.equal(relatorio.linhas[0]?.unidade, "CJTO-091");
  assert.match(relatorio.linhas[0]?.responsavel ?? "", /MOLNAR/i);
  assert.equal(relatorio.linhas[0]?.identificadorExterno, "100768");
});

test("composição lê unidade bloco-apto com hífen (001-05 - responsável)", () => {
  const texto = `
W002C CONDOMÍNIO TESTE
Valores atualizados até 04/12/2026

001-05 - JOSE DA SILVA

 Venc. Comp. Descrição Valor Juros Multa Total
 05/11/26 11/2026 Cotas do Mês 100,00 1,00 2,00 103,00
 Total 100,00 1,00 2,00 103,00
`;
  const relatorio = interpretarTextoRelatorioInadimplenciaComposicao(texto);
  assert.equal(relatorio.linhas.length, 1);
  assert.equal(relatorio.linhas[0]?.unidade, "001-05");
  assert.equal(relatorio.linhas[0]?.responsavel, "JOSE DA SILVA");
});

test("composição lê responsável na linha seguinte quando o PDF quebra após o hífen", () => {
  const texto = `
W002C CONDOMÍNIO TESTE
Valores atualizados até 04/12/2026

001 05 -
JOSE DA SILVA

 Venc. Comp. Descrição Valor Juros Multa Total
 05/11/26 11/2026 Cotas do Mês 100,00 1,00 2,00 103,00
`;
  const relatorio = interpretarTextoRelatorioInadimplenciaComposicao(texto);
  assert.equal(relatorio.linhas.length, 1);
  assert.equal(relatorio.linhas[0]?.unidade, "001-05");
  assert.equal(relatorio.linhas[0]?.responsavel, "JOSE DA SILVA");
});

test("composição aceita cabeçalho reordenado, ano com dois dígitos e unidade numérica", () => {
  const relatorio = interpretarTextoRelatorioInadimplenciaComposicao(TEXTO_COLUNAS_FORA_DE_ORDEM);
  assert.equal(relatorio.formato, FORMATO_IMPORTACAO_RELATORIO_INADIMPLENCIA_COMPOSICAO_V1);
  assert.equal(relatorio.condominioNome, "CONDOMÍNIO RESIDENCIAL TESTE");
  assert.equal(relatorio.dataBase, "2026-12-04");
  assert.equal(relatorio.linhas.length, 1);
  assert.equal(relatorio.linhas[0]?.identificadorExterno, undefined);
  assert.equal(relatorio.matriz[0]?.includes("Identificador externo"), false);
  assert.equal(relatorio.linhas[0]?.unidade, "12");
  assert.equal(relatorio.linhas[0]?.responsavel, "ANA SOUZA");
  assert.equal(relatorio.linhas[0]?.vencimento, "05/11/2026");
  assert.equal(relatorio.linhas[0]?.referencia, "11/2026");
  assert.equal(relatorio.linhas[0]?.valorOriginal, "100.00");
  assert.equal(relatorio.linhas[0]?.multa, "2.00");
  assert.equal(relatorio.linhas[0]?.juros, "1.00");
  assert.equal(relatorio.linhas[0]?.total, "103.00");
  assert.equal(relatorio.inconsistencias.some((item) => item.codigo === "financeira.subtotal_unidade_divergente"), false);
});

test("PDF Alameda das Flores (Superlógica) extrai unidades, honorários e subtotais", async () => {
  const arquivo = path.join(process.cwd(), "src/test/fixtures/relatorio-inadimplencia-alameda-das-flores.pdf");
  const relatorio = await interpretarPdfInadimplencia(readFileSync(arquivo));
  assert.ok(relatorio);
  assert.equal(relatorio.formato, FORMATO_IMPORTACAO_RELATORIO_INADIMPLENCIA_COMPOSICAO_V1);
  assert.equal(relatorio.condominioNome, "ALAMEDA DAS FLORES");
  assert.equal(relatorio.dataBase, "2026-12-04");
  assert.equal(relatorio.paginas, 8);
  assert.equal(relatorio.linhas.length, 283);
  assert.equal(relatorio.subtotaisUnidade.length, 28);
  assert.equal(new Set(relatorio.linhas.map((linha) => linha.unidade)).size, 28);
  const primeira = relatorio.linhas[0];
  assert.equal(primeira?.unidade, "001");
  assert.equal(primeira?.responsavel, "MARIENE GUIMARAES RIOS COSTA");
  assert.equal(primeira?.categoria, "Multas Infrações");
  assert.equal(primeira?.referencia, "09/2026");
  assert.equal(primeira?.vencimento, "22/10/2026");
  assert.equal(primeira?.valorOriginal, "420.00");
  assert.equal(primeira?.juros, "6.02");
  assert.equal(primeira?.multa, "8.40");
  assert.equal(primeira?.correcao, "0.00");
  assert.equal((primeira as { honorarios?: string } | undefined)?.honorarios, "86.88");
  assert.equal(primeira?.total, "521.30");
  assert.equal(
    relatorio.linhas.filter((linha) => linha.categoria === "Aluguel do Espaço para Eventos").length,
    2,
  );
  assert.equal(relatorio.matriz[0]?.includes("Honorários"), true);
  assert.equal(relatorio.matriz.length, 284);
  const divergencias = relatorio.inconsistencias.filter((item) => item.codigo === "financeira.subtotal_unidade_divergente");
  assert.deepEqual(divergencias, []);
  assert.equal(relatorio.inconsistencias.some((item) => item.codigo === "estrutural.condominio_ausente"), false);
  assert.equal(relatorio.inconsistencias.some((item) => item.codigo === "estrutural.data_base_ausente"), false);
});

test("PDF Gestão Condominial continua sendo lido depois do leitor de composição", async () => {
  const arquivo = path.join(process.cwd(), "src/test/fixtures/relatorio-inadimplencia-residencial-do-mar.pdf");
  const relatorio = await interpretarPdfInadimplencia(readFileSync(arquivo));
  assert.ok(relatorio);
  assert.equal(relatorio.formato, FORMATO_IMPORTACAO_RELATORIO_INADIMPLENCIA_GESTAO_V1);
  assert.equal(relatorio.condominioNome, "Residencial do Mar");
  assert.ok(relatorio.linhas.length > 100);
});

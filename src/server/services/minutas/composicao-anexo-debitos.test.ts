import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Cadastros, Debito, PropostaNegociacao } from "@/data/catalogo";
import {
  COLUNAS_ANEXO_COMPOSICAO_DEBITOS,
  montarAnexoComposicaoDebitos,
} from "@/lib/minutas/composicao-anexo-debitos";

function debitoBase(partial: Partial<Debito> & Pick<Debito, "id">): Debito {
  return {
    id: partial.id,
    condominioId: partial.condominioId ?? 1,
    unidadeId: partial.unidadeId ?? 1,
    referencia: partial.referencia ?? "06/2026",
    descricao: partial.descricao ?? "Cotas do Mês",
    dataVencimento: partial.dataVencimento ?? "2026-06-10",
    valor: partial.valor ?? "310.00",
    valorOriginal: partial.valorOriginal ?? "310.00",
    multa: partial.multa ?? "6.20",
    juros: partial.juros ?? "14.89",
    correcao: partial.correcao ?? "0.00",
    valorAtualizado: partial.valorAtualizado ?? "397.31",
    status: partial.status ?? "Aberto",
    dataPagamento: partial.dataPagamento ?? "",
    valorPago: partial.valorPago ?? "",
    origem: partial.origem ?? "import",
    identificadorExterno: partial.identificadorExterno ?? "448011",
    atualizadoEm: partial.atualizadoEm ?? "2026-01-01T00:00:00",
    fonteValores: partial.fonteValores ?? "origem",
    situacaoInadimplencia: partial.situacaoInadimplencia ?? "Ativa",
    usuarioPrescricaoId: partial.usuarioPrescricaoId ?? null,
    prescritoEm: partial.prescritoEm ?? "",
    justificativaPrescricao: partial.justificativaPrescricao ?? "",
    situacaoOperacional: partial.situacaoOperacional ?? "Em aberto",
    situacaoOperacionalAlteradaEm: partial.situacaoOperacionalAlteradaEm ?? "",
    usuarioSituacaoOperacionalId: partial.usuarioSituacaoOperacionalId ?? null,
  };
}

describe("montarAnexoComposicaoDebitos", () => {
  test("espelha colunas do relatório com composição", () => {
    assert.equal(COLUNAS_ANEXO_COMPOSICAO_DEBITOS.length, 10);
    assert.deepEqual(COLUNAS_ANEXO_COMPOSICAO_DEBITOS, [
      "Venc.",
      "Comp.",
      "Cód.",
      "Descrição",
      "Valor",
      "Juros",
      "Multa",
      "Atualiz.",
      "Honor.",
      "Total",
    ]);
  });

  test("ordena por vencimento e formata como no PDF da administradora", () => {
    const cadastros = {
      debitos: [
        debitoBase({
          id: 2,
          dataVencimento: "2026-07-10",
          referencia: "07/2026",
          descricao: "Água",
          valorAtualizado: "63.11",
          valor: "49.40",
          valorOriginal: "49.40",
        }),
        debitoBase({ id: 1 }),
      ],
    } as Cadastros;
    const proposta = { debitoIds: [1, 2] } as PropostaNegociacao;

    const anexo = montarAnexoComposicaoDebitos(proposta, cadastros, "132 - Fulano");

    assert.equal(anexo.tituloUnidade, "132 - Fulano");
    assert.equal(anexo.linhas.length, 2);
    assert.equal(anexo.linhas[0]?.venc, "10/06/26");
    assert.equal(anexo.linhas[0]?.comp, "06/2026");
    assert.equal(anexo.linhas[0]?.cod, "448011");
    assert.equal(anexo.linhas[0]?.descricao, "Cotas do Mês");
    assert.equal(anexo.linhas[0]?.valor, "310,00");
    assert.equal(anexo.linhas[0]?.honor, "66,22");
    assert.equal(anexo.linhas[0]?.total, "397,31");
    assert.doesNotMatch(anexo.linhas[0]?.valor ?? "", /R\$/u);
    assert.equal(anexo.totais.total, "460,42");
  });
});
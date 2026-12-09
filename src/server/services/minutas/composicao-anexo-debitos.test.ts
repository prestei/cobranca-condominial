import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Cadastros, Debito, PropostaNegociacao } from "@/data/catalogo";
import { montarAnexoComposicaoDebitos } from "@/lib/minutas/composicao-anexo-debitos";

function debitoBase(partial: Partial<Debito> & Pick<Debito, "id">): Debito {
  return {
    id: partial.id,
    condominioId: partial.condominioId ?? 1,
    unidadeId: partial.unidadeId ?? 1,
    referencia: partial.referencia ?? "06/2026",
    descricao: partial.descricao ?? "Cotas do Mês",
    dataVencimento: partial.dataVencimento ?? "2026-06-10",
    valor: partial.valor ?? "215.62",
    valorOriginal: partial.valorOriginal ?? "215.62",
    multa: partial.multa ?? "4.31",
    juros: partial.juros ?? "1.00",
    correcao: partial.correcao ?? "0.00",
    valorAtualizado: partial.valorAtualizado ?? "220.93",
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
  test("ordena por vencimento e preenche colunas", () => {
    const cadastros = {
      debitos: [
        debitoBase({
          id: 2,
          dataVencimento: "2026-07-10",
          referencia: "07/2026",
          identificadorExterno: "454167",
        }),
        debitoBase({ id: 1 }),
      ],
    } as Cadastros;
    const proposta = { debitoIds: [1, 2] } as PropostaNegociacao;

    const anexo = montarAnexoComposicaoDebitos(proposta, cadastros, "132 - Fulano");

    assert.equal(anexo.tituloUnidade, "132 - Fulano");
    assert.equal(anexo.linhas.length, 2);
    assert.equal(anexo.linhas[0]?.vencimento, "10/06/26");
    assert.equal(anexo.linhas[0]?.competencia, "06/2026");
    assert.notEqual(anexo.totais.total, "0,00");
  });
});
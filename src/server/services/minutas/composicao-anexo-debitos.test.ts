import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { type Cadastros, type Debito, type PropostaNegociacao } from "@/data/catalogo";
import {
  COLUNAS_ANEXO_COMPOSICAO_DEBITOS,
  montarAnexoComposicaoDebitos,
  resolverDebitoIdsVinculadosProposta,
} from "@/lib/minutas/composicao-anexo-debitos";

function debitoBase(partial: Partial<Debito> & Pick<Debito, "id">): Debito {
  return {
    id: partial.id,
    condominioId: partial.condominioId ?? 1,
    unidadeId: partial.unidadeId ?? 1,
    referencia: partial.referencia ?? "07/2025",
    descricao: partial.descricao ?? "Cotas do Mês",
    dataVencimento: partial.dataVencimento ?? "2025-07-08",
    valor: partial.valor ?? "265.00",
    valorOriginal: partial.valorOriginal ?? "265.00",
    multa: partial.multa ?? "5.48",
    juros: partial.juros ?? "46.44",
    correcao: partial.correcao ?? "8.86",
    honorarios: partial.honorarios ?? "0.00",
    valorAtualizado: partial.valorAtualizado ?? "1500.00",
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
  test("espelha colunas do relatório de composição da unidade", () => {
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

  test("monta linhas sem R$ e com vencimento curto", () => {
    const primeiro = debitoBase({ id: 1 });
    const cadastros = {
      debitos: [
        debitoBase({
          id: 2,
          dataVencimento: "2026-11-09",
          referencia: "11/2026",
          valorAtualizado: "327.38",
          juros: "2.52",
          multa: "5.30",
          correcao: "0.00",
        }),
        primeiro,
      ],
    } as Cadastros;
    const proposta = { unidadeId: 1, debitoIds: [1, 2] } as PropostaNegociacao;

    const anexo = montarAnexoComposicaoDebitos(proposta, cadastros, "132 - Fulano");

    assert.equal(anexo.tituloUnidade, "132 - Fulano");
    assert.equal(anexo.linhas.length, 2);
    assert.equal(anexo.linhas[0]?.descricao, "Cotas do Mês");
    assert.equal(anexo.linhas[0]?.comp, "07/2025");
    assert.equal(anexo.linhas[0]?.vencimento, "08/07/25");
    assert.equal(anexo.linhas[0]?.cod, "448011");
    assert.equal(anexo.linhas[0]?.valor, "265,00");
    assert.equal(anexo.linhas[0]?.juros, "46,44");
    assert.equal(anexo.linhas[0]?.multa, "5,48");
    assert.equal(anexo.linhas[0]?.atualiz, "8,86");
    assert.equal(anexo.linhas[0]?.honor, "0,00");
    assert.equal(anexo.linhas[0]?.total, "325,78");
    assert.doesNotMatch(anexo.linhas[0]?.valor ?? "", /R\$/u);
    assert.equal(anexo.linhas[1]?.comp, "11/2026");
    assert.equal(anexo.linhas[1]?.vencimento, "09/11/26");
    assert.equal(anexo.totais.total, "598,60");
  });

  test("resolve ids do JSON antes da tabela de vínculo", () => {
    assert.deepEqual(resolverDebitoIdsVinculadosProposta({ debitoIds: [3, 1] }, [9, 2]), [3, 1]);
    assert.deepEqual(resolverDebitoIdsVinculadosProposta({ debitoIds: [] }, [9, 2]), [9, 2]);
  });

  test("com ids efetivos, não inclui outros débitos em aberto da unidade", () => {
    const anexo = montarAnexoComposicaoDebitos(
      { unidadeId: 1, debitoIds: [] } as PropostaNegociacao,
      {
        debitos: [
          debitoBase({ id: 1 }),
          debitoBase({
            id: 2,
            dataVencimento: "2026-11-09",
            referencia: "11/2026",
            valorOriginal: "100.00",
            juros: "0.00",
            multa: "0.00",
            correcao: "0.00",
            honorarios: "0.00",
          }),
        ],
      } as Cadastros,
      "Unidade",
      undefined,
      [1],
    );
    assert.equal(anexo.linhas.length, 1);
    assert.equal(anexo.totais.total, "325,78");
  });

  test("usa só os débitos selecionados na proposta", () => {
    const anexo = montarAnexoComposicaoDebitos(
      { unidadeId: 1, debitoIds: [1] } as PropostaNegociacao,
      {
        debitos: [
          debitoBase({ id: 1 }),
          debitoBase({
            id: 2,
            dataVencimento: "2026-11-09",
            referencia: "11/2026",
            valorOriginal: "100.00",
            juros: "0.00",
            multa: "0.00",
            correcao: "0.00",
            honorarios: "0.00",
          }),
        ],
      } as Cadastros,
      "Unidade",
    );
    assert.equal(anexo.linhas.length, 1);
    assert.equal(anexo.linhas[0]?.comp, "07/2025");
    assert.equal(anexo.totais.total, "325,78");
  });

  test("inclui débito selecionado mesmo em negociação", () => {
    const anexo = montarAnexoComposicaoDebitos(
      { unidadeId: 1, debitoIds: [9] } as PropostaNegociacao,
      {
        debitos: [debitoBase({ id: 9, situacaoOperacional: "Em negociação" })],
      } as Cadastros,
      "Unidade",
    );
    assert.equal(anexo.linhas.length, 1);
  });

  test("sem seleção, usa débitos em aberto da unidade e ignora quitado", () => {
    const anexo = montarAnexoComposicaoDebitos(
      { unidadeId: 1, debitoIds: [] } as unknown as PropostaNegociacao,
      {
        debitos: [
          debitoBase({ id: 9, situacaoOperacional: "Quitado", status: "Pago" }),
          debitoBase({ id: 1 }),
        ],
      } as Cadastros,
      "Unidade",
    );
    assert.equal(anexo.linhas.length, 1);
    assert.equal(anexo.linhas[0]?.comp, "07/2025");
  });
});
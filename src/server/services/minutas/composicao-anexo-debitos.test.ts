import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { formatarMoeda, type Cadastros, type Debito, type PropostaNegociacao } from "@/data/catalogo";
import { diasAtrasoDebito } from "@/lib/debitos/recorte-listagem-operacional";
import {
  COLUNAS_ANEXO_COMPOSICAO_DEBITOS,
  montarAnexoComposicaoDebitos,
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
  test("espelha colunas do relatório de inadimplência", () => {
    assert.equal(COLUNAS_ANEXO_COMPOSICAO_DEBITOS.length, 9);
    assert.deepEqual(COLUNAS_ANEXO_COMPOSICAO_DEBITOS, [
      "Lançamento",
      "Mês ref.",
      "Venc.",
      "Valor",
      "Juros",
      "Multa",
      "Correção",
      "Proc. / rec.",
      "Dias",
    ]);
  });

  test("monta as linhas da unidade com moeda, vencimento completo e dias", () => {
    const dataBase = "2026-12-09";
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
    const proposta = { unidadeId: 1, debitoIds: [1] } as PropostaNegociacao;

    const anexo = montarAnexoComposicaoDebitos(proposta, cadastros, "132 - Fulano", dataBase);

    assert.equal(anexo.tituloUnidade, "132 - Fulano");
    assert.equal(anexo.linhas.length, 2);
    assert.equal(anexo.linhas[0]?.lancamento, "Cotas do Mês");
    assert.equal(anexo.linhas[0]?.mesRef, "07/2025");
    assert.equal(anexo.linhas[0]?.vencimento, "08/07/2025");
    assert.equal(anexo.linhas[0]?.valor, formatarMoeda("265.00"));
    assert.equal(anexo.linhas[0]?.juros, formatarMoeda("46.44"));
    assert.equal(anexo.linhas[0]?.multa, formatarMoeda("5.48"));
    assert.equal(anexo.linhas[0]?.correcao, formatarMoeda("8.86"));
    assert.equal(anexo.linhas[0]?.procRec, formatarMoeda("1500.00"));
    assert.equal(anexo.linhas[0]?.dias, String(diasAtrasoDebito(primeiro, dataBase)));
    assert.match(anexo.linhas[0]?.valor ?? "", /R\$/u);
    assert.equal(anexo.linhas[1]?.mesRef, "11/2026");
    assert.equal(anexo.linhas[1]?.vencimento, "09/11/2026");
    assert.equal(anexo.totais.procRec, formatarMoeda("1827.38"));
    assert.equal(anexo.totais.dias, "—");
  });

  test("ignora débito quitado da unidade", () => {
    const anexo = montarAnexoComposicaoDebitos(
      { unidadeId: 1, debitoIds: [] } as unknown as PropostaNegociacao,
      {
        debitos: [
          debitoBase({ id: 9, situacaoOperacional: "Quitado", status: "Pago" }),
          debitoBase({ id: 1 }),
        ],
      } as Cadastros,
      "Unidade",
      "2026-12-09",
    );
    assert.equal(anexo.linhas.length, 1);
    assert.equal(anexo.linhas[0]?.mesRef, "07/2025");
  });
});

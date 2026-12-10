import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { AgreementMinutaTemplate } from "@prisma/client";
import {
  removerCondominiosDeOutrasMinutas,
  selecionarMinutaParaCondominio,
} from "@/lib/minutas/resolver";
import {
  montarMapaVariaveisMinuta,
  substituirMarcadoresMinuta,
} from "@/lib/minutas/preencher-variaveis";
import type { Cadastros, Debito, PropostaNegociacao } from "@/data/catalogo";

function template(parcial: Partial<AgreementMinutaTemplate> & Pick<AgreementMinutaTemplate, "id">): AgreementMinutaTemplate {
  return {
    id: parcial.id,
    title: parcial.title ?? "T",
    type: parcial.type ?? "termo_acordo_extrajudicial",
    googleDocumentId: parcial.googleDocumentId ?? null,
    isDefault: parcial.isDefault ?? false,
    condominiumsJson: parcial.condominiumsJson ?? null,
    createdAt: parcial.createdAt ?? new Date(),
    updatedAt: parcial.updatedAt ?? new Date(),
    createdById: parcial.createdById ?? null,
  };
}

describe("seleção de minuta por condomínio", () => {
  test("minuta específica vence a padrão", () => {
    const lista = [
      template({ id: "pad", isDefault: true }),
      template({ id: "esp", condominiumsJson: JSON.stringify([10, 20]) }),
    ];
    assert.equal(selecionarMinutaParaCondominio(lista, 10)?.id, "esp");
    assert.equal(selecionarMinutaParaCondominio(lista, 99)?.id, "pad");
  });
});

describe("exclusividade de condomínios", () => {
  test("remove vínculos antigos ao associar a outra minuta", () => {
    const lista = [
      template({ id: "a", condominiumsJson: JSON.stringify([1, 2]) }),
      template({ id: "b", condominiumsJson: JSON.stringify([3]) }),
    ];
    const patches = removerCondominiosDeOutrasMinutas(lista, "b", [2, 3]);
    const patchA = patches.find((item) => item.id === "a");
    assert.ok(patchA);
    assert.equal(patchA.condominiumsJson, JSON.stringify([1]));
  });
});

describe("marcadores", () => {
  test("substitui tokens conhecidos", () => {
    const html = substituirMarcadoresMinuta("<p>[CREDOR_NOME] – [UNIDADE]</p>", {
      CREDOR_NOME: "Condomínio Teste",
      UNIDADE: "101",
    });
    assert.match(html, /Condomínio Teste/);
    assert.match(html, /101/);
  });

  test("PERIODO_DEBITOS usa mês por extenso e barra no ano", () => {
    const debitos: Debito[] = [
      {
        id: 1,
        unidadeId: 1,
        condominioId: 1,
        referencia: "06/2026",
        descricao: "Cota",
        dataVencimento: "2026-06-10",
        valor: "100.00",
        valorOriginal: "100.00",
        valorAtualizado: "100.00",
        situacao: "Em aberto",
        situacaoOperacional: "Em aberto",
      },
      {
        id: 2,
        unidadeId: 1,
        condominioId: 1,
        referencia: "09/2026",
        descricao: "Cota",
        dataVencimento: "2026-09-10",
        valor: "100.00",
        valorOriginal: "100.00",
        valorAtualizado: "100.00",
        situacao: "Em aberto",
        situacaoOperacional: "Em aberto",
      },
    ];
    const proposta = {
      id: "p1",
      condominioId: 1,
      unidadeId: 1,
      usuarioId: 1,
      criadoEm: "2026-01-01",
      status: "Aceita",
      valorProposto: "200.00",
      valorEntrada: "0.00",
      observacoes: "",
      debitoIds: [1, 2],
      acordoConfirmadoEm: "",
      acordoConfirmadoPorId: null,
      termosAprovados: "",
      advogadoResponsavelId: null,
      valorDividaOriginal: "200.00",
      valorDividaAtualizada: "200.00",
      quantidadeParcelas: null,
      valoresDefinidosPorId: null,
      valoresAprovadosPorId: null,
    } satisfies PropostaNegociacao;
    const cadastros = {
      debitos,
      condominios: [],
      unidades: [],
      responsaveis: [],
      vinculos: [],
    } as unknown as Cadastros;
    const vars = montarMapaVariaveisMinuta({ proposta, cadastros });
    assert.equal(vars.PERIODO_DEBITOS, "junho/2026 a setembro/2026");
  });

  test("parcelas, honorários e CPF do advogado", () => {
    const proposta = {
      id: "p2",
      condominioId: 1,
      unidadeId: 1,
      usuarioId: 1,
      criadoEm: "2026-01-01",
      status: "Aceita",
      valorProposto: "2719.69",
      valorEntrada: "453.29",
      observacoes: "",
      debitoIds: [],
      acordoConfirmadoEm: "",
      acordoConfirmadoPorId: null,
      termosAprovados: "",
      advogadoResponsavelId: 7,
      valorDividaOriginal: "2719.69",
      valorDividaAtualizada: "2719.69",
      quantidadeParcelas: 16,
      valoresDefinidosPorId: null,
      valoresAprovadosPorId: null,
    } satisfies PropostaNegociacao;
    const cadastros = {
      debitos: [],
      condominios: [],
      unidades: [],
      responsaveis: [],
      vinculos: [],
      usuarios: [],
    } as unknown as Cadastros;
    const vars = montarMapaVariaveisMinuta({
      proposta,
      cadastros,
      vencimentoBoletoHonorarios: "2026-12-07",
      advogadoCpf: "005.625.515-22",
    });
    assert.equal(vars.QTD_PARCELAS, "16");
    assert.equal(vars.QTD_PARCELAS_EXTENSO, "dezesseis");
    assert.equal(vars.VALOR_PARCELA, "R$\u00a0141,65");
    assert.equal(vars.VALOR_PARCELA_EXTENSO, "cento e quarenta e um reais e sessenta e cinco centavos");
    assert.equal(vars.ADVOGADO_CPF, "005.625.515-22");
    assert.equal(vars.VENCIMENTO_BOLETO_HONORARIOS, "07/12/2026");
  });

  test("dia do mês das parcelas a partir do primeiro vencimento", () => {
    const proposta = {
      id: "p3",
      condominioId: 1,
      unidadeId: 1,
      usuarioId: 1,
      criadoEm: "2026-01-01",
      status: "Aceita",
      valorProposto: "100.00",
      valorEntrada: "0.00",
      observacoes: "",
      debitoIds: [],
      acordoConfirmadoEm: "",
      acordoConfirmadoPorId: null,
      termosAprovados: "",
      advogadoResponsavelId: null,
      valorDividaOriginal: "100.00",
      valorDividaAtualizada: "100.00",
      quantidadeParcelas: 3,
      valoresDefinidosPorId: null,
      valoresAprovadosPorId: null,
    } satisfies PropostaNegociacao;
    const cadastros = {
      debitos: [],
      condominios: [],
      unidades: [],
      responsaveis: [],
      vinculos: [],
      usuarios: [],
    } as unknown as Cadastros;
    const vars = montarMapaVariaveisMinuta({
      proposta,
      cadastros,
      primeiroVencimento: "2026-02-20",
    });
    assert.equal(vars.PRIMEIRO_VENCIMENTO, "20/02/2026");
    assert.equal(vars.DIA_VENCIMENTO_PARCELAS, "20");
  });
});
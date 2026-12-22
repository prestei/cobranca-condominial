import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Cadastros, PropostaNegociacao } from "@/data/catalogo";
import {
  montarLinhaLancamentosMensais,
  PERCENTUAL_HONORARIO_PLANILHA,
} from "@/lib/relatorios/lancamentos-mensais/montar-linhas";

function propostaBase(partial: Partial<PropostaNegociacao>): PropostaNegociacao {
  return {
    id: 1,
    condominioId: 10,
    unidadeId: 20,
    usuarioId: 2,
    criadoEm: "2026-12-01T10:00:00",
    status: "Aceita",
    valorProposto: "390.46",
    valorEntrada: "65.08",
    observacoes: "Entrada de R$65,08 (HON) e o restante em duas parcelas de R$162,69",
    debitoIds: [100],
    acordoConfirmadoEm: "2026-12-02T10:00:00",
    acordoConfirmadoPorId: 2,
    termosAprovados: "",
    advogadoResponsavelId: 3,
    valorDividaOriginal: "325.38",
    valorDividaAtualizada: "325.38",
    quantidadeParcelas: 2,
    valoresDefinidosPorId: null,
    valoresAprovadosPorId: null,
    filaNegociacaoEm: "2026-12-01T10:00:00",
    filaNegociacaoPorId: 2,
    assuncaoJuridicaEm: "",
    assuncaoJuridicaPorId: null,
    encaminhamentoJuridicoAssuncaoId: "",
    documentsSentAt: "",
    documentsSentById: null,
    confirmationAt: "",
    confirmationById: null,
    condoBoletosSentAt: "",
    condoBoletosSentById: null,
    forwardedAt: "",
    forwardedById: null,
    homologatedAt: "",
    homologatedById: null,
    minutaGoogleDocumentId: "",
    minutaGoogleDocumentEm: "",
    minutaClicksignEnvelopeId: "",
    minutaClicksignDocumentoId: "",
    minutaClicksignSignerDevedorId: "",
    minutaClicksignSignerEscritorioId: "",
    minutaClicksignLinkDevedor: "",
    minutaClicksignLinkEscritorio: "",
    minutaClicksignEnviadoEm: "",
    ...partial,
  };
}

function cadastrosMinimos(): Cadastros {
  return {
    condominios: [
      {
        id: 10,
        nome: "Salvador life III",
        identificadorExterno: "SL3",
        status: "Ativo",
        advogados: [],
        administradora: "",
        observacao: "",
        cidade: "",
        estado: "",
      },
    ],
    unidades: [
      {
        id: 20,
        condominioId: 10,
        identificacao: "002 - P",
        bloco: "",
        tipo: "Apartamento",
        status: "Ativo",
        situacao: "Em cobrança",
      },
    ],
    responsaveis: [
      {
        id: 50,
        nome: "NILVANIA SILVA DE JESUS",
        cpfCnpj: "",
        tipoPessoa: "Física",
        email: "",
        telefone: "",
        whatsapp: "",
        endereco: "",
        observacoes: "",
      },
    ],
    vinculos: [
      { id: 1, unidadeId: 20, responsavelId: 50, tipoVinculo: "Proprietário", principal: true, observacoes: "" },
    ],
    debitos: [
      {
        id: 100,
        unidadeId: 20,
        condominioId: 10,
        referencia: "2025-12",
        descricao: "Taxa",
        dataVencimento: "2026-01-01",
        valor: "325.38",
        valorOriginal: "325.38",
        valorAtualizado: "325.38",
        honorarios: "65.08",
        status: "Pendente",
        dataPagamento: "",
        valorPago: "",
        origem: "importação",
        identificadorExterno: "",
        atualizadoEm: "",
        fonteValores: "origem",
        situacaoInadimplencia: "Ativa",
        usuarioPrescricaoId: null,
        prescritoEm: "",
        justificativaPrescricao: "",
        situacaoOperacional: "Em negociação",
        situacaoOperacionalAlteradaEm: "",
        usuarioSituacaoOperacionalId: null,
        multa: "",
        juros: "",
        correcao: "",
      },
    ],
    usuarios: [],
    cargos: [],
    atendimentos: [],
    propostasNegociacao: [],
    parcelasAcordo: [],
    pagamentosAcordo: [],
    encaminhamentosJuridicos: [],
    importacoes: [],
    auditoria: [],
    atribuicoesCobranca: [],
    retornosAgenda: [],
    notificacoesInternas: [],
    falhasNotificacao: [],
    decisoesProximoPasso: [],
    documentosJuridicos: [],
    modelosMinuta: [],
  };
}

describe("montarLinhaLancamentosMensais", () => {
  it("mapeia colunas principais da planilha de referência", () => {
    const cadastros = cadastrosMinimos();
    const linha = montarLinhaLancamentosMensais(propostaBase({}), cadastros);
    assert.ok(linha);
    assert.equal(linha[0], "Salvador life III");
    assert.equal(linha[1], "NILVANIA SILVA DE JESUS");
    assert.equal(linha[2], "002 - P");
    assert.equal(linha[3], 325.38);
    assert.equal(linha[4], PERCENTUAL_HONORARIO_PLANILHA);
    assert.equal(linha[5], 65.08);
    assert.equal(linha[6], 390.46);
    assert.equal(linha[7], "Aguardando");
    assert.match(String(linha[8]), /Entrada de R\$65,08/);
    assert.equal(linha[9], "");
  });

  it("marca PAGO e LANÇADO quando acordo quitado e homologado", () => {
    const cadastros = cadastrosMinimos();
    cadastros.parcelasAcordo = [
      {
        id: "p1",
        propostaId: 1,
        numero: 1,
        valorPrevisto: "325.38",
        vencimentoEm: "2026-01-20",
        canceladoEm: "",
        criadoEm: "",
        criadoPorId: 2,
      },
    ];
    cadastros.pagamentosAcordo = [
      {
        id: "pay1",
        propostaId: 1,
        parcelaId: "p1",
        valor: "390.46",
        dataPagamento: "2026-01-15",
        confirmacao: "Confirmado",
        registradoEm: "",
        registradoPorId: 2,
        observacoes: "",
      },
    ];
    const linha = montarLinhaLancamentosMensais(
      propostaBase({
        valorProposto: "390.46",
        valorEntrada: "65.08",
        homologatedAt: "2026-02-01T10:00:00",
      }),
      cadastros,
    );
    assert.equal(linha?.[7], "PAGO ");
    assert.equal(linha?.[9], "OK");
  });
});
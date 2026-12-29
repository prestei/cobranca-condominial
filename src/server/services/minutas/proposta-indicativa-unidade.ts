import {
  debitoEmAbertoOperacional,
  persistedDebtBalanceAmount,
  type Debito,
  type PropostaNegociacao,
  type Unidade,
} from "@/data/catalogo";
import { hojeIsoOperacional } from "@/lib/datetime/fuso-operacional";

function valorDecimalDeCentavos(centavos: number): string {
  return (centavos / 100).toFixed(2);
}

function propostaMinutaCamposVazios(): Pick<
  PropostaNegociacao,
  | "acordoConfirmadoEm"
  | "acordoConfirmadoPorId"
  | "termosAprovados"
  | "advogadoResponsavelId"
  | "valoresDefinidosPorId"
  | "valoresAprovadosPorId"
  | "filaNegociacaoEm"
  | "filaNegociacaoPorId"
  | "assuncaoJuridicaEm"
  | "assuncaoJuridicaPorId"
  | "encaminhamentoJuridicoAssuncaoId"
  | "documentsSentAt"
  | "documentsSentById"
  | "confirmationAt"
  | "confirmationById"
  | "condoBoletosSentAt"
  | "condoBoletosSentById"
  | "forwardedAt"
  | "forwardedById"
  | "homologatedAt"
  | "homologatedById"
  | "minutaGoogleDocumentId"
  | "minutaGoogleDocumentEm"
  | "minutaClicksignEnvelopeId"
  | "minutaClicksignDocumentoId"
  | "minutaClicksignSignerDevedorId"
  | "minutaClicksignSignerEscritorioId"
  | "minutaClicksignLinkDevedor"
  | "minutaClicksignLinkEscritorio"
  | "minutaClicksignEnviadoEm"
> {
  return {
    acordoConfirmadoEm: "",
    acordoConfirmadoPorId: null,
    termosAprovados: "",
    advogadoResponsavelId: null,
    valoresDefinidosPorId: null,
    valoresAprovadosPorId: null,
    filaNegociacaoEm: "",
    filaNegociacaoPorId: null,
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
  };
}

/** Proposta sintética para preencher o termo só com cadastro e débitos em aberto da unidade. */
export function montarPropostaIndicativaParaMinutaUnidade(
  unidade: Unidade,
  debitos: Debito[],
  userId: number,
): PropostaNegociacao {
  const abertos = debitos
    .filter((item) => item.unidadeId === unidade.id && debitoEmAbertoOperacional(item))
    .sort((a, b) => a.id - b.id);
  const debitoIds = abertos.map((item) => item.id);

  let originalCentavos = 0;
  let atualizadoCentavos = 0;
  for (const debito of abertos) {
    const original = Number(debito.valorOriginal || debito.valor || 0);
    if (Number.isFinite(original)) {
      originalCentavos += Math.round(original * 100);
    }
    atualizadoCentavos += Math.round(persistedDebtBalanceAmount(debito) * 100);
  }
  if (atualizadoCentavos <= 0 && originalCentavos > 0) {
    atualizadoCentavos = originalCentavos;
  }

  return {
    id: 0,
    condominioId: unidade.condominioId,
    unidadeId: unidade.id,
    usuarioId: userId,
    criadoEm: hojeIsoOperacional(),
    status: "Em análise",
    valorProposto: valorDecimalDeCentavos(atualizadoCentavos),
    valorEntrada: "0.00",
    observacoes: "",
    debitoIds,
    valorDividaOriginal: valorDecimalDeCentavos(originalCentavos),
    valorDividaAtualizada: valorDecimalDeCentavos(atualizadoCentavos),
    quantidadeParcelas: null,
    ...propostaMinutaCamposVazios(),
  };
}
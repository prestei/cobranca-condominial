/** Valores iniciais dos campos Clicksign em `PropostaNegociacao`. */
export function camposMinutaClicksignVazios() {
  return {
    minutaClicksignEnvelopeId: "",
    minutaClicksignDocumentoId: "",
    minutaClicksignSignerDevedorId: "",
    minutaClicksignSignerEscritorioId: "",
    minutaClicksignLinkDevedor: "",
    minutaClicksignLinkEscritorio: "",
    minutaClicksignEnviadoEm: "",
  };
}

/** Minuta no Drive + Clicksign vazios (fixtures de proposta). */
export function camposMinutaPropostaVazios() {
  return {
    minutaGoogleDocumentId: "",
    minutaGoogleDocumentEm: "",
    ...camposMinutaClicksignVazios(),
  };
}
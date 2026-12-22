import type { ClicksignAmbiente } from "@/shared/types/clicksign-integracao";

/** Links oficiais (API v3 / Envelope). */
export const CLICKSIGN_DOCS = {
  primeirosPassos: "https://developers.clicksign.com/docs/primeiros-passos",
  accessToken: "https://developers.clicksign.com/docs/access-token",
  ambientes: "https://developers.clicksign.com/docs/ambientes-autenticacao-e-formato",
  suporte: "https://developers.clicksign.com/docs/faq-duvidas-e-problemas-comuns",
} as const;

export const CLICKSIGN_URLS = {
  sandboxSignup: "https://sandbox.clicksign.com/signup",
  sandboxApp: "https://sandbox.clicksign.com",
  producaoApp: "https://app.clicksign.com",
} as const;

export function hostClicksignApi(ambiente: ClicksignAmbiente): string {
  return ambiente === "producao" ? CLICKSIGN_URLS.producaoApp : CLICKSIGN_URLS.sandboxApp;
}

/** Painel web da conta (login → Configurações → API). */
export function urlPainelContaClicksign(ambiente: ClicksignAmbiente): string {
  return hostClicksignApi(ambiente);
}

/**
 * API v3: o header Authorization recebe o UUID do token, sem prefixo Bearer.
 * @see https://developers.clicksign.com/docs/primeiros-passos
 */
export function normalizarAccessTokenClicksign(raw: string): string {
  const trimmed = raw.trim();
  if (/^bearer\s+/i.test(trimmed)) {
    return trimmed.replace(/^bearer\s+/i, "").trim();
  }
  return trimmed;
}

/** Passo a passo exibido no painel (espelha a doc de Primeiros passos / Access token). */
export const PASSOS_CONFIGURACAO_CLICKSIGN = [
  {
    ordem: 1,
    titulo: "Crie uma conta no Sandbox",
    descricao: "Conta gratuita para testes; documentos sem validade jurídica.",
    href: CLICKSIGN_URLS.sandboxSignup,
    externo: true,
  },
  {
    ordem: 2,
    titulo: "Gere o Access Token",
    descricao: "Configurações → API → Gerar Access Token. Copie o UUID gerado.",
    href: CLICKSIGN_DOCS.accessToken,
    externo: true,
  },
  {
    ordem: 3,
    titulo: "Associe seu e-mail à API (obrigatório)",
    descricao:
      "Na mesma página Configurações → API, role até o topo: selecione o e-mail do usuário e clique em Salvar e-mail. Sem isso, o token aparece como criado mas a API recusa todas as chamadas.",
    href: CLICKSIGN_DOCS.accessToken,
    externo: true,
  },
  {
    ordem: 4,
    titulo: "Cole o token aqui e salve",
    descricao: "Validamos com GET /api/v3/envelopes, como na documentação.",
    href: CLICKSIGN_DOCS.primeirosPassos,
    externo: true,
  },
] as const;
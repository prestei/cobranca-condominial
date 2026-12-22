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

/** Passos resumidos exibidos no sheet de integração. */
export const PASSOS_CONFIGURACAO_CLICKSIGN = [
  {
    ordem: 1,
    titulo: "Crie ou acesse sua conta na Clicksign",
    href: CLICKSIGN_URLS.producaoApp,
  },
  {
    ordem: 2,
    titulo: "Em Configurações → API, gere o access token",
    href: CLICKSIGN_DOCS.accessToken,
  },
  {
    ordem: 3,
    titulo: "Na mesma tela, salve o e-mail do usuário (obrigatório)",
    href: CLICKSIGN_DOCS.accessToken,
  },
  {
    ordem: 4,
    titulo: "Cole o UUID nos campos abaixo e salve",
    href: CLICKSIGN_DOCS.primeirosPassos,
  },
] as const;

/** Escopo público Clicksign (cliente + servidor): tipos e constantes. Lógica em `servico.ts`. */

export type ClicksignAmbiente = "sandbox" | "producao";

export type IntegracaoClicksignErroCodigo =
  | "token_ausente"
  | "clicksign_email_nao_configurado"
  | "clicksign_token_invalido"
  | "clicksign_api_nao_liberada"
  | "clicksign_http"
  | "clicksign_rate_limit"
  | "clicksign_rede"
  | "clicksign_timeout"
  | "clicksign_signatario_sem_contato"
  | "clicksign_escritorio_nao_configurado"
  | "clicksign_minuta_pendencias"
  | "clicksign_nao_conectado"
  | "clicksign_nome_signatario_invalido";

export type IntegracaoClicksignStatus = {
  conectado: boolean;
  ambiente: ClicksignAmbiente | null;
  tokenMascarado: string | null;
  signatarioEscritorioNome: string | null;
  signatarioEscritorioEmailMascarado: string | null;
};

export const CLICKSIGN_DOCS = {
  primeirosPassos: "https://developers.clicksign.com/docs/primeiros-passos",
  accessToken: "https://developers.clicksign.com/docs/access-token",
  ambientes: "https://developers.clicksign.com/docs/ambientes-autenticacao-e-formato",
  suporte: "https://developers.clicksign.com/docs/faq-duvidas-e-problemas-comuns",
  guiaEnvelope: "https://developers.clicksign.com/docs/guia-de-criacao-o-passo-a-passo-padrao",
} as const;

export const CLICKSIGN_URLS = {
  sandboxSignup: "https://sandbox.clicksign.com/signup",
  sandboxApp: "https://sandbox.clicksign.com",
  producaoApp: "https://app.clicksign.com",
} as const;

export function hostClicksignApi(ambiente: ClicksignAmbiente): string {
  return ambiente === "producao" ? CLICKSIGN_URLS.producaoApp : CLICKSIGN_URLS.sandboxApp;
}

export function urlPainelContaClicksign(ambiente: ClicksignAmbiente): string {
  return hostClicksignApi(ambiente);
}

/** Link público para o signatário assinar (API v3 / fluxo notarial). O path `/sign/{uuid}` da v1 redireciona para 404. */
export function linkAssinaturaPublicoClicksign(ambiente: ClicksignAmbiente, signerId: string): string {
  const id = signerId.trim();
  if (!id) return "";
  return `${hostClicksignApi(ambiente)}/notarial/widget/signatures/${encodeURIComponent(id)}/redirect`;
}

const REGEX_UUID_CLICKSIGN =
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/**
 * Aceita UUID puro, `Bearer …`, ou texto copiado do painel (ex.: `Token: …`, rótulos).
 * A Clicksign recusa `Bearer` no header — aqui extraímos só o UUID.
 */
export function normalizarAccessTokenClicksign(raw: string): string {
  let trimmed = raw.trim();
  if (/^bearer\s+/i.test(trimmed)) {
    trimmed = trimmed.replace(/^bearer\s+/i, "").trim();
  }
  const uuid = trimmed.match(REGEX_UUID_CLICKSIGN);
  if (uuid) return uuid[0];
  return trimmed;
}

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
    titulo: "Cole o token e o representante do escritório abaixo",
    href: CLICKSIGN_DOCS.primeirosPassos,
  },
] as const;

export type MinutaAssinaturaClicksignResultado = {
  envelopeId: string;
  documentoId: string;
  enviadoEm: string;
  linkDevedor: string;
  linkEscritorio: string;
  reutilizado: boolean;
  /** PDF da minuta veio do cache em disco, sem regenerar (só a Clicksign roda de novo). */
  pdfReutilizado?: boolean;
};

export type ClicksignEnvelopeStatusUi = "draft" | "running" | "closed" | "canceled" | "desconhecido";

/** Situação do envelope e dos dois signatários da minuta, consultada na API v3. */
export type StatusAssinaturaDigitalClicksign = {
  envelopeStatus: ClicksignEnvelopeStatusUi;
  devedorAssinado: boolean;
  escritorioAssinado: boolean;
  consultadoEm: string;
  /** Falha temporária ao consultar a Clicksign (links salvos continuam válidos). */
  indisponivel?: boolean;
};
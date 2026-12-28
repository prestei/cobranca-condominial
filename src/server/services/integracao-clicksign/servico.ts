import "server-only";

import { agoraIso } from "@/data/catalogo";
import type { PropostaNegociacao } from "@/data/catalogo";
import { getAppSetting, setAppSetting } from "@/lib/db/repositories/app-setting-repository";
import { permissionsForUserId } from "@/lib/db/repositories/identity-repository";
import {
  findNegotiationProposalById,
  updateNegotiationProposal,
} from "@/lib/db/repositories/negotiation-repository";
import { MinutaServiceError } from "@/lib/minutas/modelo";
import {
  gerarArquivoMinutaProposta,
  obterPendenciasMinutaProposta,
  type MinutaVariaveisOpcoes,
} from "@/lib/minutas/service";
import {
  lerPdfTempClicksign,
  pdfTempParaDataUrlBase64,
  removerPdfTempClicksign,
} from "@/lib/integracao-clicksign/pdf-temp-proposta";
import { temPermissao } from "@/lib/permissions/check";
import { pendenciasMinutaBloqueiamDownload } from "@/lib/minutas/variaveis";
import { registrarErroSistema } from "@/server/lib/log-sistema";
import type {
  ClicksignAmbiente,
  ClicksignEnvelopeStatusUi,
  IntegracaoClicksignErroCodigo,
  IntegracaoClicksignStatus,
  MinutaAssinaturaClicksignResultado,
  StatusAssinaturaDigitalClicksign,
} from "@/lib/integracao-clicksign";
import {
  hostClicksignApi,
  linkAssinaturaPublicoClicksign,
  normalizarAccessTokenClicksign,
} from "@/lib/integracao-clicksign";

export const CHAVE_APP_SETTING_INTEGRACAO_CLICKSIGN = "minutas_integracao_clicksign";

export type { ClicksignAmbiente, IntegracaoClicksignStatus } from "@/lib/integracao-clicksign";

const CLICKSIGN_JSONAPI_ACCEPT = "application/vnd.api+json";

const MENSAGEM_EMAIL_API_NAO_CONFIGURADO =
  "E-mail do usuário da API não configurado na Clicksign. Abra Configurações → API, associe o e-mail e clique em Salvar e-mail (acima da lista de tokens), depois tente salvar aqui de novo.";

export class IntegracaoClicksignError extends MinutaServiceError {
  constructor(
    message: string,
    status: number,
    readonly code: IntegracaoClicksignErroCodigo,
  ) {
    super(message, status);
  }
}

type IntegracaoClicksignArmazenada = {
  accessToken: string;
  ambiente: ClicksignAmbiente;
  signatarioEscritorioNome: string;
  signatarioEscritorioEmail: string;
};

type JsonApiErro = { errors?: Array<{ detail?: string; title?: string }> };

function parseArmazenado(valor: unknown): IntegracaoClicksignArmazenada | null {
  if (!valor || typeof valor !== "object") return null;
  const record = valor as Record<string, unknown>;
  const accessToken =
    typeof record.accessToken === "string" ? normalizarAccessTokenClicksign(record.accessToken) : "";
  const ambiente = record.ambiente === "producao" || record.ambiente === "sandbox" ? record.ambiente : null;
  const signatarioEscritorioNome =
    typeof record.signatarioEscritorioNome === "string" ? record.signatarioEscritorioNome.trim() : "";
  const signatarioEscritorioEmail =
    typeof record.signatarioEscritorioEmail === "string" ? record.signatarioEscritorioEmail.trim() : "";
  if (!accessToken || !ambiente) return null;
  return {
    accessToken,
    ambiente,
    signatarioEscritorioNome,
    signatarioEscritorioEmail,
  };
}

export function mascararTokenClicksign(token: string): string {
  const limpo = token.trim();
  if (limpo.length <= 8) return "••••••••";
  return `••••••••${limpo.slice(-4)}`;
}

function mascararEmail(email: string): string | null {
  const limpo = email.trim();
  if (!limpo.includes("@")) return null;
  const [local, dominio] = limpo.split("@");
  if (!dominio) return null;
  const visivel = local.length <= 2 ? "••" : `${local.slice(0, 2)}•••`;
  return `${visivel}@${dominio}`;
}

function headersClicksignApi(accessToken: string, incluirContentType = true): HeadersInit {
  const token = normalizarAccessTokenClicksign(accessToken);
  const headers: Record<string, string> = {
    Authorization: token,
    Accept: CLICKSIGN_JSONAPI_ACCEPT,
  };
  if (incluirContentType) {
    headers["Content-Type"] = CLICKSIGN_JSONAPI_ACCEPT;
  }
  return headers;
}

function esperaMsRetryClicksign(response: Response, tentativa: number): number {
  const retryAfter = response.headers.get("Retry-After")?.trim();
  if (retryAfter) {
    const segundos = Number(retryAfter);
    if (Number.isFinite(segundos) && segundos > 0) {
      return Math.min(60_000, segundos * 1000);
    }
  }
  return Math.min(8_000, 2000 * 2 ** tentativa);
}

function sleepMs(ms: number) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

/** Poucas retentativas: 429 em upload de PDF deixa o usuário esperando minutos sem feedback. */
const MAX_TENTATIVAS_HTTP_CLICKSIGN = 3;

async function requisicaoClicksignApi(
  ambiente: ClicksignAmbiente,
  path: string,
  accessToken: string,
  init?: RequestInit,
): Promise<Response> {
  const base = hostClicksignApi(ambiente);
  const url = path.startsWith("http") ? path : `${base}${path.startsWith("/") ? path : `/${path}`}`;
  const mergedHeaders = new Headers(init?.headers);
  const method = (init?.method ?? "GET").toUpperCase();
  const comCorpo = method !== "GET" && method !== "HEAD";
  const padrao = headersClicksignApi(accessToken, comCorpo);
  for (const [key, value] of Object.entries(padrao)) {
    if (!mergedHeaders.has(key)) mergedHeaders.set(key, value);
  }
  const fetchInit: RequestInit = {
    ...init,
    headers: mergedHeaders,
    cache: "no-store",
  };

  let ultima: Response | null = null;
  for (let tentativa = 0; tentativa < MAX_TENTATIVAS_HTTP_CLICKSIGN; tentativa += 1) {
    const response = await fetch(url, fetchInit);
    if (response.status !== 429 && response.status !== 503) {
      return response;
    }
    ultima = response;
    if (tentativa >= MAX_TENTATIVAS_HTTP_CLICKSIGN - 1) break;
    await sleepMs(esperaMsRetryClicksign(response, tentativa));
  }
  return ultima!;
}

export async function testarAutenticacaoClicksign(
  ambiente: ClicksignAmbiente,
  accessToken: string,
  signal?: AbortSignal,
): Promise<Response> {
  return requisicaoClicksignApi(ambiente, "/api/v3/envelopes?page[size]=1", accessToken, {
    method: "GET",
    signal,
  });
}

async function detalheErroJsonApiClicksign(response: Response): Promise<string | null> {
  try {
    const json = (await response.json()) as JsonApiErro;
    const primeiro = json.errors?.[0];
    const texto = typeof primeiro?.detail === "string" ? primeiro.detail.trim() : "";
    if (texto) return texto;
    const titulo = typeof primeiro?.title === "string" ? primeiro.title.trim() : "";
    return titulo || null;
  } catch {
    return null;
  }
}

async function assertRespostaClicksign(response: Response, contexto: string): Promise<void> {
  if (response.ok) return;
  if (response.status === 429) {
    throw new IntegracaoClicksignError(
      "A Clicksign limitou temporariamente as requisições (muitas tentativas seguidas). Aguarde cerca de 1 minuto e atualize a página.",
      429,
      "clicksign_rate_limit",
    );
  }
  const detalhe = await detalheErroJsonApiClicksign(response);
  throw new IntegracaoClicksignError(
    detalhe ?? `${contexto} (HTTP ${response.status}).`,
    response.status >= 500 ? 502 : 400,
    "clicksign_http",
  );
}

function idRecursosJsonApi(json: unknown): string {
  if (!json || typeof json !== "object") return "";
  const data = (json as { data?: { id?: string } }).data;
  return typeof data?.id === "string" ? data.id.trim() : "";
}

const CAMPOS_URL_SIGNATARIO_CLICKSIGN = ["url", "sign_url", "signature_url", "signing_url", "link"] as const;

function urlSignatarioDosAtributos(attributes: Record<string, unknown> | undefined): string {
  if (!attributes) return "";
  for (const chave of CAMPOS_URL_SIGNATARIO_CLICKSIGN) {
    const valor = attributes[chave];
    if (typeof valor === "string" && valor.trim().startsWith("http")) return valor.trim();
  }
  return "";
}

function listaSignatariosComUrl(json: unknown): Array<{ id: string; url: string; email: string }> {
  if (!json || typeof json !== "object") return [];
  const data = (json as { data?: unknown }).data;
  const itens = Array.isArray(data) ? data : [];
  const saida: Array<{ id: string; url: string; email: string }> = [];
  for (const item of itens) {
    if (!item || typeof item !== "object") continue;
    const record = item as { id?: string; attributes?: Record<string, unknown> };
    const id = typeof record.id === "string" ? record.id.trim() : "";
    const url = urlSignatarioDosAtributos(record.attributes);
    const email = typeof record.attributes?.email === "string" ? record.attributes.email.trim().toLowerCase() : "";
    if (id) saida.push({ id, url, email });
  }
  return saida;
}

type RequisitoAssinaturaClicksign = {
  id: string;
  signerId: string;
  action: string;
  role: string;
  status: string;
};

function requisitoClicksignCumprido(status: string): boolean {
  const s = status.trim().toLowerCase();
  return s === "fulfilled" || s === "completed" || s === "done" || s === "finished";
}

export function parseEnvelopeStatusClicksignJson(json: unknown): ClicksignEnvelopeStatusUi {
  if (!json || typeof json !== "object") return "desconhecido";
  const bruto =
    typeof (json as { data?: { attributes?: { status?: string } } }).data?.attributes?.status === "string"
      ? (json as { data: { attributes: { status: string } } }).data.attributes.status.trim().toLowerCase()
      : "";
  if (bruto === "draft" || bruto === "running" || bruto === "closed") return bruto;
  if (bruto === "canceled" || bruto === "cancelled") return "canceled";
  return "desconhecido";
}

export function parseRequisitosAssinaturaClicksignJson(json: unknown): RequisitoAssinaturaClicksign[] {
  if (!json || typeof json !== "object") return [];
  const data = (json as { data?: unknown }).data;
  const itens = Array.isArray(data) ? data : [];
  const saida: RequisitoAssinaturaClicksign[] = [];
  for (const item of itens) {
    if (!item || typeof item !== "object") continue;
    const rec = item as {
      id?: string;
      attributes?: { action?: string; role?: string; status?: string };
      relationships?: { signer?: { data?: { id?: string } } };
    };
    const id = typeof rec.id === "string" ? rec.id.trim() : "";
    const signerId =
      typeof rec.relationships?.signer?.data?.id === "string" ? rec.relationships.signer.data.id.trim() : "";
    const action = typeof rec.attributes?.action === "string" ? rec.attributes.action.trim() : "";
    const role = typeof rec.attributes?.role === "string" ? rec.attributes.role.trim() : "";
    const status = typeof rec.attributes?.status === "string" ? rec.attributes.status.trim() : "";
    if (id && signerId) saida.push({ id, signerId, action, role, status });
  }
  return saida;
}

export function signatarioAssinouNoEnvelopeClicksign(
  requisitos: RequisitoAssinaturaClicksign[],
  signerId: string,
): boolean {
  const id = signerId.trim();
  if (!id) return false;
  const doSignatario = requisitos.filter((item) => item.signerId === id);
  if (doSignatario.length === 0) return false;
  const concordancia = doSignatario.find((item) => item.action === "agree");
  if (!concordancia) return false;
  return requisitoClicksignCumprido(concordancia.status);
}

export function montarStatusAssinaturaDigitalClicksign(input: {
  envelopeStatus: ClicksignEnvelopeStatusUi;
  requisitos: RequisitoAssinaturaClicksign[];
  signerDevedorId: string;
  signerEscritorioId: string;
  consultadoEm: string;
}): StatusAssinaturaDigitalClicksign {
  if (input.envelopeStatus === "closed") {
    return {
      envelopeStatus: input.envelopeStatus,
      devedorAssinado: true,
      escritorioAssinado: true,
      consultadoEm: input.consultadoEm,
    };
  }
  return {
    envelopeStatus: input.envelopeStatus,
    devedorAssinado: signatarioAssinouNoEnvelopeClicksign(input.requisitos, input.signerDevedorId),
    escritorioAssinado: signatarioAssinouNoEnvelopeClicksign(input.requisitos, input.signerEscritorioId),
    consultadoEm: input.consultadoEm,
  };
}

async function consultarStatusAssinaturaDigitalClicksign(
  ambiente: ClicksignAmbiente,
  accessToken: string,
  envelopeId: string,
  signerDevedorId: string,
  signerEscritorioId: string,
): Promise<StatusAssinaturaDigitalClicksign> {
  const consultadoEm = agoraIso();
  const [envelopeJson, requisitosJson] = await Promise.all([
    getJsonClicksign(ambiente, accessToken, `/api/v3/envelopes/${encodeURIComponent(envelopeId)}`),
    getJsonClicksign(ambiente, accessToken, `/api/v3/envelopes/${encodeURIComponent(envelopeId)}/requirements`),
  ]);
  return montarStatusAssinaturaDigitalClicksign({
    envelopeStatus: parseEnvelopeStatusClicksignJson(envelopeJson),
    requisitos: parseRequisitosAssinaturaClicksignJson(requisitosJson),
    signerDevedorId,
    signerEscritorioId,
    consultadoEm,
  });
}

/** Monta links locais a partir dos IDs dos signatários (envio manual; sem buscar URL na API). */
export function montarResultadoAssinaturaProposta(
  proposta: PropostaNegociacao,
  ambiente: ClicksignAmbiente | null,
): MinutaAssinaturaClicksignResultado | null {
  const envelopeId = proposta.minutaClicksignEnvelopeId?.trim();
  if (!envelopeId) return null;

  const signerDevedorId = proposta.minutaClicksignSignerDevedorId?.trim() ?? "";
  const signerEscritorioId = proposta.minutaClicksignSignerEscritorioId?.trim() ?? "";

  let linkDevedor = "";
  let linkEscritorio = "";
  if (ambiente && signerDevedorId && signerEscritorioId) {
    linkDevedor = linkAssinaturaPublicoClicksign(ambiente, signerDevedorId);
    linkEscritorio = linkAssinaturaPublicoClicksign(ambiente, signerEscritorioId);
  } else {
    linkDevedor = proposta.minutaClicksignLinkDevedor?.trim() ?? "";
    linkEscritorio = proposta.minutaClicksignLinkEscritorio?.trim() ?? "";
  }

  if (!linkDevedor || !linkEscritorio) return null;

  const enviadoEm = proposta.minutaClicksignEnviadoEm?.trim() || agoraIso();
  return {
    envelopeId,
    documentoId: proposta.minutaClicksignDocumentoId?.trim() ?? "",
    enviadoEm,
    linkDevedor,
    linkEscritorio,
    reutilizado: true,
  };
}

async function lerArmazenado(): Promise<IntegracaoClicksignArmazenada | null> {
  const valor = await getAppSetting<unknown>(CHAVE_APP_SETTING_INTEGRACAO_CLICKSIGN);
  return parseArmazenado(valor);
}

async function assertPermissaoMinutas(userId: number, acao: "ler" | "editar") {
  const perm = await permissionsForUserId(userId);
  const modulo = acao === "ler" ? "ler" : "editar";
  if (!temPermissao(perm, "minutas", modulo)) {
    throw new MinutaServiceError(
      acao === "ler" ? "Sem permissão para consultar a integração." : "Sem permissão para configurar a integração.",
      403,
    );
  }
}

function statusPublico(armazenado: IntegracaoClicksignArmazenada | null): IntegracaoClicksignStatus {
  if (!armazenado?.accessToken) {
    return {
      conectado: false,
      ambiente: null,
      tokenMascarado: null,
      signatarioEscritorioNome: null,
      signatarioEscritorioEmailMascarado: null,
    };
  }
  return {
    conectado: true,
    ambiente: armazenado.ambiente,
    tokenMascarado: mascararTokenClicksign(armazenado.accessToken),
    signatarioEscritorioNome: armazenado.signatarioEscritorioNome || null,
    signatarioEscritorioEmailMascarado: mascararEmail(armazenado.signatarioEscritorioEmail),
  };
}

export async function obterStatusIntegracaoClicksign(userId: number): Promise<IntegracaoClicksignStatus> {
  await assertPermissaoMinutas(userId, "ler");
  const armazenado = await lerArmazenado();
  return statusPublico(armazenado);
}

export async function integracaoClicksignConectada(): Promise<boolean> {
  const armazenado = await lerArmazenado();
  return Boolean(armazenado?.accessToken);
}

export async function validarAccessTokenClicksign(
  ambiente: ClicksignAmbiente,
  accessToken: string,
): Promise<void> {
  const bruto = accessToken.trim();
  if (!bruto) {
    throw new IntegracaoClicksignError("Informe o access token da Clicksign.", 400, "token_ausente");
  }
  const token = normalizarAccessTokenClicksign(bruto);

  const timeoutMs = 20_000;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await testarAutenticacaoClicksign(ambiente, token, controller.signal);

    if (response.status === 401) {
      throw new IntegracaoClicksignError(
        "Access token inválido. Gere o token em Produção (Configurações → API) e cole só o UUID, sem o prefixo Bearer.",
        400,
        "clicksign_token_invalido",
      );
    }
    if (response.status === 403) {
      throw new IntegracaoClicksignError(MENSAGEM_EMAIL_API_NAO_CONFIGURADO, 400, "clicksign_email_nao_configurado");
    }
    if (response.status === 503) {
      throw new IntegracaoClicksignError(
        "A API da Clicksign não está liberada para esta conta. Solicite a liberação ao suporte da Clicksign.",
        400,
        "clicksign_api_nao_liberada",
      );
    }
    if (!response.ok) {
      const detalhe = await detalheErroJsonApiClicksign(response);
      throw new IntegracaoClicksignError(
        detalhe ??
          `Não foi possível validar o token na Clicksign (HTTP ${response.status}). Confira o token e tente novamente.`,
        response.status >= 500 ? 502 : 400,
        "clicksign_http",
      );
    }
  } catch (error) {
    if (error instanceof IntegracaoClicksignError) throw error;
    if (error instanceof MinutaServiceError) throw error;
    if (error instanceof Error && error.name === "AbortError") {
      throw new IntegracaoClicksignError("A validação com a Clicksign demorou demais. Tente novamente.", 504, "clicksign_timeout");
    }
    throw new IntegracaoClicksignError("Não foi possível contactar a Clicksign para validar o token.", 502, "clicksign_rede");
  } finally {
    clearTimeout(timeout);
  }
}

export type SalvarIntegracaoClicksignInput = {
  accessToken?: string;
  ambiente: ClicksignAmbiente;
  validar?: boolean;
  signatarioEscritorioNome?: string;
  signatarioEscritorioEmail?: string;
};

function validarSignatarioEscritorio(nome?: string, email?: string) {
  const nomeLimpo = nome?.trim() ?? "";
  const emailLimpo = email?.trim() ?? "";
  if (!nomeLimpo || !emailLimpo) {
    throw new IntegracaoClicksignError(
      "Informe o nome completo e o e-mail do representante do escritório para assinatura na Clicksign.",
      400,
      "clicksign_escritorio_nao_configurado",
    );
  }
  if (!emailLimpo.includes("@")) {
    throw new IntegracaoClicksignError("E-mail do representante do escritório inválido.", 400, "clicksign_escritorio_nao_configurado");
  }
  normalizarNomeClicksign(nomeLimpo);
  return { nome: nomeLimpo, email: emailLimpo };
}

export async function salvarIntegracaoClicksign(
  userId: number,
  input: SalvarIntegracaoClicksignInput,
): Promise<IntegracaoClicksignStatus> {
  await assertPermissaoMinutas(userId, "editar");

  const ambiente: ClicksignAmbiente = "producao";
  const atual = await lerArmazenado();
  const tokenNovo =
    typeof input.accessToken === "string" ? normalizarAccessTokenClicksign(input.accessToken) : "";
  const accessToken = tokenNovo || atual?.accessToken || "";

  if (!accessToken) {
    throw new IntegracaoClicksignError("Informe o access token da Clicksign.", 400, "token_ausente");
  }

  const nomeEsc =
    input.signatarioEscritorioNome !== undefined
      ? input.signatarioEscritorioNome
      : atual?.signatarioEscritorioNome;
  const emailEsc =
    input.signatarioEscritorioEmail !== undefined
      ? input.signatarioEscritorioEmail
      : atual?.signatarioEscritorioEmail;
  const escritorio = validarSignatarioEscritorio(nomeEsc, emailEsc);

  const validar = input.validar !== false;
  if (validar) {
    await validarAccessTokenClicksign(ambiente, accessToken);
  }

  await setAppSetting(CHAVE_APP_SETTING_INTEGRACAO_CLICKSIGN, {
    accessToken,
    ambiente,
    signatarioEscritorioNome: escritorio.nome,
    signatarioEscritorioEmail: escritorio.email,
  });

  return statusPublico({
    accessToken,
    ambiente,
    signatarioEscritorioNome: escritorio.nome,
    signatarioEscritorioEmail: escritorio.email,
  });
}

export async function removerIntegracaoClicksign(userId: number): Promise<IntegracaoClicksignStatus> {
  await assertPermissaoMinutas(userId, "editar");
  await setAppSetting(CHAVE_APP_SETTING_INTEGRACAO_CLICKSIGN, {
    accessToken: "",
    ambiente: null,
    signatarioEscritorioNome: "",
    signatarioEscritorioEmail: "",
  });
  return statusPublico(null);
}

export async function obterAccessTokenClicksignInterno(): Promise<IntegracaoClicksignArmazenada | null> {
  const armazenado = await lerArmazenado();
  if (!armazenado?.accessToken) return null;
  if (!armazenado.signatarioEscritorioNome?.trim() || !armazenado.signatarioEscritorioEmail?.trim()) {
    return null;
  }
  return armazenado;
}

export function normalizarNomeClicksign(nomeBruto: string): string {
  const partes = nomeBruto.trim().split(/\s+/).filter(Boolean);
  if (partes.length >= 2) return partes.join(" ");
  if (partes.length === 1) return `${partes[0]} ${partes[0]}`;
  throw new IntegracaoClicksignError(
    "Informe o nome completo do signatário (pelo menos duas palavras).",
    400,
    "clicksign_nome_signatario_invalido",
  );
}

function cpfSomenteDigitos(cpfCnpj: string): string {
  return cpfCnpj.replace(/\D/g, "");
}

function cpfDigitoVerificadorValido(digitos: string): boolean {
  if (digitos.length !== 11 || /^(\d)\1{10}$/.test(digitos)) return false;
  const calc = (base: string, pesoInicial: number) => {
    let soma = 0;
    for (let i = 0; i < base.length; i += 1) {
      soma += Number(base[i]) * (pesoInicial - i);
    }
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  const d1 = calc(digitos.slice(0, 9), 10);
  const d2 = calc(digitos.slice(0, 10), 11);
  return d1 === Number(digitos[9]) && d2 === Number(digitos[10]);
}

/** CPF mascarado exigido pela API (`123.321.123-40`); vazio se inválido ou CNPJ. */
export function cpfDocumentacaoClicksign(cpfCnpj: string): string {
  const digitos = cpfSomenteDigitos(cpfCnpj);
  if (!cpfDigitoVerificadorValido(digitos)) return "";
  return `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9, 11)}`;
}

/**
 * Convite e lembrete desligados (`signature_request` / `signature_reminder`: none).
 * `document_signed` é sempre explícito — se omitir, a Clicksign assume `email` e exige o campo.
 */
export function comunicacaoEventosSignatarioClicksign(dados: Pick<DadosSignatarioClicksign, "email" | "phoneNumber">) {
  const temEmail = dados.email.includes("@");
  const temTelefone = dados.phoneNumber.length === 11;
  const document_signed: "email" | "whatsapp" =
    temTelefone && !temEmail ? "whatsapp" : "email";
  return {
    signature_request: "none" as const,
    signature_reminder: "none" as const,
    document_signed,
  };
}

/** Sem convite, lembrete nem aviso — o link é repassado manualmente pelo escritório. */
export function comunicacaoEventosSignatarioApenasLink() {
  return {
    signature_request: "none" as const,
    signature_reminder: "none" as const,
    document_signed: "none" as const,
  };
}

export type DadosSignatarioClicksign = {
  nome: string;
  email: string;
  phoneNumber: string;
  documentation: string;
  auth: "handwritten";
};

/** Condômino: link repassado manualmente; e-mail técnico = representante do escritório (app_settings). */
export function montarSignatarioDevedor(
  nome: string,
  cpfCnpj: string,
  emailRepresentanteEscritorio: string,
): DadosSignatarioClicksign {
  const nomeFmt = normalizarNomeClicksign(nome);
  const emailApi = emailRepresentanteEscritorio.trim();
  if (!emailApi.includes("@")) {
    throw new IntegracaoClicksignError(
      "Configure o e-mail do representante em Minutas → Configurar assinatura. A Clicksign exige esse e-mail no cadastro do condômino; o convite de assinatura não é enviado — use o link gerado na tela.",
      400,
      "clicksign_signatario_sem_contato",
    );
  }

  return {
    nome: nomeFmt,
    email: emailApi,
    phoneNumber: "",
    documentation: cpfDocumentacaoClicksign(cpfCnpj),
    auth: "handwritten",
  };
}

function montarSignatarioEscritorio(nome: string, email: string): DadosSignatarioClicksign {
  return {
    nome: normalizarNomeClicksign(nome),
    email: email.trim(),
    phoneNumber: "",
    documentation: "",
    auth: "handwritten",
  };
}

async function getJsonClicksign(ambiente: ClicksignAmbiente, token: string, path: string): Promise<unknown> {
  const response = await requisicaoClicksignApi(ambiente, path, token, { method: "GET" });
  await assertRespostaClicksign(response, `Falha na Clicksign em ${path}`);
  return response.json();
}

async function postJsonClicksign(
  ambiente: ClicksignAmbiente,
  token: string,
  path: string,
  body: unknown,
): Promise<unknown> {
  const response = await requisicaoClicksignApi(ambiente, path, token, {
    method: "POST",
    body: JSON.stringify(body),
  });
  await assertRespostaClicksign(response, `Falha na Clicksign em ${path}`);
  return response.json();
}

async function patchJsonClicksign(
  ambiente: ClicksignAmbiente,
  token: string,
  path: string,
  body: unknown,
): Promise<void> {
  const response = await requisicaoClicksignApi(ambiente, path, token, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
  await assertRespostaClicksign(response, `Falha ao ativar envelope na Clicksign`);
}

async function criarRequisitosSignatario(
  ambiente: ClicksignAmbiente,
  token: string,
  envelopeId: string,
  documentoId: string,
  signatarioId: string,
  auth: "handwritten",
) {
  await postJsonClicksign(ambiente, token, `/api/v3/envelopes/${envelopeId}/requirements`, {
    data: {
      type: "requirements",
      attributes: { action: "agree", role: "sign" },
      relationships: {
        document: { data: { type: "documents", id: documentoId } },
        signer: { data: { type: "signers", id: signatarioId } },
      },
    },
  });
  await postJsonClicksign(ambiente, token, `/api/v3/envelopes/${envelopeId}/requirements`, {
    data: {
      type: "requirements",
      attributes: { action: "provide_evidence", auth },
      relationships: {
        document: { data: { type: "documents", id: documentoId } },
        signer: { data: { type: "signers", id: signatarioId } },
      },
    },
  });
}

async function adicionarSignatario(
  ambiente: ClicksignAmbiente,
  token: string,
  envelopeId: string,
  dados: DadosSignatarioClicksign,
  grupo: string,
): Promise<string> {
  const attributes: Record<string, unknown> = {
    name: dados.nome,
    refusable: false,
    group: grupo,
    communicate_events: comunicacaoEventosSignatarioApenasLink(),
  };
  if (dados.email) attributes.email = dados.email;
  if (dados.phoneNumber) attributes.phone_number = dados.phoneNumber;
  if (dados.documentation) {
    attributes.documentation = dados.documentation;
  } else {
    attributes.has_documentation = false;
  }

  const json = await postJsonClicksign(ambiente, token, `/api/v3/envelopes/${envelopeId}/signers`, {
    data: { type: "signers", attributes },
  });
  const id = idRecursosJsonApi(json);
  if (!id) throw new IntegracaoClicksignError("A Clicksign não retornou o signatário.", 502, "clicksign_http");
  return id;
}

export async function obterAssinaturaClicksignMinutaProposta(
  userId: number,
  propostaId: number,
): Promise<{
  integracao: IntegracaoClicksignStatus;
  assinatura: MinutaAssinaturaClicksignResultado | null;
  statusAssinatura: StatusAssinaturaDigitalClicksign | null;
}> {
  const perm = await permissionsForUserId(userId);
  if (!temPermissao(perm, "negociacoes", "ler") && !temPermissao(perm, "atendimentos", "ler")) {
    throw new MinutaServiceError("Sem permissão.", 403);
  }
  const proposta = await findNegotiationProposalById(propostaId);
  if (!proposta) throw new MinutaServiceError("Proposta não encontrada.", 404);

  const armazenado = await lerArmazenado();
  const integracao = statusPublico(armazenado);
  if (!armazenado?.signatarioEscritorioNome?.trim() || !armazenado.signatarioEscritorioEmail?.trim()) {
    integracao.conectado = false;
  }
  const assinatura = montarResultadoAssinaturaProposta(proposta, armazenado?.ambiente ?? null);
  if (!assinatura) return { integracao, assinatura: null, statusAssinatura: null };

  let statusAssinatura: StatusAssinaturaDigitalClicksign | null = null;
  if (armazenado?.accessToken) {
    try {
      statusAssinatura = await consultarStatusAssinaturaDigitalClicksign(
        armazenado.ambiente,
        armazenado.accessToken,
        assinatura.envelopeId,
        proposta.minutaClicksignSignerDevedorId?.trim() ?? "",
        proposta.minutaClicksignSignerEscritorioId?.trim() ?? "",
      );
    } catch (error) {
      registrarErroSistema("integracao-clicksign/status-assinatura", error, `proposta=${propostaId}`);
      statusAssinatura = {
        envelopeStatus: "desconhecido",
        devedorAssinado: false,
        escritorioAssinado: false,
        consultadoEm: agoraIso(),
        indisponivel: true,
      };
    }
  }

  const linkSalvo = proposta.minutaClicksignLinkDevedor?.trim() ?? "";
  const linkSalvoEsc = proposta.minutaClicksignLinkEscritorio?.trim() ?? "";
  const linksDesatualizados =
    Boolean(linkSalvo && linkSalvo.includes("/sign/") && !linkSalvo.includes("/notarial/widget/")) ||
    Boolean(linkSalvoEsc && linkSalvoEsc.includes("/sign/") && !linkSalvoEsc.includes("/notarial/widget/"));
  const faltavamLinks = !linkSalvo || !linkSalvoEsc;
  if (faltavamLinks || linksDesatualizados) {
    await updateNegotiationProposal({
      ...proposta,
      minutaClicksignLinkDevedor: assinatura.linkDevedor,
      minutaClicksignLinkEscritorio: assinatura.linkEscritorio,
      minutaClicksignEnviadoEm: assinatura.enviadoEm,
    });
  }
  return { integracao, assinatura: { ...assinatura, reutilizado: true }, statusAssinatura };
}

/** Cria envelope + documento na Clicksign e monta os links; não dispara convite ao signatário. */
export async function criarEnvelopeMinutaClicksignComLinks(
  userId: number,
  propostaId: number,
  options?: MinutaVariaveisOpcoes & { regenerar?: boolean },
): Promise<MinutaAssinaturaClicksignResultado> {
  const perm = await permissionsForUserId(userId);
  if (!temPermissao(perm, "negociacoes", "ler") && !temPermissao(perm, "atendimentos", "ler")) {
    throw new MinutaServiceError("Sem permissão para gerar links de assinatura.", 403);
  }

  const proposta = await findNegotiationProposalById(propostaId);
  if (!proposta) throw new MinutaServiceError("Proposta não encontrada.", 404);
  if (proposta.status !== "Aceita") {
    throw new MinutaServiceError("Gere os links na Clicksign depois de confirmar o acordo.", 400);
  }

  const config = await obterAccessTokenClicksignInterno();
  if (!config) {
    throw new IntegracaoClicksignError(
      "Configure a Clicksign em Minutas → Configurar assinatura (token e representante do escritório).",
      400,
      "clicksign_nao_conectado",
    );
  }

  const existente = montarResultadoAssinaturaProposta(proposta, config.ambiente);
  if (existente && !options?.regenerar) {
    return { ...existente, reutilizado: true };
  }

  const pendencias = await obterPendenciasMinutaProposta(userId, propostaId, options);
  if (pendenciasMinutaBloqueiamDownload(pendencias.pendencias)) {
    throw new IntegracaoClicksignError(
      "Complete os dados pendentes do termo antes de criar o envelope na Clicksign.",
      400,
      "clicksign_minuta_pendencias",
    );
  }

  const contatoCtx = pendencias.contexto.contato;
  const respCtx = pendencias.contexto.responsavel;
  const escritorioEmail = config.signatarioEscritorioEmail.trim();
  const devedor = montarSignatarioDevedor(
    respCtx?.nome || contatoCtx?.nome || "",
    respCtx?.cpfCnpj ?? "",
    escritorioEmail,
  );
  const escritorioSigner = montarSignatarioEscritorio(config.signatarioEscritorioNome, escritorioEmail);

  const regenerarPdf = options?.regenerar === true;
  if (regenerarPdf) {
    await removerPdfTempClicksign(propostaId);
  }

  let pdfNoDisco = regenerarPdf ? null : await lerPdfTempClicksign(propostaId);
  const pdfReutilizado = Boolean(pdfNoDisco);
  if (!pdfNoDisco) {
    await gerarArquivoMinutaProposta(userId, propostaId, {
      ...options,
      formato: "pdf",
    });
    pdfNoDisco = await lerPdfTempClicksign(propostaId);
    if (!pdfNoDisco) {
      throw new IntegracaoClicksignError(
        "O PDF do termo não ficou disponível no servidor após a geração.",
        502,
        "clicksign_pdf_temp",
      );
    }
  }
  const { caminho: caminhoPdf, nomeArquivo: nomeArquivoPdf } = pdfNoDisco;

  const contentBase64 = await pdfTempParaDataUrlBase64(caminhoPdf);

  const { ambiente, accessToken: token } = config;
  const tituloEnvelope = nomeArquivoPdf.replace(/\.pdf$/i, "") || `Termo proposta ${propostaId}`;

  const envelopeJson = await postJsonClicksign(ambiente, token, "/api/v3/envelopes", {
    data: {
      type: "envelopes",
      attributes: { name: tituloEnvelope, locale: "pt-BR", auto_close: true, remind_interval: null },
    },
  });
  const envelopeId = idRecursosJsonApi(envelopeJson);
  if (!envelopeId) {
    throw new IntegracaoClicksignError("A Clicksign não retornou o envelope.", 502, "clicksign_http");
  }

  // Upload direto do PDF (base64); sem modelo de documento na Clicksign.
  const documentoJson = await postJsonClicksign(ambiente, token, `/api/v3/envelopes/${envelopeId}/documents`, {
    data: {
      type: "documents",
      attributes: {
        filename: nomeArquivoPdf,
        content_base64: contentBase64,
        metadata: { proposta_id: String(propostaId) },
      },
    },
  });
  const documentoId = idRecursosJsonApi(documentoJson);
  if (!documentoId) {
    throw new IntegracaoClicksignError("A Clicksign não retornou o documento.", 502, "clicksign_http");
  }

  const signerDevedorId = await adicionarSignatario(ambiente, token, envelopeId, devedor, "1");
  await criarRequisitosSignatario(ambiente, token, envelopeId, documentoId, signerDevedorId, devedor.auth);

  const signerEscritorioId = await adicionarSignatario(ambiente, token, envelopeId, escritorioSigner, "1");
  await criarRequisitosSignatario(ambiente, token, envelopeId, documentoId, signerEscritorioId, "handwritten");

  await patchJsonClicksign(ambiente, token, `/api/v3/envelopes/${envelopeId}`, {
    data: {
      id: envelopeId,
      type: "envelopes",
      attributes: { status: "running" },
    },
  });

  await updateNegotiationProposal({
    ...proposta,
    minutaClicksignEnvelopeId: envelopeId,
    minutaClicksignDocumentoId: documentoId,
    minutaClicksignSignerDevedorId: signerDevedorId,
    minutaClicksignSignerEscritorioId: signerEscritorioId,
    minutaClicksignLinkDevedor: "",
    minutaClicksignLinkEscritorio: "",
    minutaClicksignEnviadoEm: "",
  });

  const linkDevedor = linkAssinaturaPublicoClicksign(ambiente, signerDevedorId);
  const linkEscritorio = linkAssinaturaPublicoClicksign(ambiente, signerEscritorioId);

  if (!linkDevedor || !linkEscritorio) {
    throw new IntegracaoClicksignError(
      "Envelope criado na Clicksign, mas faltam os IDs dos signatários para montar os links.",
      502,
      "clicksign_http",
    );
  }

  const enviadoEm = agoraIso();
  const atualizado: PropostaNegociacao = {
    ...proposta,
    minutaClicksignEnvelopeId: envelopeId,
    minutaClicksignDocumentoId: documentoId,
    minutaClicksignSignerDevedorId: signerDevedorId,
    minutaClicksignSignerEscritorioId: signerEscritorioId,
    minutaClicksignLinkDevedor: linkDevedor,
    minutaClicksignLinkEscritorio: linkEscritorio,
    minutaClicksignEnviadoEm: enviadoEm,
  };
  await updateNegotiationProposal(atualizado);

  return {
    envelopeId,
    documentoId,
    enviadoEm,
    linkDevedor,
    linkEscritorio,
    reutilizado: false,
    pdfReutilizado,
  };
}

export async function enviarMinutaParaAssinaturaClicksign(
  userId: number,
  propostaId: number,
  options?: MinutaVariaveisOpcoes & { regenerar?: boolean },
): Promise<MinutaAssinaturaClicksignResultado> {
  return criarEnvelopeMinutaClicksignComLinks(userId, propostaId, options);
}

/** Cria envelope e links quando não há pendências; não envia convite — falhas esperadas não propagam erro. */
export async function tentarCriarEnvelopeMinutaClicksignAutomatico(
  userId: number,
  propostaId: number,
  options?: MinutaVariaveisOpcoes,
): Promise<MinutaAssinaturaClicksignResultado | null> {
  try {
    return await criarEnvelopeMinutaClicksignComLinks(userId, propostaId, options);
  } catch (error) {
    if (error instanceof IntegracaoClicksignError) {
      if (error.code === "clicksign_nao_conectado" || error.code === "clicksign_minuta_pendencias") {
        return null;
      }
    }
    if (error instanceof MinutaServiceError && (error.status === 400 || error.status === 403)) {
      return null;
    }
    registrarErroSistema("integracao-clicksign/auto-envelope", error, `proposta=${propostaId}`);
    return null;
  }
}

/** Parser exposto para testes. */
export function parseSignatariosClicksignJson(json: unknown) {
  return listaSignatariosComUrl(json);
}
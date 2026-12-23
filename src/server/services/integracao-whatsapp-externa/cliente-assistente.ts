import "server-only";

const DEFAULT_TIMEOUT_MS = 60_000;
/**
 * O assistente envia em sequência (sem pausa fixa), limitando 25/min na janela móvel.
 * O POST /messages só responde quando termina o pacote.
 */
const MARGEM_CHAMADA_META_ASSISTENTE_MS = 15_000;
const MARGEM_TIMEOUT_ENVIO_ASSISTENTE_MS = 20_000;
const TIMEOUT_MINIMO_ENVIO_MENSAGENS_MS = 40_000;
const TIMEOUT_MAXIMO_ENVIO_MENSAGENS_MS = 360_000;

export function timeoutEnvioMensagensAssistenteMs(quantidadeItens: number): number {
  const n = Math.max(1, quantidadeItens);
  const estimado = MARGEM_TIMEOUT_ENVIO_ASSISTENTE_MS + n * MARGEM_CHAMADA_META_ASSISTENTE_MS;
  return Math.min(
    TIMEOUT_MAXIMO_ENVIO_MENSAGENS_MS,
    Math.max(TIMEOUT_MINIMO_ENVIO_MENSAGENS_MS, estimado),
  );
}

/** Código gravado no histórico quando a chamada ao assistente expira ou é abortada. */
export const CODIGO_ERRO_ASSISTENTE_TIMEOUT = "assistente_timeout";

export function normalizarErroChamadaAssistenteWhatsapp(error: unknown): string {
  if (error instanceof Error) {
    if (error.name === "AbortError" || /operation was aborted/i.test(error.message)) {
      return CODIGO_ERRO_ASSISTENTE_TIMEOUT;
    }
    const msg = error.message.trim();
    if (msg === "integracao_whatsapp_nao_configurada") return msg;
    return msg || "send_failed";
  }
  return "send_failed";
}

/** Prefixo da API genérica M2M no assistente (qualquer app cliente). */
export const ASSISTENTE_WHATSAPP_API_V1 = "/api/integrations/v1/whatsapp";

function mensagemErroIntegracaoAssistente(status: number, code: string): string {
  if (status === 404) {
    return (
      `A API externa do assistente (${ASSISTENTE_WHATSAPP_API_V1}) não respondeu neste servidor. ` +
      "Publique o whatsapp-assistant com WHATSAPP_INTEGRATION_SECRET e WHATSAPP_INTEGRATION_USER_ID."
    );
  }
  if (status === 401 || status === 403) {
    return "Não autorizado no assistente. WHATSAPP_ASSISTANT_INTEGRATION_SECRET deve ser igual a WHATSAPP_INTEGRATION_SECRET no assistente.";
  }
  if (status === 503) {
    return "Assistente indisponível ou WHATSAPP_INTEGRATION_USER_ID não configurado no servidor do assistente.";
  }
  if (code.startsWith("http_")) {
    return `Erro ao comunicar com o assistente WhatsApp (HTTP ${status}).`;
  }
  return code;
}

function baseUrl(): string {
  return (process.env.WHATSAPP_ASSISTANT_API_URL ?? "").trim().replace(/\/+$/, "");
}

function integrationSecret(): string {
  return (process.env.WHATSAPP_ASSISTANT_INTEGRATION_SECRET ?? "").trim();
}

/** API máquina-a-máquina do assistente — sem login de usuário no app do assistente. */
export function integracaoWhatsappAssistenteConfigurada(): boolean {
  return Boolean(baseUrl() && integrationSecret());
}

/** @deprecated Use integracaoWhatsappAssistenteConfigurada — alias para o módulo de disparos. */
export const integracaoWhatsappConfigurada = integracaoWhatsappAssistenteConfigurada;

async function request<T>(
  path: string,
  init?: RequestInit,
  opcoes?: { timeoutMs?: number },
): Promise<T> {
  const url = `${baseUrl()}${path.startsWith("/") ? path : `/${path}`}`;
  const secret = integrationSecret();
  if (!url || !secret) {
    throw new Error("integracao_whatsapp_nao_configurada");
  }

  const controller = new AbortController();
  const timeoutMs = opcoes?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${secret}`,
        ...(init?.headers ?? {}),
      },
    });
    const body = (await response.json().catch(() => ({}))) as T & { error?: string; message?: string };
    if (!response.ok) {
      const code = typeof body?.error === "string" ? body.error : `http_${response.status}`;
      const fromBody = typeof body?.message === "string" ? body.message.trim() : "";
      const message =
        fromBody && !fromBody.startsWith("http_")
          ? fromBody
          : mensagemErroIntegracaoAssistente(response.status, code);
      throw new Error(message);
    }
    return body;
  } finally {
    clearTimeout(timeout);
  }
}

export type WhatsappAssistantHealth = {
  connected: boolean;
  display_phone: string | null;
  verified_name: string | null;
};

export type WhatsappAssistantTemplate = {
  id: string;
  name: string;
  language: string;
  status: string;
  body: string;
};

export type WhatsappAssistantSendResult = {
  externalId: string;
  ok: boolean;
  error?: string;
};

export type WhatsappOfficialConnectionConta = {
  id: string;
  connected: boolean;
  status: string;
  phone_number_id: string | null;
  waba_id: string | null;
  display_phone: string | null;
  verified_name: string | null;
  coexistence?: boolean;
  is_on_biz_app?: boolean;
};

export type WhatsappOfficialConnectionStatus = {
  connected: boolean;
  status: string;
  phone_number_id: string | null;
  waba_id: string | null;
  display_phone: string | null;
  verified_name: string | null;
  /** Contas CONNECTED (várias). Ausente em assistentes antigos. */
  conexoes?: WhatsappOfficialConnectionConta[];
};

export async function consultarSaudeIntegracaoWhatsapp() {
  return request<WhatsappAssistantHealth>(`${ASSISTENTE_WHATSAPP_API_V1}/health`);
}

export async function listarTemplatesIntegracaoWhatsapp(options?: {
  connectionId?: string;
  /** Quando true, o assistente atualiza o catálogo na Meta. O padrão lê o banco. */
  sync?: boolean;
}) {
  const params = new URLSearchParams();
  const connectionId = options?.connectionId?.trim();
  if (connectionId) params.set("connection_id", connectionId);
  params.set("sync", options?.sync === true ? "1" : "0");
  const query = params.toString() ? `?${params.toString()}` : "";
  return request<WhatsappAssistantTemplate[]>(`${ASSISTENTE_WHATSAPP_API_V1}/templates${query}`);
}

export async function solicitarAprovacaoTemplateIntegracaoWhatsapp(
  payload: {
    name: string;
    body: string;
    language?: string;
    category?: string;
  },
  options?: { connectionId?: string },
) {
  const connectionId = options?.connectionId?.trim();
  return request<WhatsappAssistantTemplate>(`${ASSISTENTE_WHATSAPP_API_V1}/templates`, {
    method: "POST",
    body: JSON.stringify({
      name: payload.name,
      body: payload.body,
      language: payload.language ?? "pt_BR",
      category: payload.category ?? "UTILITY",
      ...(connectionId ? { connection_id: connectionId } : {}),
    }),
  });
}

export type MetaSignupPublicConfig = {
  configurado: boolean;
  appId: string;
  configId: string;
  graphVersion: string;
  coexistenceEnabled: boolean;
  signupExtras: Record<string, unknown>;
};

/** Cadastro incorporado Meta — configurado no assistente (módulo externo). */
export async function obterConfigCadastroMetaAssistente() {
  return request<MetaSignupPublicConfig>(`${ASSISTENTE_WHATSAPP_API_V1}/signup-config`);
}

export async function consultarConexaoIntegracaoWhatsapp() {
  return request<WhatsappOfficialConnectionStatus>(`${ASSISTENTE_WHATSAPP_API_V1}/connection`);
}

export async function iniciarCadastroWhatsappIntegracao() {
  return request<Record<string, unknown>>(`${ASSISTENTE_WHATSAPP_API_V1}/connection/signup/start`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function salvarProgressoCadastroWhatsappIntegracao(payload: {
  waba_id?: string;
  phone_number_id?: string;
  coexistence?: boolean;
}) {
  return request<Record<string, unknown>>(`${ASSISTENTE_WHATSAPP_API_V1}/connection/signup/progress`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function concluirCadastroWhatsappIntegracao(payload: {
  code: string;
  waba_id?: string;
  phone_number_id?: string;
  coexistence?: boolean;
}) {
  return request<Record<string, unknown>>(`${ASSISTENTE_WHATSAPP_API_V1}/connection/signup/complete`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function desconectarWhatsappIntegracao(connectionId?: string) {
  return request<{ success: boolean; connection_id?: string }>(
    `${ASSISTENTE_WHATSAPP_API_V1}/connection/disconnect`,
    {
      method: "POST",
      body: JSON.stringify(connectionId?.trim() ? { connection_id: connectionId.trim() } : {}),
    },
  );
}

export async function enviarMensagensIntegracaoWhatsapp(
  items: Array<{
    externalId: string;
    phone: string;
    templateName: string;
    languageCode: string;
    components?: Record<string, unknown>[];
  }>,
  options?: { connectionId?: string },
) {
  return request<{ results: WhatsappAssistantSendResult[] }>(
    `${ASSISTENTE_WHATSAPP_API_V1}/messages`,
    {
      method: "POST",
      body: JSON.stringify({
        items,
        ...(options?.connectionId?.trim() ? { connection_id: options.connectionId.trim() } : {}),
      }),
    },
    { timeoutMs: timeoutEnvioMensagensAssistenteMs(items.length) },
  );
}
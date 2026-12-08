import "server-only";

const DEFAULT_TIMEOUT_MS = 60_000;

function baseUrl(): string {
  return (process.env.WHATSAPP_ASSISTANT_API_URL ?? "").trim().replace(/\/+$/, "");
}

function integrationSecret(): string {
  return (process.env.WHATSAPP_ASSISTANT_INTEGRATION_SECRET ?? "").trim();
}

export function integracaoWhatsappConfigurada(): boolean {
  return Boolean(baseUrl() && integrationSecret());
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${baseUrl()}${path.startsWith("/") ? path : `/${path}`}`;
  const secret = integrationSecret();
  if (!url || !secret) {
    throw new Error("integracao_whatsapp_nao_configurada");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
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
      const message = typeof body?.message === "string" ? body.message : code;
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

export async function consultarSaudeIntegracaoWhatsapp() {
  return request<WhatsappAssistantHealth>("/api/integrations/cobranca/health");
}

export async function listarTemplatesIntegracaoWhatsapp() {
  return request<WhatsappAssistantTemplate[]>("/api/integrations/cobranca/templates");
}

export type WhatsappOfficialConnectionStatus = {
  connected: boolean;
  status: string;
  phone_number_id: string | null;
  waba_id: string | null;
  display_phone: string | null;
  verified_name: string | null;
};

export async function consultarConexaoIntegracaoWhatsapp() {
  return request<WhatsappOfficialConnectionStatus>("/api/integrations/cobranca/connection");
}

export async function iniciarCadastroWhatsappIntegracao() {
  return request<Record<string, unknown>>("/api/integrations/cobranca/connection/signup/start", {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function salvarProgressoCadastroWhatsappIntegracao(payload: {
  waba_id?: string;
  phone_number_id?: string;
  coexistence?: boolean;
}) {
  return request<Record<string, unknown>>("/api/integrations/cobranca/connection/signup/progress", {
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
  return request<Record<string, unknown>>("/api/integrations/cobranca/connection/signup/complete", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function desconectarWhatsappIntegracao() {
  return request<{ success: boolean }>("/api/integrations/cobranca/connection/disconnect", {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function enviarMensagensIntegracaoWhatsapp(
  items: Array<{
    externalId: string;
    phone: string;
    templateName: string;
    languageCode: string;
    components?: Record<string, unknown>[];
  }>,
) {
  return request<{ results: WhatsappAssistantSendResult[] }>("/api/integrations/cobranca/messages", {
    method: "POST",
    body: JSON.stringify({ items }),
  });
}
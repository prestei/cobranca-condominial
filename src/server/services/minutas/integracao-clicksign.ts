import "server-only";

import { getAppSetting, setAppSetting } from "@/lib/db/repositories/app-setting-repository";
import { permissionsForUserId } from "@/lib/db/repositories/identity-repository";
import { temPermissao } from "@/lib/permissions/check";
import { MinutaServiceError } from "@/lib/minutas/service-listar";
import {
  normalizarAccessTokenClicksign,
  testarAutenticacaoClicksign,
} from "@/lib/minutas/clicksign-http";
import type {
  ClicksignAmbiente,
  IntegracaoClicksignErroCodigo,
  IntegracaoClicksignStatus,
} from "@/shared/types/clicksign-integracao";

export const CHAVE_APP_SETTING_INTEGRACAO_CLICKSIGN = "minutas_integracao_clicksign";

export type { ClicksignAmbiente, IntegracaoClicksignStatus } from "@/shared/types/clicksign-integracao";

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
};

function parseArmazenado(valor: unknown): IntegracaoClicksignArmazenada | null {
  if (!valor || typeof valor !== "object") return null;
  const record = valor as Record<string, unknown>;
  const accessToken =
    typeof record.accessToken === "string" ? normalizarAccessTokenClicksign(record.accessToken) : "";
  const ambiente = record.ambiente === "producao" || record.ambiente === "sandbox" ? record.ambiente : null;
  if (!accessToken || !ambiente) return null;
  return { accessToken, ambiente };
}

async function detalheErroJsonApiClicksign(response: Response): Promise<string | null> {
  try {
    const json = (await response.json()) as { errors?: Array<{ detail?: string; title?: string }> };
    const primeiro = json.errors?.[0];
    const texto = typeof primeiro?.detail === "string" ? primeiro.detail.trim() : "";
    if (texto) return texto;
    const titulo = typeof primeiro?.title === "string" ? primeiro.title.trim() : "";
    return titulo || null;
  } catch {
    return null;
  }
}

export function mascararTokenClicksign(token: string): string {
  const limpo = token.trim();
  if (limpo.length <= 8) return "••••••••";
  return `••••••••${limpo.slice(-4)}`;
}

async function lerArmazenado(): Promise<IntegracaoClicksignArmazenada | null> {
  const valor = await getAppSetting<unknown>(CHAVE_APP_SETTING_INTEGRACAO_CLICKSIGN);
  return parseArmazenado(valor);
}

async function assertPermissao(userId: number, acao: "ler" | "editar") {
  const perm = await permissionsForUserId(userId);
  const modulo = acao === "ler" ? "ler" : "editar";
  if (!temPermissao(perm, "minutas", modulo)) {
    throw new MinutaServiceError(
      acao === "ler" ? "Sem permissão para consultar a integração." : "Sem permissão para configurar a integração.",
      403,
    );
  }
}

export async function obterStatusIntegracaoClicksign(userId: number): Promise<IntegracaoClicksignStatus> {
  await assertPermissao(userId, "ler");
  const armazenado = await lerArmazenado();
  if (!armazenado) {
    return { conectado: false, ambiente: null, tokenMascarado: null };
  }
  return {
    conectado: true,
    ambiente: armazenado.ambiente,
    tokenMascarado: mascararTokenClicksign(armazenado.accessToken),
  };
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
      const ambienteDica =
        ambiente === "sandbox"
          ? " Este token parece ser de Produção — selecione o ambiente Produção ou gere um token no Sandbox."
          : " Se o token foi criado no Sandbox, selecione o ambiente Sandbox.";
      throw new IntegracaoClicksignError(
        `Access token inválido para o ambiente ${ambiente === "sandbox" ? "Sandbox" : "Produção"}. Cole só o UUID (sem o prefixo Bearer).${ambienteDica}`,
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
          `Não foi possível validar o token na Clicksign (HTTP ${response.status}). Confira o ambiente e tente novamente.`,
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
};

export async function salvarIntegracaoClicksign(
  userId: number,
  input: SalvarIntegracaoClicksignInput,
): Promise<IntegracaoClicksignStatus> {
  await assertPermissao(userId, "editar");

  const ambiente = input.ambiente === "producao" ? "producao" : "sandbox";
  const atual = await lerArmazenado();
  const tokenNovo =
    typeof input.accessToken === "string" ? normalizarAccessTokenClicksign(input.accessToken) : "";
  const accessToken = tokenNovo || atual?.accessToken || "";

  if (!accessToken) {
    throw new IntegracaoClicksignError("Informe o access token da Clicksign.", 400, "token_ausente");
  }

  const validar = input.validar !== false;
  if (validar) {
    await validarAccessTokenClicksign(ambiente, accessToken);
  }

  await setAppSetting(CHAVE_APP_SETTING_INTEGRACAO_CLICKSIGN, {
    accessToken,
    ambiente,
  });

  return {
    conectado: true,
    ambiente,
    tokenMascarado: mascararTokenClicksign(accessToken),
  };
}

export async function removerIntegracaoClicksign(userId: number): Promise<IntegracaoClicksignStatus> {
  await assertPermissao(userId, "editar");
  await setAppSetting(CHAVE_APP_SETTING_INTEGRACAO_CLICKSIGN, {
    accessToken: "",
    ambiente: null,
  });
  return { conectado: false, ambiente: null, tokenMascarado: null };
}

/** Uso interno futuro (envio de minutas para assinatura). */
export async function obterAccessTokenClicksignInterno(): Promise<IntegracaoClicksignArmazenada | null> {
  return lerArmazenado();
}
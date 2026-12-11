import "server-only";

import {
  concluirCadastroWhatsappIntegracao,
  consultarConexaoIntegracaoWhatsapp,
  consultarSaudeIntegracaoWhatsapp,
  desconectarWhatsappIntegracao,
  enviarMensagensIntegracaoWhatsapp,
  iniciarCadastroWhatsappIntegracao,
  integracaoWhatsappAssistenteConfigurada,
  listarTemplatesIntegracaoWhatsapp,
  obterConfigCadastroMetaAssistente,
  solicitarAprovacaoTemplateIntegracaoWhatsapp,
  salvarProgressoCadastroWhatsappIntegracao,
} from "./cliente-assistente";

type MessageItem = {
  externalId: string;
  phone: string;
  templateName: string;
  languageCode?: string;
  components?: Record<string, unknown>[];
};

function parseMessageItems(raw: unknown): MessageItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry) => {
      if (!entry || typeof entry !== "object") return null;
      const row = entry as Record<string, unknown>;
      return {
        externalId: String(row.externalId ?? row.external_id ?? ""),
        phone: String(row.phone ?? ""),
        templateName: String(row.templateName ?? row.template_name ?? ""),
        languageCode:
          row.languageCode != null
            ? String(row.languageCode)
            : row.language_code != null
              ? String(row.language_code)
              : undefined,
        components: Array.isArray(row.components)
          ? (row.components as Record<string, unknown>[])
          : undefined,
      };
    })
    .filter(Boolean) as MessageItem[];
}

function respostaErroUpstream(error: unknown, fallback: string): Response {
  const message = error instanceof Error ? error.message : fallback;
  const lower = message.toLowerCase();
  if (lower.includes("desconectado") || message.includes("whatsapp_official_disconnected")) {
    return Response.json({ error: "whatsapp_official_disconnected", message }, { status: 409 });
  }
  if (message === "integracao_whatsapp_nao_configurada") {
    return Response.json(
      {
        error: "integration_not_configured",
        message: "Configure WHATSAPP_ASSISTANT_API_URL e WHATSAPP_ASSISTANT_INTEGRATION_SECRET.",
      },
      { status: 503 },
    );
  }
  const status = lower.includes("não autorizado") || lower.includes("nao autorizado") ? 401 : 502;
  return Response.json({ error: "upstream_failed", message }, { status });
}

export async function despacharWorkerWhatsappExterno(
  method: string,
  pathSegments: string[],
  body: unknown,
): Promise<Response> {
  if (!integracaoWhatsappAssistenteConfigurada()) {
    return Response.json(
      {
        error: "integration_not_configured",
        message: "Worker externo: assistente não configurado no servidor.",
      },
      { status: 503 },
    );
  }

  const path = pathSegments.join("/");

  try {
    switch (`${method.toUpperCase()} ${path}`) {
      case "GET signup-config":
        return Response.json(await obterConfigCadastroMetaAssistente());
      case "GET health":
        return Response.json(await consultarSaudeIntegracaoWhatsapp());
      case "GET connection":
        return Response.json(await consultarConexaoIntegracaoWhatsapp());
      case "GET templates":
        return Response.json(await listarTemplatesIntegracaoWhatsapp());
      case "POST templates": {
        const row = (body ?? {}) as Record<string, unknown>;
        const texto = typeof row.body === "string" ? row.body.trim() : "";
        const name = typeof row.name === "string" ? row.name.trim() : "";
        if (!texto || !name) {
          return Response.json(
            { error: "missing_fields", message: "Informe name e body do template." },
            { status: 400 },
          );
        }
        return Response.json(
          await solicitarAprovacaoTemplateIntegracaoWhatsapp({
            name,
            body: texto,
            language: typeof row.language === "string" ? row.language : undefined,
            category: typeof row.category === "string" ? row.category : undefined,
          }),
        );
      }
      case "POST connection/signup/start":
        return Response.json(await iniciarCadastroWhatsappIntegracao());
      case "POST connection/disconnect": {
        const row = (body ?? {}) as Record<string, unknown>;
        const connectionId =
          typeof row.connection_id === "string" ? row.connection_id.trim() : undefined;
        return Response.json(await desconectarWhatsappIntegracao(connectionId || undefined));
      }
      case "POST connection/signup/progress": {
        const row = (body ?? {}) as Record<string, unknown>;
        const wabaId = typeof row.waba_id === "string" ? row.waba_id.trim() : "";
        const phoneId = typeof row.phone_number_id === "string" ? row.phone_number_id.trim() : "";
        if (!wabaId && !phoneId) {
          return Response.json(
            { error: "missing_ids", message: "Informe waba_id ou phone_number_id." },
            { status: 400 },
          );
        }
        return Response.json(
          await salvarProgressoCadastroWhatsappIntegracao({
            waba_id: wabaId || undefined,
            phone_number_id: phoneId || undefined,
            coexistence: row.coexistence === true,
          }),
        );
      }
      case "POST connection/signup/complete": {
        const row = (body ?? {}) as Record<string, unknown>;
        const code = typeof row.code === "string" ? row.code.trim() : "";
        if (!code) {
          return Response.json(
            { error: "missing_code", message: "Código OAuth ausente." },
            { status: 400 },
          );
        }
        return Response.json(
          await concluirCadastroWhatsappIntegracao({
            code,
            waba_id: typeof row.waba_id === "string" ? row.waba_id : undefined,
            phone_number_id: typeof row.phone_number_id === "string" ? row.phone_number_id : undefined,
            coexistence: row.coexistence === true,
          }),
        );
      }
      case "POST messages": {
        const row = (body ?? {}) as { items?: unknown; connection_id?: unknown };
        const items = parseMessageItems(row.items);
        if (items.length === 0) {
          return Response.json(
            { error: "empty_batch", message: "Informe ao menos um item." },
            { status: 400 },
          );
        }
        const payload = items.map((item) => ({
          externalId: item.externalId,
          phone: item.phone,
          templateName: item.templateName,
          languageCode: item.languageCode ?? "pt_BR",
          components: item.components,
        }));
        const connectionId =
          typeof row.connection_id === "string" ? row.connection_id.trim() : undefined;
        const result = await enviarMensagensIntegracaoWhatsapp(payload, {
          connectionId: connectionId || undefined,
        });
        return Response.json(result);
      }
      default:
        return Response.json({ error: "not_found", message: "Rota de integração não encontrada." }, { status: 404 });
    }
  } catch (error) {
    return respostaErroUpstream(error, "Falha ao comunicar com o worker WhatsApp do assistente.");
  }
}
import { readFileSync } from "node:fs";
import { join } from "node:path";

type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

type OpenRouterChoice = {
  message?: { content?: string };
};

type OpenRouterResponse = {
  choices?: OpenRouterChoice[];
  error?: { message?: string };
};

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const DEFAULT_MODEL = "google/gemini-2.5-flash-lite";

let dotEnvHydrated = false;

/**
 * Next.js não sobrescreve `process.env` já definido — inclusive string vazia.
 * Se a chave veio vazia no ambiente do processo (ex.: reload do `.env` após editar),
 * lemos o `.env` uma vez e hidratamos só as vars OpenRouter ainda vazias.
 */
function hydrateOpenRouterEnvFromDotEnv(): void {
  if (dotEnvHydrated) return;
  dotEnvHydrated = true;

  const current = process.env.OPENROUTER_API_KEY?.trim();
  if (current && current.length > 8) return;

  try {
    const raw = readFileSync(join(process.cwd(), ".env"), "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      if (key !== "OPENROUTER_API_KEY" && key !== "OPENROUTER_MODEL") {
        continue;
      }
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      const existing = process.env[key]?.trim();
      if (!existing) {
        process.env[key] = value;
      }
    }
  } catch {
    // Sem .env legível — segue só com process.env.
  }
}

function resolveOpenRouterApiKey(): string | undefined {
  hydrateOpenRouterEnvFromDotEnv();
  const key = process.env.OPENROUTER_API_KEY?.trim();
  return key && key.length > 8 ? key : undefined;
}

/** Modelos com sufixo de busca na web (:online etc.) não são permitidos no assistente interno. */
export function resolveAssistenteModel(raw: string | undefined): string {
  const trimmed = raw?.trim() || DEFAULT_MODEL;
  const semPlugins = trimmed.replace(/:online$/i, "").replace(/:web$/i, "");
  return semPlugins || DEFAULT_MODEL;
}

export function openRouterConfigured(): boolean {
  return Boolean(resolveOpenRouterApiKey());
}

type ChatCompletionOpcoes = {
  maxTokens?: number;
  temperature?: number;
  /** Substitui `OPENROUTER_MODEL` nesta chamada. */
  model?: string;
};

export async function chatCompletion(messages: ChatMessage[], opcoes?: ChatCompletionOpcoes): Promise<string> {
  const apiKey = resolveOpenRouterApiKey();
  if (!apiKey) {
    throw new Error("OPENROUTER_NOT_CONFIGURED");
  }

  const model = opcoes?.model
    ? resolveAssistenteModel(opcoes.model)
    : resolveAssistenteModel(process.env.OPENROUTER_MODEL);

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
    "X-Title": "Cobrança Condominial",
  };

  const response = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model,
      messages,
      temperature: opcoes?.temperature ?? 0.25,
      max_tokens: opcoes?.maxTokens ?? 1200,
    }),
  });

  const data = (await response.json()) as OpenRouterResponse;
  if (!response.ok) {
    const msg = data.error?.message ?? `OpenRouter respondeu com status ${response.status}.`;
    throw new Error(msg);
  }

  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) {
    throw new Error("Resposta vazia do assistente.");
  }
  return text;
}

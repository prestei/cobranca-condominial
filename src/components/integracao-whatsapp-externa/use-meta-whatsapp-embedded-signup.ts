"use client";

import { useCallback, useEffect, useRef } from "react";
import type { MetaFbLoginResponse } from "@/shared/types/meta-sdk";

const API_CONEXAO = "/api/integracao-whatsapp-externa/conexao";

type MetaPublicConfig = {
  configurado: boolean;
  appId: string;
  configId: string;
  graphVersion: string;
  signupExtras: Record<string, unknown>;
};

type EmbeddedSignupSession = {
  wabaId?: string;
  phoneNumberId?: string;
  coexistence?: boolean;
};

function isFacebookOrigin(origin: string): boolean {
  try {
    const { hostname } = new URL(origin);
    return hostname === "facebook.com" || hostname.endsWith(".facebook.com");
  } catch {
    return false;
  }
}

function firstId(value: unknown): string | undefined {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed || undefined;
  }
  if (!Array.isArray(value)) return undefined;
  for (const item of value) {
    if (typeof item === "string") {
      const trimmed = item.trim();
      if (trimmed) return trimmed;
    }
    if (item && typeof item === "object") {
      const id = (item as { id?: unknown }).id;
      if (typeof id === "string" && id.trim()) return id.trim();
    }
  }
  return undefined;
}

function isFinishEvent(event: string | undefined): boolean {
  if (!event) return false;
  return event === "FINISH" || event.startsWith("FINISH_");
}

/**
 * Meta session info v3: `waba_id` / `phone_number_id`.
 * v5 (Business App): `messaging_account_ids[]` + `is_on_biz_app`; FINISH pode vir só com conta.
 */
function parseEmbeddedSignupMessage(raw: unknown): EmbeddedSignupSession | null {
  if (!raw || typeof raw !== "object") return null;
  const payload = raw as {
    type?: string;
    event?: string;
    data?: Record<string, unknown>;
  };
  if (payload.type !== "WA_EMBEDDED_SIGNUP") return null;
  if (payload.event === "CANCEL" || payload.event === "ERROR") return null;

  const data = payload.data ?? {};
  const wabaId =
    firstId(data.waba_id) ?? firstId(data.messaging_account_ids) ?? firstId(data.waba_ids);
  const phoneNumberId = firstId(data.phone_number_id);
  if (!wabaId && !phoneNumberId) return null;
  if (payload.event && !isFinishEvent(payload.event) && !wabaId) return null;

  return {
    wabaId,
    phoneNumberId,
    coexistence:
      payload.event === "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING" || data.is_on_biz_app === true,
  };
}

function mensagemErroConcluir(data: { error?: string; message?: string }): string {
  const message = typeof data.message === "string" ? data.message.trim() : "";
  if (message) return message;
  return data.error ?? "Falha ao concluir cadastro.";
}

function erroConcluirRetentavel(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    message === "missing_phone_number_id" ||
    lower.includes("obter o número") ||
    lower.includes("obter o numero")
  );
}

type StatusConexaoWhatsapp = {
  conexao: {
    connected: boolean;
    waba_id: string | null;
    conexoes?: Array<{ id: string; connected?: boolean }>;
  } | null;
};

async function fetchConexao(): Promise<StatusConexaoWhatsapp> {
  const response = await fetch(API_CONEXAO, { credentials: "same-origin" });
  if (!response.ok) throw new Error("Não foi possível ler o status da conexão.");
  return response.json() as Promise<StatusConexaoWhatsapp>;
}

function idsContasConectadas(status: StatusConexaoWhatsapp): Set<string> {
  const lista = status.conexao?.conexoes;
  if (Array.isArray(lista) && lista.length > 0) {
    return new Set(
      lista
        .filter((conta) => conta.connected !== false && Boolean(conta.id?.trim()))
        .map((conta) => conta.id.trim()),
    );
  }
  if (status.conexao?.connected) return new Set(["legacy"]);
  return new Set();
}

function incluiuNovaContaConectada(status: StatusConexaoWhatsapp, baseline: Set<string>): boolean {
  const atuais = idsContasConectadas(status);
  if (baseline.size === 0 && atuais.size > 0) return true;
  for (const id of atuais) {
    if (!baseline.has(id)) return true;
  }
  return false;
}

function waitForFbSdk(timeoutMs = 15000): Promise<NonNullable<Window["FB"]>> {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = () => {
      if (window.FB) {
        resolve(window.FB);
        return;
      }
      if (Date.now() - started > timeoutMs) {
        reject(new Error("O SDK do Facebook não carregou. Recarregue a página e tente novamente."));
        return;
      }
      window.setTimeout(tick, 50);
    };
    tick();
  });
}

type Options = {
  meta: MetaPublicConfig | null;
  onComplete?: () => void;
};

/** Cadastro incorporado Meta — persiste conexão via assistente (API externa, sem login no app do assistente). */
export function useMetaWhatsappEmbeddedSignup({ meta, onComplete }: Options) {
  const sessionRef = useRef<EmbeddedSignupSession>({});
  const pendingCodeRef = useRef<string | null>(null);
  const completingRef = useRef(false);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const tryCompleteSignup = useCallback(async (options?: { allowWithoutWaba?: boolean }) => {
    if (completingRef.current) return false;

    const code = pendingCodeRef.current?.trim();
    const wabaId = sessionRef.current.wabaId?.trim();
    if (!code) return false;
    if (!wabaId && !options?.allowWithoutWaba) return false;

    completingRef.current = true;
    try {
      const response = await fetch(`${API_CONEXAO}/concluir`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          ...(wabaId ? { waba_id: wabaId } : {}),
          phone_number_id: sessionRef.current.phoneNumberId,
          coexistence: sessionRef.current.coexistence === true,
        }),
      });
      const data = (await response.json()) as { error?: string; message?: string };
      if (!response.ok) {
        const message = mensagemErroConcluir(data);
        const err = new Error(message) as Error & { retryable?: boolean; code?: string };
        err.code = typeof data.error === "string" ? data.error : undefined;
        err.retryable = erroConcluirRetentavel(data.error ?? "") || erroConcluirRetentavel(message);
        throw err;
      }

      pendingCodeRef.current = null;
      sessionRef.current = {};
      onCompleteRef.current?.();
      return true;
    } catch (err) {
      const retryable = Boolean((err as { retryable?: boolean })?.retryable);
      if (!retryable) {
        pendingCodeRef.current = null;
      }
      throw err;
    } finally {
      completingRef.current = false;
    }
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!isFacebookOrigin(event.origin)) return;

      let parsed: unknown = event.data;
      if (typeof event.data === "string") {
        try {
          parsed = JSON.parse(event.data);
        } catch {
          return;
        }
      }

      const session = parseEmbeddedSignupMessage(parsed);
      if (!session) return;

      sessionRef.current = {
        wabaId: session.wabaId ?? sessionRef.current.wabaId,
        phoneNumberId: session.phoneNumberId ?? sessionRef.current.phoneNumberId,
        coexistence: session.coexistence || sessionRef.current.coexistence,
      };

      void fetch(`${API_CONEXAO}/progresso`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          waba_id: sessionRef.current.wabaId,
          phone_number_id: sessionRef.current.phoneNumberId,
          coexistence: sessionRef.current.coexistence,
        }),
      }).catch(() => undefined);

      void tryCompleteSignup().catch(() => undefined);
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [tryCompleteSignup]);

  const launchWhatsAppSignup = useCallback(async () => {
    if (!meta?.configurado) {
      throw new Error("Cadastro Meta não configurado no assistente WhatsApp.");
    }

    sessionRef.current = {};
    pendingCodeRef.current = null;
    completingRef.current = false;

    let contasAntes = new Set<string>();
    try {
      contasAntes = idsContasConectadas(await fetchConexao());
    } catch {
      contasAntes = new Set();
    }

    const start = await fetch(`${API_CONEXAO}/iniciar`, {
      method: "POST",
      credentials: "same-origin",
    });
    if (!start.ok) {
      const data = (await start.json()) as { error?: string; message?: string };
      if (data.error === "signup_start_failed") {
        throw new Error("Não foi possível iniciar o cadastro. Atualize a página e tente de novo.");
      }
      throw new Error(data.message ?? data.error ?? "Não foi possível iniciar o cadastro.");
    }

    const FB = await waitForFbSdk();

    return new Promise<void>((resolve, reject) => {
      FB.login(
        (response: MetaFbLoginResponse) => {
          const code = response.authResponse?.code?.trim();
          if (!code) {
            reject(new Error("Cadastro cancelado ou não concluído."));
            return;
          }

          pendingCodeRef.current = code;

          const waitForCompletion = async () => {
            for (let attempt = 0; attempt < 300; attempt += 1) {
              if (!sessionRef.current.wabaId?.trim() && contasAntes.size === 0) {
                try {
                  const status = await fetchConexao();
                  const pendingWaba = status.conexao?.waba_id?.trim();
                  if (pendingWaba) sessionRef.current.wabaId = pendingWaba;
                } catch {
                  /* retry */
                }
              }

              try {
                if (await tryCompleteSignup({ allowWithoutWaba: attempt >= 25 })) return true;
              } catch (error) {
                const retryable = Boolean((error as { retryable?: boolean })?.retryable);
                if (!retryable) {
                  reject(error instanceof Error ? error : new Error("Falha ao concluir cadastro."));
                  return false;
                }
              }

              try {
                const status = await fetchConexao();
                if (incluiuNovaContaConectada(status, contasAntes)) {
                  pendingCodeRef.current = null;
                  sessionRef.current = {};
                  onCompleteRef.current?.();
                  return true;
                }
                if (contasAntes.size === 0 && status.conexao?.connected) {
                  pendingCodeRef.current = null;
                  sessionRef.current = {};
                  onCompleteRef.current?.();
                  return true;
                }
              } catch {
                /* retry */
              }

              await new Promise((r) => window.setTimeout(r, 200));
            }
            return false;
          };

          void waitForCompletion()
            .then((completed) => {
              if (completed) {
                resolve();
                return;
              }
              reject(
                new Error(
                  "Cadastro concluído na Meta, mas faltam os identificadores da conta. Tente conectar novamente.",
                ),
              );
            })
            .catch(reject);
        },
        {
          config_id: meta.configId,
          response_type: "code",
          override_default_response_type: true,
          extras: meta.signupExtras,
        },
      );
    });
  }, [meta, tryCompleteSignup]);

  return { launchWhatsAppSignup };
}

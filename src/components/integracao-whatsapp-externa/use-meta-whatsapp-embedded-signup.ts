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

const FINISH_EVENTS = new Set(["FINISH", "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING"]);

function isFacebookOrigin(origin: string): boolean {
  try {
    const { hostname } = new URL(origin);
    return hostname === "facebook.com" || hostname.endsWith(".facebook.com");
  } catch {
    return false;
  }
}

function parseEmbeddedSignupMessage(raw: unknown): EmbeddedSignupSession | null {
  if (!raw || typeof raw !== "object") return null;
  const payload = raw as {
    type?: string;
    event?: string;
    data?: { waba_id?: string; phone_number_id?: string };
  };
  if (payload.type !== "WA_EMBEDDED_SIGNUP") return null;
  if (payload.event === "CANCEL" || payload.event === "ERROR") return null;

  const wabaId = payload.data?.waba_id?.trim();
  const phoneNumberId = payload.data?.phone_number_id?.trim();
  if (!wabaId && !phoneNumberId) return null;
  if (payload.event && !FINISH_EVENTS.has(payload.event) && !wabaId) return null;

  return {
    wabaId,
    phoneNumberId,
    coexistence: payload.event === "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING",
  };
}

async function fetchConexao() {
  const response = await fetch(API_CONEXAO, { credentials: "same-origin" });
  if (!response.ok) throw new Error("Não foi possível ler o status da conexão.");
  return response.json() as Promise<{
    conexao: { connected: boolean; waba_id: string | null } | null;
  }>;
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

  const tryCompleteSignup = useCallback(async () => {
    if (completingRef.current) return false;

    const code = pendingCodeRef.current?.trim();
    const wabaId = sessionRef.current.wabaId?.trim();
    if (!code || !wabaId) return false;

    completingRef.current = true;
    try {
      const response = await fetch(`${API_CONEXAO}/concluir`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          waba_id: wabaId,
          phone_number_id: sessionRef.current.phoneNumberId,
          coexistence: sessionRef.current.coexistence === true,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Falha ao concluir cadastro.");

      pendingCodeRef.current = null;
      sessionRef.current = {};
      onCompleteRef.current?.();
      return true;
    } catch (err) {
      pendingCodeRef.current = null;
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

      void tryCompleteSignup();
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
              if (!sessionRef.current.wabaId?.trim()) {
                try {
                  const status = await fetchConexao();
                  const pendingWaba = status.conexao?.waba_id?.trim();
                  if (pendingWaba) sessionRef.current.wabaId = pendingWaba;
                } catch {
                  /* retry */
                }
              }

              try {
                if (await tryCompleteSignup()) return true;
              } catch (error) {
                reject(error instanceof Error ? error : new Error("Falha ao concluir cadastro."));
                return false;
              }

              try {
                const status = await fetchConexao();
                if (status.conexao?.connected) {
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
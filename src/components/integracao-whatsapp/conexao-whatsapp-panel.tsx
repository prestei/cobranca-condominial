"use client";

import { useCallback, useEffect, useState } from "react";
import Script from "next/script";
import { Link2, Link2Off, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useMetaWhatsappEmbeddedSignup } from "@/hooks/use-meta-whatsapp-embedded-signup";

type ConexaoPayload = {
  integracaoBackendConfigurada: boolean;
  meta: {
    configurado: boolean;
    appId: string;
    configId: string;
    graphVersion: string;
    coexistenceEnabled: boolean;
    signupExtras: Record<string, unknown>;
  };
  conexao: {
    connected: boolean;
    status: string;
    display_phone: string | null;
    verified_name: string | null;
  } | null;
};

type Props = {
  podeEditar: boolean;
  onConexaoAlterada?: () => void;
};

export function ConexaoWhatsappPanel({ podeEditar, onConexaoAlterada }: Props) {
  const { toast } = useToast();
  const [carregando, setCarregando] = useState(true);
  const [payload, setPayload] = useState<ConexaoPayload | null>(null);
  const [conectando, setConectando] = useState(false);
  const [sdkPronto, setSdkPronto] = useState(false);

  const recarregar = useCallback(async () => {
    setCarregando(true);
    try {
      const response = await fetch("/api/integracao-whatsapp/conexao", { credentials: "same-origin" });
      if (response.ok) {
        setPayload((await response.json()) as ConexaoPayload);
      }
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  useEffect(() => {
    if (window.FB) setSdkPronto(true);
  }, []);

  const { launchWhatsAppSignup } = useMetaWhatsappEmbeddedSignup({
    meta: payload?.meta ?? null,
    onComplete: () => {
      void recarregar();
      onConexaoAlterada?.();
    },
  });

  async function conectar() {
    setConectando(true);
    try {
      await launchWhatsAppSignup();
      toast({ variant: "success", title: "WhatsApp conectado" });
      await recarregar();
      onConexaoAlterada?.();
    } catch (error) {
      toast({
        variant: "error",
        title: "Conexão WhatsApp",
        description: error instanceof Error ? error.message : "Não foi possível conectar.",
      });
    } finally {
      setConectando(false);
    }
  }

  async function desconectar() {
    setConectando(true);
    try {
      const response = await fetch("/api/integracao-whatsapp/conexao/desconectar", {
        method: "POST",
        credentials: "same-origin",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Falha ao desconectar.");
      toast({ variant: "success", title: "WhatsApp desconectado" });
      await recarregar();
      onConexaoAlterada?.();
    } catch (error) {
      toast({
        variant: "error",
        title: "Desconectar",
        description: error instanceof Error ? error.message : "Não foi possível desconectar.",
      });
    } finally {
      setConectando(false);
    }
  }

  const conexao = payload?.conexao;
  const conectado = conexao?.connected === true;

  return (
    <section className="rounded-xl border border-border-subtle bg-surface-card p-md shadow-card md:p-lg">
      {payload?.meta.configurado ? (
        <Script
          id="facebook-jssdk"
          src="https://connect.facebook.net/en_US/sdk.js"
          strategy="lazyOnload"
          onLoad={() => {
            const appId = payload.meta.appId;
            const version = payload.meta.graphVersion;
            window.fbAsyncInit = function fbAsyncInit() {
              window.FB?.init({
                appId,
                autoLogAppEvents: true,
                xfbml: true,
                version,
              });
              setSdkPronto(true);
            };
            if (window.FB) {
              window.fbAsyncInit?.();
            }
          }}
        />
      ) : null}

      <div className="flex flex-wrap items-start justify-between gap-md">
        <div>
          <h2 className="text-title-sm font-semibold text-on-surface">Conexão WhatsApp oficial</h2>
          <p className="mt-xs text-body-sm text-on-surface-variant">
            Cadastro incorporado Meta (Cloud API). A conexão fica no assistente e é usada nos disparos.
          </p>
        </div>
        {conectado ? (
          <Badge variant="success">Conectado</Badge>
        ) : (
          <Badge variant="secondary">{conexao?.status ?? (carregando ? "…" : "Desconectado")}</Badge>
        )}
      </div>

      {!payload?.integracaoBackendConfigurada ? (
        <p className="mt-md text-body-sm text-on-surface-variant">
          Configure `WHATSAPP_ASSISTANT_API_URL` e `WHATSAPP_ASSISTANT_INTEGRATION_SECRET` no servidor.
        </p>
      ) : null}

      {payload?.integracaoBackendConfigurada && !payload.meta.configurado ? (
        <p className="mt-md text-body-sm text-on-surface-variant">
          Configure `NEXT_PUBLIC_META_APP_ID` e `NEXT_PUBLIC_META_EMBEDDED_CONFIG_ID` para habilitar o botão Conectar.
        </p>
      ) : null}

      {conexao ? (
        <p className="mt-md text-body-sm text-on-surface">
          {conexao.verified_name ? `${conexao.verified_name} · ` : ""}
          {conexao.display_phone ?? "Número não exibido"}
        </p>
      ) : null}

      {podeEditar && payload?.integracaoBackendConfigurada && payload.meta.configurado ? (
        <div className="mt-md flex flex-wrap gap-sm">
          {!conectado ? (
            <Button
              type="button"
              onClick={() => void conectar()}
              disabled={conectando || !sdkPronto}
            >
              {conectando ? <Loader2 className="size-4 animate-spin" /> : <Link2 className="size-4" />}
              Conectar WhatsApp
            </Button>
          ) : (
            <Button type="button" variant="outline" onClick={() => void desconectar()} disabled={conectando}>
              {conectando ? <Loader2 className="size-4 animate-spin" /> : <Link2Off className="size-4" />}
              Desconectar
            </Button>
          )}
          <Button type="button" variant="ghost" onClick={() => void recarregar()} disabled={carregando}>
            Atualizar status
          </Button>
        </div>
      ) : null}
    </section>
  );
}
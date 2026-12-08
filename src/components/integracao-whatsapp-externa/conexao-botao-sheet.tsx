"use client";

import { useCallback, useEffect, useState } from "react";
import Script from "next/script";
import { Link2, Link2Off, Loader2, MessageCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetHeaderIcon,
  SheetHeaderLead,
  SheetHeaderText,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { formatarTelefone } from "@/lib/telefone";
import { useMetaWhatsappEmbeddedSignup } from "@/components/integracao-whatsapp-externa/use-meta-whatsapp-embedded-signup";

const API_CONEXAO = "/api/integracao-whatsapp-externa/conexao";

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

export function ConexaoWhatsappExternaBotaoSheet({ podeEditar, onConexaoAlterada }: Props) {
  const { toast } = useToast();
  const [sheetAberto, setSheetAberto] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [payload, setPayload] = useState<ConexaoPayload | null>(null);
  const [conectando, setConectando] = useState(false);
  const [sdkPronto, setSdkPronto] = useState(false);

  const recarregar = useCallback(async () => {
    setCarregando(true);
    try {
      const response = await fetch(API_CONEXAO, { credentials: "same-origin" });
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
      const response = await fetch(`${API_CONEXAO}/desconectar`, {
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
  const telefoneFormatado = conexao?.display_phone ? formatarTelefone(conexao.display_phone) : "—";
  const motivoConectarDesabilitado = !podeEditar
    ? "Seu cargo não inclui permissão para alterar a conexão."
    : payload?.integracaoBackendConfigurada !== true
      ? "Configure o assistente WhatsApp no servidor."
      : payload?.meta?.configurado !== true
        ? "Configure META_APP_ID e META_EMBEDDED_CONFIG_ID no servidor do assistente WhatsApp."
        : !sdkPronto
          ? "Aguarde o carregamento do cadastro Meta."
          : null;
  const conectarAtivo = motivoConectarDesabilitado === null && !conectado;

  return (
    <>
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

      <Button type="button" variant="outline" size="md" onClick={() => setSheetAberto(true)}>
        <Link2 className="size-4" />
        Conexão
        {conectado ? (
          <Badge variant="success" className="ml-xs">
            Conectado
          </Badge>
        ) : null}
      </Button>

      <Sheet open={sheetAberto} onOpenChange={setSheetAberto}>
        <SheetContent aria-labelledby="conexao-whatsapp-titulo">
          <SheetHeader>
            <SheetHeaderLead>
              <SheetHeaderIcon>
                <Icon icon={MessageCircle} size="md" />
              </SheetHeaderIcon>
              <SheetHeaderText>
                <SheetTitle id="conexao-whatsapp-titulo">Conexão WhatsApp</SheetTitle>
                <SheetDescription>
                  WhatsApp oficial para avisos automáticos de cobrança.
                </SheetDescription>
              </SheetHeaderText>
            </SheetHeaderLead>
            <SheetClose />
          </SheetHeader>
          <SheetBody className="flex flex-col gap-md">
            {!payload?.integracaoBackendConfigurada ? (
              <p className="text-body-sm text-on-surface-variant">
                Configure `WHATSAPP_ASSISTANT_API_URL` e `WHATSAPP_ASSISTANT_INTEGRATION_SECRET` no cobrança.
              </p>
            ) : null}

            {payload?.integracaoBackendConfigurada && !payload.meta.configurado ? (
              <p className="text-body-sm text-on-surface-variant">
                Configure as credenciais Meta no servidor do assistente WhatsApp (integração externa).
              </p>
            ) : null}

            <Table aria-label="Contas WhatsApp conectadas">
              <TableHeader>
                <TableRow>
                  <TableHead>Nome verificado</TableHead>
                  <TableHead>Número</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {carregando ? (
                  <TableRow>
                    <TableCell colSpan={3} className="text-on-surface-variant">
                      Carregando…
                    </TableCell>
                  </TableRow>
                ) : conectado && conexao ? (
                  <TableRow>
                    <TableCell>{conexao.verified_name ?? "—"}</TableCell>
                    <TableCell>{telefoneFormatado}</TableCell>
                    <TableCell>
                      <Badge variant="success">Conectado</Badge>
                    </TableCell>
                  </TableRow>
                ) : (
                  <TableEmpty colSpan={3}>Nenhuma conta WhatsApp conectada.</TableEmpty>
                )}
              </TableBody>
            </Table>
          </SheetBody>
          <SheetFooter className="flex-col items-stretch gap-sm sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" onClick={() => void recarregar()} disabled={carregando}>
              Atualizar
            </Button>
            {conectado ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => void desconectar()}
                disabled={conectando || !podeEditar}
              >
                {conectando ? <Loader2 className="size-4 animate-spin" /> : <Link2Off className="size-4" />}
                Desconectar
              </Button>
            ) : (
              <Button type="button" onClick={() => void conectar()} disabled={conectando || !conectarAtivo}>
                {conectando ? <Loader2 className="size-4 animate-spin" /> : <Link2 className="size-4" />}
                Conectar WhatsApp
              </Button>
            )}
          </SheetFooter>
          {motivoConectarDesabilitado && !conectado ? (
            <p className="border-t border-border-subtle px-md pb-md text-body-sm text-on-surface-variant">
              {motivoConectarDesabilitado}
            </p>
          ) : null}
        </SheetContent>
      </Sheet>
    </>
  );
}
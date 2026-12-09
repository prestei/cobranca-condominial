"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import Script from "next/script";
import { Link2, Link2Off, Loader2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SheetFooter } from "@/components/ui/sheet";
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

type ProviderProps = {
  ativo: boolean;
  podeEditar: boolean;
  onConexaoAlterada?: () => void;
  children: ReactNode;
};

type ConexaoContextValue = {
  carregando: boolean;
  payload: ConexaoPayload | null;
  conectando: boolean;
  conectado: boolean;
  conexao: ConexaoPayload["conexao"];
  telefoneFormatado: string;
  motivoConectarDesabilitado: string | null;
  conectarAtivo: boolean;
  setSdkPronto: (pronto: boolean) => void;
  recarregar: () => Promise<void>;
  conectar: () => Promise<void>;
  desconectar: () => Promise<void>;
};

const ConexaoWhatsappContext = createContext<ConexaoContextValue | null>(null);

function useConexaoWhatsappExterna() {
  const ctx = useContext(ConexaoWhatsappContext);
  if (!ctx) {
    throw new Error("useConexaoWhatsappExterna deve ser usado dentro de ConexaoWhatsappExternaProvider.");
  }
  return ctx;
}

export function ConexaoWhatsappExternaProvider({
  ativo,
  podeEditar,
  onConexaoAlterada,
  children,
}: ProviderProps) {
  const { toast } = useToast();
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
    if (!ativo) return;
    void recarregar();
  }, [ativo, recarregar]);

  useEffect(() => {
    if (ativo && window.FB) setSdkPronto(true);
  }, [ativo]);

  const { launchWhatsAppSignup } = useMetaWhatsappEmbeddedSignup({
    meta: payload?.meta ?? null,
    onComplete: () => {
      void recarregar();
      onConexaoAlterada?.();
    },
  });

  const conectar = useCallback(async () => {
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
  }, [launchWhatsAppSignup, onConexaoAlterada, recarregar, toast]);

  const desconectar = useCallback(async () => {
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
  }, [onConexaoAlterada, recarregar, toast]);

  const conexao = payload?.conexao;
  const conectado = conexao?.connected === true;
  const telefoneFormatado = conexao?.display_phone ? formatarTelefone(conexao.display_phone) : "—";
  const motivoConectarDesabilitado = !podeEditar
    ? "Seu cargo não inclui permissão para alterar a conexão."
    : !carregando && payload && payload.integracaoBackendConfigurada !== true
      ? "Integração indisponível. Peça ao administrador do escritório."
      : !carregando && payload?.meta?.configurado && !sdkPronto && !conectado
        ? "Aguardando o SDK da Meta…"
        : null;
  const conectarAtivo =
    podeEditar &&
    payload?.integracaoBackendConfigurada === true &&
    payload?.meta?.configurado === true &&
    sdkPronto &&
    !conectado;

  const value = useMemo<ConexaoContextValue>(
    () => ({
      carregando,
      payload,
      conectando,
      conectado,
      conexao: conexao ?? null,
      telefoneFormatado,
      motivoConectarDesabilitado,
      conectarAtivo,
      setSdkPronto,
      recarregar,
      conectar,
      desconectar,
    }),
    [
      carregando,
      payload,
      conectando,
      conectado,
      conexao,
      telefoneFormatado,
      motivoConectarDesabilitado,
      conectarAtivo,
      recarregar,
      conectar,
      desconectar,
    ],
  );

  return <ConexaoWhatsappContext.Provider value={value}>{children}</ConexaoWhatsappContext.Provider>;
}

export function ConexaoWhatsappExternaConteudo() {
  const {
    carregando,
    payload,
    conectado,
    conexao,
    telefoneFormatado,
    motivoConectarDesabilitado,
    setSdkPronto,
  } = useConexaoWhatsappExterna();

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-md">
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

      <p className="text-body-sm text-on-surface-variant">
        Conta oficial usada nos avisos automáticos de cobrança por WhatsApp.
      </p>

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

      {motivoConectarDesabilitado && !conectado ? (
        <p className="text-body-sm text-on-surface-variant">{motivoConectarDesabilitado}</p>
      ) : null}
    </div>
  );
}

type RodapeProps = {
  onFechar: () => void;
  podeEditar: boolean;
};

export function ConexaoWhatsappExternaRodape({ onFechar, podeEditar }: RodapeProps) {
  const { carregando, conectado, conectando, conectarAtivo, recarregar, conectar, desconectar } =
    useConexaoWhatsappExterna();

  return (
    <SheetFooter>
      <Button type="button" variant="outline" className="gap-sm" onClick={onFechar}>
        <X className="size-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
        Fechar
      </Button>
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
  );
}

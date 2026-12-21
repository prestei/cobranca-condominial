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

export type ContaWhatsappConectada = {
  id: string;
  connected: boolean;
  status: string;
  display_phone: string | null;
  verified_name: string | null;
};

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
    conexoes?: ContaWhatsappConectada[];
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
  contas: ContaWhatsappConectada[];
  podeEditar: boolean;
  motivoConectarDesabilitado: string | null;
  conectarAtivo: boolean;
  setSdkPronto: (pronto: boolean) => void;
  recarregar: () => Promise<void>;
  conectar: () => Promise<void>;
  desconectar: (connectionId: string) => Promise<void>;
  desconectandoId: string | null;
};

const ConexaoWhatsappContext = createContext<ConexaoContextValue | null>(null);

function useConexaoWhatsappExterna() {
  const ctx = useContext(ConexaoWhatsappContext);
  if (!ctx) {
    throw new Error("useConexaoWhatsappExterna deve ser usado dentro de ConexaoWhatsappExternaProvider.");
  }
  return ctx;
}

function normalizarContas(payload: ConexaoPayload | null): ContaWhatsappConectada[] {
  const lista = payload?.conexao?.conexoes;
  if (Array.isArray(lista) && lista.length > 0) {
    return lista.filter((conta) => conta.connected !== false && Boolean(conta.id?.trim()));
  }
  const unica = payload?.conexao;
  if (unica?.connected) {
    return [
      {
        id: "legacy",
        connected: true,
        status: unica.status,
        display_phone: unica.display_phone,
        verified_name: unica.verified_name,
      },
    ];
  }
  return [];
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
  const [desconectandoId, setDesconectandoId] = useState<string | null>(null);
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

  const desconectar = useCallback(
    async (connectionId: string) => {
      setDesconectandoId(connectionId);
      try {
        const response = await fetch(`${API_CONEXAO}/desconectar`, {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            connectionId && connectionId !== "legacy" ? { connection_id: connectionId } : {},
          ),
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
        setDesconectandoId(null);
      }
    },
    [onConexaoAlterada, recarregar, toast],
  );

  const contas = useMemo(() => normalizarContas(payload), [payload]);
  const motivoConectarDesabilitado = !podeEditar
    ? "Seu cargo não inclui permissão para alterar a conexão."
    : !carregando && payload && payload.integracaoBackendConfigurada !== true
      ? "Integração indisponível. Peça ao administrador do escritório."
      : !carregando && payload?.meta?.configurado && !sdkPronto
        ? "Aguardando o SDK da Meta…"
        : null;
  const conectarAtivo =
    podeEditar &&
    payload?.integracaoBackendConfigurada === true &&
    payload?.meta?.configurado === true &&
    sdkPronto;

  const value = useMemo<ConexaoContextValue>(
    () => ({
      carregando,
      payload,
      conectando,
      contas,
      podeEditar,
      motivoConectarDesabilitado,
      conectarAtivo,
      setSdkPronto,
      recarregar,
      conectar,
      desconectar,
      desconectandoId,
    }),
    [
      carregando,
      payload,
      conectando,
      contas,
      podeEditar,
      motivoConectarDesabilitado,
      conectarAtivo,
      recarregar,
      conectar,
      desconectar,
      desconectandoId,
    ],
  );

  return <ConexaoWhatsappContext.Provider value={value}>{children}</ConexaoWhatsappContext.Provider>;
}

export function ConexaoWhatsappExternaConteudo() {
  const {
    carregando,
    payload,
    contas,
    conectando,
    podeEditar,
    motivoConectarDesabilitado,
    setSdkPronto,
    desconectar,
    desconectandoId,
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
        Contas oficiais usadas nos avisos automáticos de cobrança por WhatsApp. Cada condomínio ativo escolhe
        qual conexão usar.
      </p>

      <Table aria-label="Contas WhatsApp conectadas">
        <TableHeader>
          <TableRow>
            <TableHead>Nome verificado</TableHead>
            <TableHead>Número</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="w-[8rem]">Ações</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {carregando ? (
            <TableRow>
              <TableCell colSpan={4} className="text-on-surface-variant">
                Carregando…
              </TableCell>
            </TableRow>
          ) : contas.length > 0 ? (
            contas.map((conta) => (
              <TableRow key={conta.id}>
                <TableCell>{conta.verified_name ?? "—"}</TableCell>
                <TableCell>
                  {conta.display_phone ? formatarTelefone(conta.display_phone) : "—"}
                </TableCell>
                <TableCell>
                  <Badge variant="success">Conectado</Badge>
                </TableCell>
                <TableCell>
                  {podeEditar ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={conectando || desconectandoId !== null}
                      onClick={() => void desconectar(conta.id)}
                    >
                      {desconectandoId === conta.id ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Link2Off className="size-4" />
                      )}
                      Desconectar
                    </Button>
                  ) : null}
                </TableCell>
              </TableRow>
            ))
          ) : (
            <TableEmpty colSpan={4}>Nenhuma conta WhatsApp conectada.</TableEmpty>
          )}
        </TableBody>
      </Table>

      {motivoConectarDesabilitado ? (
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
  const { conectando, conectarAtivo, conectar, contas } = useConexaoWhatsappExterna();

  return (
    <SheetFooter>
      <Button type="button" variant="outline" className="gap-sm" onClick={onFechar}>
        <X className="size-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
        Fechar
      </Button>
      <Button
        type="button"
        onClick={() => void conectar()}
        disabled={conectando || !conectarAtivo || !podeEditar}
      >
        {conectando ? <Loader2 className="size-4 animate-spin" /> : <Link2 className="size-4" />}
        {contas.length > 0 ? "Nova conexão" : "Conectar WhatsApp"}
      </Button>
    </SheetFooter>
  );
}

export function useContasWhatsappConectadas() {
  return useConexaoWhatsappExterna().contas;
}

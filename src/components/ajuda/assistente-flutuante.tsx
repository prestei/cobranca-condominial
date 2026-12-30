"use client";

import { Send, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/context/auth-context";
import { useOcultarAoRolarParaBaixo } from "@/hooks/use-ocultar-ao-rolar-para-baixo";
import { captureScreenContext } from "@/lib/ajuda/capture-screen-context";
import { parseAssistantMessageSegments } from "@/lib/ajuda/format-assistant-message";
import type { MensagemHistorico } from "@/lib/ajuda/assistant-prompt";

const ROTAS_SEM_ASSISTENTE = ["/login", "/design-system"];
const LOGO_ASSISTENTE = "/logo-assistente-chat.webp";

type ChatItem = MensagemHistorico & { id: string };

/** Mesma referência visual da logo na sidebar (`object-left`). */
const AVATAR_ASSISTENTE_CLASS =
  "flex size-8 shrink-0 items-center justify-start overflow-hidden rounded-lg bg-surface-card py-1 pl-0.5 pr-1 shadow-sm";

type AvatarAssistenteProps = {
  variant?: "message" | "header";
};

/** Avatar do assistente (marca Daniel Jorge) — mensagens e cabeçalho do painel. */
function AvatarAssistente({ variant = "message" }: AvatarAssistenteProps) {
  const isHeader = variant === "header";
  return (
    <div
      className={
        isHeader
          ? "flex size-11 shrink-0 items-center justify-start overflow-hidden rounded-lg bg-on-primary/10 py-1.5 pl-1 pr-1.5"
          : AVATAR_ASSISTENTE_CLASS
      }
      aria-hidden
    >
      {/* WebP estático em /public — evita `next/image` (larguras < 32 px geram 400 no otimizador). */}
      <img
        src={LOGO_ASSISTENTE}
        alt=""
        width={isHeader ? 34 : 32}
        height={isHeader ? 32 : 32}
        decoding="async"
        className={
          isHeader
            ? "block h-8 w-[34px] object-contain object-left"
            : "block h-6 w-[26px] object-contain object-left"
        }
        aria-hidden
      />
    </div>
  );
}

type LinhaAssistenteProps = {
  children: ReactNode;
  className?: string;
};

/** Linha com coluna fixa de avatar — alinha todas as logos na mesma vertical. */
function LinhaAssistente({ children, className = "" }: LinhaAssistenteProps) {
  return (
    <div className={`flex items-start gap-sm ${className}`}>
      <AvatarAssistente />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

function novaId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function AssistantMessageContent({
  content,
  onNavegar,
}: {
  content: string;
  onNavegar?: () => void;
}) {
  const segmentos = parseAssistantMessageSegments(content);

  return (
    <>
      {segmentos.map((parte, indice) =>
        parte.tipo === "link" ? (
          <Link
            key={`link-${indice}-${parte.href}`}
            href={parte.href}
            className="font-semibold text-primary-container underline decoration-primary-container/40 underline-offset-2 hover:text-brass hover:decoration-brass"
            onClick={() => onNavegar?.()}
          >
            {parte.rotulo}
          </Link>
        ) : (
          <span key={`texto-${indice}`}>{parte.valor}</span>
        ),
      )}
    </>
  );
}

type AssistenteAjudaContextValue = {
  disponivel: boolean;
  aberto: boolean;
  setAberto: (aberto: boolean) => void;
  toggleAssistente: () => void;
};

const AssistenteAjudaContext = createContext<AssistenteAjudaContextValue | null>(null);

/** Abre/fecha o assistente (ex.: botão no header mobile). */
export function useAssistenteAjudaOpcional() {
  return useContext(AssistenteAjudaContext);
}

type AssistenteDialogProps = {
  onFechar: () => void;
  mensagens: ChatItem[];
  listaRef: RefObject<HTMLDivElement | null>;
  enviando: boolean;
  pergunta: string;
  setPergunta: (value: string) => void;
  enviar: () => void;
  className?: string;
  /** Painel compacto no mobile — botão fechar em destaque. */
  variant?: "padrao" | "mobile";
};

function AssistenteDialog({
  onFechar,
  mensagens,
  listaRef,
  enviando,
  pergunta,
  setPergunta,
  enviar,
  className = "",
  variant = "padrao",
}: AssistenteDialogProps) {
  const borda =
    variant === "mobile" ? "border-0" : "border border-border-subtle";

  return (
    <div
      className={`pointer-events-auto flex max-h-[min(70vh,32rem)] w-[min(100dvw-2rem,24rem)] flex-col overflow-hidden rounded-xl bg-surface-card shadow-modal ${borda} ${className}`}
      role="dialog"
      aria-label="Assistente de ajuda"
    >
      <header className="flex items-center gap-sm bg-gradient-to-br from-primary-container to-tertiary-container px-md py-md text-on-primary">
        <AvatarAssistente variant="header" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-xs">
            <p className="text-label-md font-semibold">Assistente</p>
            <Icon icon={Sparkles} size="sm" className="text-brass" aria-hidden />
          </div>
          <p className="text-body-sm text-on-primary/85">
            Dúvidas desta tela, no seu perfil.{" "}
            <Link
              href="/ajuda"
              className="font-medium text-brass underline-offset-2 hover:underline"
              onClick={() => onFechar()}
            >
              Manual
            </Link>
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={
            variant === "mobile"
              ? "size-10 shrink-0 rounded-full border border-on-primary/35 bg-on-primary/15 p-0 text-on-primary hover:bg-on-primary/25 hover:text-on-primary"
              : "shrink-0 text-on-primary hover:bg-on-primary/15 hover:text-on-primary"
          }
          aria-label="Fechar assistente"
          onClick={onFechar}
        >
          <Icon icon={X} size={variant === "mobile" ? "md" : "sm"} />
        </Button>
      </header>

      <div ref={listaRef} className="flex flex-1 flex-col gap-sm overflow-y-auto px-md py-sm">
        {mensagens.length === 0 ? (
          <LinhaAssistente>
            <div className="rounded-lg border border-dashed border-border-subtle bg-surface-subtle px-sm py-sm">
              <p className="text-body-sm text-on-surface-variant">
                Olá! Pergunte sobre esta tela e o manual do sistema.
              </p>
            </div>
          </LinhaAssistente>
        ) : null}
        {mensagens.map((msg) =>
          msg.role === "user" ? (
            <div
              key={msg.id}
              className="ml-lg rounded-lg rounded-br-sm bg-primary-container/12 px-sm py-xs text-body-sm text-on-surface"
            >
              {msg.content}
            </div>
          ) : (
            <LinhaAssistente key={msg.id}>
              <div className="whitespace-pre-wrap rounded-lg rounded-tl-sm border border-border-subtle bg-background px-sm py-xs text-body-sm text-on-surface">
                <AssistantMessageContent content={msg.content} onNavegar={onFechar} />
              </div>
            </LinhaAssistente>
          ),
        )}
        {enviando ? <p className="text-body-sm text-on-surface-variant">Pensando…</p> : null}
      </div>

      <footer className="border-t border-border-subtle p-sm">
        <form
          className="flex flex-col gap-sm"
          onSubmit={(e) => {
            e.preventDefault();
            void enviar();
          }}
        >
          <Textarea
            rows={2}
            value={pergunta}
            onChange={(e) => setPergunta(e.target.value)}
            placeholder="Ex.: O que significa o valor atualizado que aparece aqui?"
            disabled={enviando}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void enviar();
              }
            }}
          />
          <div className="flex flex-wrap items-center justify-end gap-sm">
            {variant === "mobile" ? (
              <Button type="button" variant="surface" size="sm" onClick={onFechar}>
                Fechar
              </Button>
            ) : null}
            <Button type="submit" size="sm" disabled={enviando || !pergunta.trim()}>
              <Icon icon={Send} size="sm" className="mr-xs" />
              Enviar
            </Button>
          </div>
        </form>
      </footer>
    </div>
  );
}

function AssistenteAjudaPortal() {
  const pathname = usePathname() ?? "/";
  const { toast } = useToast();
  const ctx = useAssistenteAjudaOpcional();
  const aberto = ctx?.aberto ?? false;
  const setAberto = ctx?.setAberto ?? (() => undefined);
  const [pergunta, setPergunta] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [mensagens, setMensagens] = useState<ChatItem[]>([]);
  const listaRef = useRef<HTMLDivElement>(null);
  const [portalReady, setPortalReady] = useState(false);
  const recolhidoPorScroll = useOcultarAoRolarParaBaixo(!aberto);

  useEffect(() => {
    setPortalReady(true);
  }, []);

  useEffect(() => {
    if (!aberto) return;
    listaRef.current?.scrollTo({ top: listaRef.current.scrollHeight, behavior: "smooth" });
  }, [mensagens, aberto, enviando]);

  useEffect(() => {
    if (!aberto || typeof window === "undefined") return;
    if (!window.matchMedia("(max-width: 960px)").matches) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [aberto]);

  const fechar = useCallback(() => setAberto(false), [setAberto]);

  const enviar = useCallback(async () => {
    const texto = pergunta.trim();
    if (!texto || enviando) return;

    const userMsg: ChatItem = { id: novaId(), role: "user", content: texto };
    const historico: MensagemHistorico[] = [...mensagens, userMsg].map(({ role, content }) => ({ role, content }));

    setMensagens((prev) => [...prev, userMsg]);
    setPergunta("");
    setEnviando(true);

    try {
      const contextoTela = captureScreenContext();
      const response = await fetch("/api/ajuda/assistente", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pergunta: texto,
          pathname,
          contextoTela,
          historico: historico.slice(0, -1),
        }),
      });

      const data: unknown = await response.json();
      const record = data && typeof data === "object" ? (data as { resposta?: string; error?: string }) : {};
      if (!response.ok) {
        toast({
          variant: "error",
          title: "Assistente",
          description: record.error ?? "Não foi possível obter resposta.",
        });
        return;
      }

      const resposta = typeof record.resposta === "string" ? record.resposta.trim() : "";
      if (!resposta) {
        toast({
          variant: "error",
          title: "Assistente",
          description: "Não recebemos uma resposta. Tente enviar sua pergunta de novo.",
        });
        return;
      }

      setMensagens((prev) => [...prev, { id: novaId(), role: "assistant", content: resposta }]);
    } catch {
      toast({
        variant: "error",
        title: "Assistente",
        description: "Não foi possível enviar sua pergunta. Verifique sua conexão e tente de novo.",
      });
    } finally {
      setEnviando(false);
    }
  }, [pergunta, enviando, mensagens, pathname, toast]);

  if (!portalReady || !ctx) return null;

  const dialogo = (
    <AssistenteDialog
      onFechar={fechar}
      mensagens={mensagens}
      listaRef={listaRef}
      enviando={enviando}
      pergunta={pergunta}
      setPergunta={setPergunta}
      enviar={enviar}
    />
  );

  return createPortal(
    <>
      {aberto ? (
        <div
          data-assistente-ajuda
          className="fixed inset-0 z-[105] min-[961px]:hidden"
          role="presentation"
        >
          <button
            type="button"
            className="absolute inset-0 bg-overlay"
            aria-label="Fechar assistente"
            onClick={fechar}
          />
          <div className="pointer-events-none relative flex h-full min-h-0 items-end justify-center px-md pb-[calc(4.25rem+env(safe-area-inset-bottom,0px)+0.75rem)] pt-20">
            <AssistenteDialog
              variant="mobile"
              onFechar={fechar}
              mensagens={mensagens}
              listaRef={listaRef}
              enviando={enviando}
              pergunta={pergunta}
              setPergunta={setPergunta}
              enviar={enviar}
              className="pointer-events-auto h-[80dvh] max-h-[80dvh] w-full"
            />
          </div>
        </div>
      ) : null}

      <div
        data-assistente-ajuda-fab
        className={`pointer-events-none fixed bottom-[4.25rem] right-0 z-[60] hidden flex-col items-end gap-sm transition-[transform,opacity] duration-300 ease-out min-[961px]:bottom-[3.25rem] min-[961px]:flex ${
          recolhidoPorScroll ? "translate-y-[120%] opacity-0" : "translate-y-0 opacity-100"
        }`}
      >
        {aberto ? dialogo : null}

        <button
          type="button"
          className={`group flex cursor-pointer items-center gap-sm rounded-full border-2 border-on-primary/20 bg-gradient-to-br from-primary-container to-tertiary-container text-on-primary shadow-popover transition-all duration-300 ease-out hover:-translate-y-0.5 hover:shadow-button-hover focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass active:scale-[0.97] ${
            recolhidoPorScroll ? "pointer-events-none" : "pointer-events-auto"
          } ${aberto ? "h-12 w-12 justify-center p-0" : "h-12 min-w-12 pl-3 pr-4"}`}
          aria-expanded={aberto}
          aria-hidden={recolhidoPorScroll}
          aria-label={aberto ? "Fechar assistente" : "Abrir assistente"}
          tabIndex={recolhidoPorScroll ? -1 : 0}
          onClick={() => setAberto(!aberto)}
        >
          {aberto ? (
            <Icon icon={X} size="lg" />
          ) : (
            <>
              <span className="flex size-9 items-center justify-center rounded-full bg-on-primary/15">
                <Icon icon={Sparkles} size="lg" className="text-brass" />
              </span>
              <span className="hidden text-label-md font-semibold min-[480px]:inline">Assistente</span>
            </>
          )}
        </button>
      </div>
    </>,
    document.body,
  );
}

export function AssistenteAjudaProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  const { user, loading } = useAuth();
  const [aberto, setAberto] = useState(false);

  const disponivel = useMemo(() => {
    if (loading || !user) return false;
    return !ROTAS_SEM_ASSISTENTE.some((rota) => pathname === rota || pathname.startsWith(`${rota}/`));
  }, [loading, user, pathname]);

  useEffect(() => {
    setAberto(false);
  }, [pathname]);

  const toggleAssistente = useCallback(() => {
    setAberto((atual) => !atual);
  }, []);

  const valor = useMemo(
    () => ({
      disponivel,
      aberto,
      setAberto,
      toggleAssistente,
    }),
    [aberto, disponivel, toggleAssistente],
  );

  return (
    <AssistenteAjudaContext.Provider value={valor}>
      {children}
      {disponivel ? <AssistenteAjudaPortal /> : null}
    </AssistenteAjudaContext.Provider>
  );
}

/** @deprecated Use `AssistenteAjudaProvider`. */
export function AssistenteFlutuante() {
  return <AssistenteAjudaPortal />;
}

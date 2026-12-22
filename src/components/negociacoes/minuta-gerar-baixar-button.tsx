"use client";

import {
  ChevronDown,
  Download,
  FileText,
  FileType,
  MessageCircle,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Icon } from "@/components/ui/icon";
import { useToast } from "@/components/ui/toast";
import { useCadastros } from "@/context/cadastros-context";
import { nomeCondominio } from "@/data/catalogo";
import { usePermissao } from "@/hooks/use-permissao";
import {
  contatoResponsavelDaUnidade,
  hrefWhatsApp,
  mensagemMinutaWhatsApp,
  numeroWhatsAppPreferido,
} from "@/lib/contato-responsavel";
import { rotuloIdentificacaoUnidade } from "@/shared/lib/fila-helpers";
import { digitosTelefone } from "@/lib/telefone";
import {
  MinutaComplementoSheet,
  type MinutaPendenciasResposta,
} from "@/components/negociacoes/minuta-complemento-sheet";

type FormatoTermo = "docx" | "pdf";
type DestinoMinutaGerada = "download" | "whatsapp";

const opcoesFormatoMinuta: Array<{ id: FormatoTermo; label: string; icon: LucideIcon }> = [
  { id: "docx", label: "DOCX", icon: FileText },
  { id: "pdf", label: "PDF", icon: FileType },
];

type Props = {
  propostaId: number;
  unidadeId: number;
  condominioId: number;
  minutaGoogleDocumentId?: string | null;
  onMinutaDocumentIdChange?: (documentId: string) => void;
  className?: string;
  disabled?: boolean;
  /** Botões exibidos na mesma linha do download (ex.: confirmar etapa). */
  children?: ReactNode;
};

/** Desacelera perto do fim — a geração costuma levar 1–3 min no servidor + Google Docs. */
function progressoGeracaoTermo(elapsedMs: number) {
  return Math.min(92, 92 * (1 - Math.exp(-elapsedMs / 55_000)));
}

function descricaoProgressoGeracaoTermo(pct: number, formato: FormatoTermo) {
  const base = "Gerando o termo e preparando o download";
  const formatoRotulo = formato === "pdf" ? "PDF" : "DOCX";
  if (pct < 15) {
    return `${base} (${formatoRotulo})… pode levar de 1 a 3 minutos. Não feche a página.`;
  }
  return `${base}… ${pct}% (aguarde até concluir)`;
}

function rotuloFormato(formato: FormatoTermo) {
  return formato === "pdf" ? "PDF" : "DOCX";
}

function nomeArquivoResposta(contentDisposition: string | null): string | null {
  if (!contentDisposition) return null;
  const simples = /filename="([^"]+)"/i.exec(contentDisposition);
  return simples?.[1] ?? null;
}

function dispararDownloadBlob(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = nome;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function MinutaGerarBaixarButton({
  propostaId,
  unidadeId,
  condominioId,
  minutaGoogleDocumentId,
  onMinutaDocumentIdChange,
  className,
  disabled,
  children,
}: Props) {
  const { toast, dismiss, updateToast } = useToast();
  const cadastros = useCadastros();
  const { pode } = usePermissao();
  const podeGerar = pode("negociacoes", "ler") || pode("atendimentos", "ler");
  const [gerando, setGerando] = useState(false);
  const [documentId, setDocumentId] = useState(minutaGoogleDocumentId?.trim() ?? "");
  const [menuAberto, setMenuAberto] = useState(false);
  const [sheetComplementoAberto, setSheetComplementoAberto] = useState(false);
  const [pendenciasMinuta, setPendenciasMinuta] = useState<MinutaPendenciasResposta | null>(null);
  const [formatoPendente, setFormatoPendente] = useState<FormatoTermo | null>(null);
  const [destinoAposComplemento, setDestinoAposComplemento] = useState<DestinoMinutaGerada>("download");
  const [dialogWhatsappAberto, setDialogWhatsappAberto] = useState(false);
  const [opcoesMinutaDownload, setOpcoesMinutaDownload] = useState<{
    primeiroVencimento?: string;
    vencimentoBoletoHonorarios?: string;
  }>({});
  const [contagemPendenciasMinuta, setContagemPendenciasMinuta] = useState<number | null>(null);
  const [atualizarPendenciasToken, setAtualizarPendenciasToken] = useState(0);
  const menuId = useId();
  const botaoRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const progressoQuadroRef = useRef(0);
  const isClient = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );

  useEffect(() => {
    setDocumentId(minutaGoogleDocumentId?.trim() ?? "");
  }, [minutaGoogleDocumentId]);

  useEffect(() => {
    if (!podeGerar) return;
    let ativo = true;
    setContagemPendenciasMinuta(null);
    const params = new URLSearchParams();
    const pv = opcoesMinutaDownload.primeiroVencimento?.trim();
    const vb = opcoesMinutaDownload.vencimentoBoletoHonorarios?.trim();
    if (pv) params.set("primeiroVencimento", pv);
    if (vb) params.set("vencimentoBoletoHonorarios", vb);
    const qs = params.toString();
    void fetch(`/api/propostas/${propostaId}/minuta/pendencias${qs ? `?${qs}` : ""}`, {
      credentials: "same-origin",
    })
      .then(async (res) => {
        const data = (await res.json()) as MinutaPendenciasResposta & { error?: string };
        if (!res.ok) throw new Error(data.error);
        return data.pendencias.length;
      })
      .then((total) => {
        if (ativo) setContagemPendenciasMinuta(total);
      })
      .catch(() => {
        if (ativo) setContagemPendenciasMinuta(null);
      });
    return () => {
      ativo = false;
    };
  }, [atualizarPendenciasToken, opcoesMinutaDownload, podeGerar, propostaId]);

  useLayoutEffect(() => {
    if (!menuAberto) return;
    const botao = botaoRef.current;
    const menu = menuRef.current;
    if (!botao || !menu) return;

    function place() {
      if (!botao || !menu) return;
      const rect = botao.getBoundingClientRect();
      const gap = 4;
      const margin = 8;
      const spaceBelow = window.innerHeight - rect.bottom - gap - margin;
      const spaceAbove = rect.top - gap - margin;
      const openUp = spaceBelow < 120 && spaceAbove > spaceBelow;
      const menuHeight = menu.offsetHeight;
      const menuWidth = Math.max(menu.offsetWidth, rect.width);
      menu.style.width = `${menuWidth}px`;
      const top = openUp
        ? Math.max(margin, rect.top - gap - menuHeight)
        : Math.min(rect.bottom + gap, window.innerHeight - margin - menuHeight);
      let left = rect.left;
      const maxLeft = window.innerWidth - menuWidth - margin;
      if (left > maxLeft) left = Math.max(margin, maxLeft);
      if (left < margin) left = margin;
      menu.style.top = `${top}px`;
      menu.style.left = `${left}px`;
    }

    place();
    menu.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [menuAberto]);

  useEffect(() => {
    if (!menuAberto) return;

    function onPointerDown(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (botaoRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setMenuAberto(false);
    }

    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [menuAberto]);

  if (!podeGerar) return null;

  function sinalizarAtualizacaoPendencias() {
    setAtualizarPendenciasToken((atual) => atual + 1);
  }

  async function atualizarDocumentIdDaProposta() {
    const res = await fetch(`/api/propostas/${propostaId}`, { credentials: "same-origin" });
    if (!res.ok) return;
    const data = (await res.json()) as { proposta?: { minutaGoogleDocumentId?: string } };
    const id = data.proposta?.minutaGoogleDocumentId?.trim();
    if (id) {
      setDocumentId(id);
      onMinutaDocumentIdChange?.(id);
    }
  }

  /** Gera no Google Docs e baixa o arquivo na mesma guia (uma chamada; retries no servidor). */
  async function solicitarDownload(
    formatoEscolhido: FormatoTermo,
    opcoes?: { primeiroVencimento?: string; vencimentoBoletoHonorarios?: string },
  ) {
    const params = new URLSearchParams({ formato: formatoEscolhido, regenerar: "1" });
    const pv = opcoes?.primeiroVencimento?.trim();
    const vb = opcoes?.vencimentoBoletoHonorarios?.trim();
    if (pv) params.set("primeiroVencimento", pv);
    if (vb) params.set("vencimentoBoletoHonorarios", vb);
    const res = await fetch(`/api/propostas/${propostaId}/minuta/download?${params}`, {
      credentials: "same-origin",
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(data.error ?? "Não foi possível gerar o termo.");
    }

    const blob = await res.blob();
    if (blob.type.includes("json") || blob.size < 100) {
      const texto = await blob.text().catch(() => "");
      let erro = "Não foi possível gerar o termo.";
      try {
        erro = (JSON.parse(texto) as { error?: string }).error?.trim() || erro;
      } catch {
        /* ignore */
      }
      throw new Error(erro);
    }

    const ext = formatoEscolhido === "pdf" ? ".pdf" : ".docx";
    const nome =
      nomeArquivoResposta(res.headers.get("Content-Disposition")) ?? `termo-acordo-${propostaId}${ext}`;
    dispararDownloadBlob(blob, nome);
    await atualizarDocumentIdDaProposta();

    const avisoHeader = res.headers.get("X-Minuta-Aviso");
    const aviso = avisoHeader ? decodeURIComponent(avisoHeader) : "";
    toast({
      variant: aviso ? "info" : "success",
      title: "Termo pronto",
      description: aviso || `Download do ${rotuloFormato(formatoEscolhido)} iniciado.`,
    });
    setContagemPendenciasMinuta(0);
  }

  async function carregarPendenciasMinuta(opcoes?: {
    primeiroVencimento?: string;
    vencimentoBoletoHonorarios?: string;
  }) {
    const params = new URLSearchParams();
    const pv = opcoes?.primeiroVencimento?.trim();
    const vb = opcoes?.vencimentoBoletoHonorarios?.trim();
    if (pv) params.set("primeiroVencimento", pv);
    if (vb) params.set("vencimentoBoletoHonorarios", vb);
    const qs = params.toString();
    const res = await fetch(`/api/propostas/${propostaId}/minuta/pendencias${qs ? `?${qs}` : ""}`, {
      credentials: "same-origin",
    });
    const data = (await res.json()) as MinutaPendenciasResposta & { error?: string };
    if (!res.ok) throw new Error(data.error ?? "Não foi possível verificar os dados do termo.");
    return data;
  }

  async function gerarEBaixar(formatoEscolhido: FormatoTermo) {
    if (gerando || disabled) return;
    setMenuAberto(false);

    setGerando(true);
    const toastId = toast({
      variant: "info",
      title: "Gerando termo",
      description: descricaoProgressoGeracaoTermo(0, formatoEscolhido),
      loading: true,
      progress: 0,
      duration: 0,
    });

    const inicio = performance.now();
    cancelAnimationFrame(progressoQuadroRef.current);
    const atualizarProgresso = () => {
      const pct = Math.round(progressoGeracaoTermo(performance.now() - inicio));
      updateToast(toastId, {
        description: descricaoProgressoGeracaoTermo(pct, formatoEscolhido),
        progress: pct,
      });
      progressoQuadroRef.current = requestAnimationFrame(atualizarProgresso);
    };
    progressoQuadroRef.current = requestAnimationFrame(atualizarProgresso);

    try {
      const pendencias = await carregarPendenciasMinuta(opcoesMinutaDownload);
      if (pendencias.pendencias.length > 0) {
        cancelAnimationFrame(progressoQuadroRef.current);
        dismiss(toastId);
        setFormatoPendente(formatoEscolhido);
        setPendenciasMinuta(pendencias);
        setContagemPendenciasMinuta(pendencias.pendencias.length);
        setSheetComplementoAberto(true);
        return;
      }
      await solicitarDownload(formatoEscolhido, opcoesMinutaDownload);
      cancelAnimationFrame(progressoQuadroRef.current);
      updateToast(toastId, { description: "Download pronto.", progress: 100 });
      dismiss(toastId);
    } catch (error) {
      cancelAnimationFrame(progressoQuadroRef.current);
      dismiss(toastId);
      toast({
        variant: "error",
        title: "Termo",
        description: error instanceof Error ? error.message : "Não foi possível gerar o termo.",
      });
    } finally {
      setGerando(false);
    }
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const menu = menuRef.current;
    if (!menu) return;
    const items = [...menu.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
    const current = items.findIndex((item) => item === document.activeElement);

    if (event.key === "ArrowDown") {
      event.preventDefault();
      items[(current + 1) % items.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      items[current <= 0 ? items.length - 1 : current - 1]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      items[items.length - 1]?.focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      setMenuAberto(false);
      botaoRef.current?.focus();
    } else if (event.key === "Tab") {
      setMenuAberto(false);
    }
  }

  async function aposComplementoMinuta(opcoes: {
    primeiroVencimento?: string;
    vencimentoBoletoHonorarios?: string;
  }) {
    const formato = formatoPendente;
    if (!formato) return;
    setOpcoesMinutaDownload(opcoes);
    setGerando(true);
    const toastId = toast({
      variant: "info",
      title: "Gerando termo",
      description: "Preenchendo o termo no Google Docs…",
      loading: true,
      duration: 0,
    });
    try {
      await solicitarDownload(formato, opcoes);
      dismiss(toastId);
    } catch (error) {
      dismiss(toastId);
      toast({
        variant: "error",
        title: "Termo",
        description: error instanceof Error ? error.message : "Não foi possível gerar o termo.",
      });
    } finally {
      setGerando(false);
      setFormatoPendente(null);
    }
  }

  const temCache = Boolean(documentId);
  const rotuloBaixar = gerando ? "Gerando…" : temCache ? "Baixar minuta" : "Gerar minuta";
  const exibirAvisoPendenciasMinuta =
    contagemPendenciasMinuta != null && contagemPendenciasMinuta > 0;

  return (
    <div className={`flex min-w-0 flex-col gap-xs ${className ?? ""}`}>
      {exibirAvisoPendenciasMinuta ? (
        <p
          className="flex min-w-0 items-center gap-xs text-body-sm leading-snug text-status-critical"
          role="status"
        >
          <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
          <span>Faltam dados para gerar a minuta. Ao baixar, informe o que falta.</span>
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-sm">
      <MinutaComplementoSheet
        open={sheetComplementoAberto}
        onOpenChange={(aberto) => {
          setSheetComplementoAberto(aberto);
          if (!aberto) sinalizarAtualizacaoPendencias();
        }}
        propostaId={propostaId}
        dadosIniciais={pendenciasMinuta}
        onComplementado={(opcoes) => void aposComplementoMinuta(opcoes)}
      />
      <Button
        ref={botaoRef}
        type="button"
        size="sm"
        variant="outline"
        disabled={disabled || gerando}
        aria-haspopup="menu"
        aria-expanded={menuAberto}
        aria-controls={menuAberto ? menuId : undefined}
        onClick={() => setMenuAberto((atual) => !atual)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setMenuAberto(true);
          } else if (event.key === "Escape" && menuAberto) {
            event.preventDefault();
            setMenuAberto(false);
          }
        }}
      >
        <Download className="size-4" aria-hidden />
        {rotuloBaixar}
        <ChevronDown className="size-4" aria-hidden />
      </Button>
      {children}
      {menuAberto && isClient
        ? createPortal(
            <div
              ref={menuRef}
              id={menuId}
              role="menu"
              aria-label="Formato da minuta"
              onKeyDown={onMenuKeyDown}
              className="fixed z-[70] flex min-w-44 flex-col overflow-hidden rounded-lg border border-border-subtle bg-surface-card py-xs shadow-popover"
            >
              {opcoesFormatoMinuta.map((opcao) => (
                <button
                  key={opcao.id}
                  type="button"
                  role="menuitem"
                  className="flex min-h-11 cursor-pointer items-center gap-sm px-md text-left text-body-md text-on-surface hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brass"
                  onClick={() => void gerarEBaixar(opcao.id)}
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-surface-subtle text-primary-container">
                    <Icon icon={opcao.icon} size="sm" />
                  </span>
                  {opcao.label}
                </button>
              ))}
            </div>,
            document.body,
          )
        : null}
      </div>
    </div>
  );
}

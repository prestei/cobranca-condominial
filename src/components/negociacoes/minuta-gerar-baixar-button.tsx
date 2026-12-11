"use client";

import { ChevronDown, Download } from "lucide-react";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { usePermissao } from "@/hooks/use-permissao";

type FormatoTermo = "docx" | "pdf";

type MinutaExportResposta = {
  exportUrl?: string;
  documentId?: string;
  fileName?: string;
  usarDownloadArquivo?: boolean;
  avisoScriptDesatualizado?: string;
  error?: string;
};

type Props = {
  propostaId: number;
  minutaGoogleDocumentId?: string | null;
  onMinutaDocumentIdChange?: (documentId: string) => void;
  className?: string;
  disabled?: boolean;
};

function progressoGeracaoTermo(elapsedMs: number) {
  return Math.min(95, 95 * (1 - Math.exp(-elapsedMs / 1200)));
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
  minutaGoogleDocumentId,
  onMinutaDocumentIdChange,
  className,
  disabled,
}: Props) {
  const { toast, dismiss, updateToast } = useToast();
  const { pode } = usePermissao();
  const [gerando, setGerando] = useState(false);
  const [documentId, setDocumentId] = useState(minutaGoogleDocumentId?.trim() ?? "");
  const [menuAberto, setMenuAberto] = useState(false);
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

  const podeGerar = pode("negociacoes", "ler") || pode("atendimentos", "ler");
  if (!podeGerar) return null;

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

  async function baixarArquivoJaGerado(formatoEscolhido: FormatoTermo, documentId?: string) {
    const params = new URLSearchParams({
      formato: formatoEscolhido,
      somenteArquivo: "1",
    });
    if (documentId?.trim()) params.set("documentId", documentId.trim());

    const res = await fetch(`/api/propostas/${propostaId}/minuta/download?${params}`, {
      credentials: "same-origin",
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(data.error ?? "Não foi possível baixar o termo.");
    }
    const blob = await res.blob();
    if (blob.type.includes("json") || blob.size < 100) {
      const texto = await blob.text().catch(() => "");
      let erro = "Não foi possível baixar o termo.";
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
  }

  /** Gera no Google Docs e baixa o arquivo na mesma guia (blob), sem abrir outra aba. */
  async function solicitarDownload(formatoEscolhido: FormatoTermo) {
    // regenerar=1 evita reaproveitar cópia antiga do Drive sem o nome na assinatura
    const params = new URLSearchParams({ formato: formatoEscolhido, regenerar: "1" });

    const res = await fetch(`/api/propostas/${propostaId}/minuta/export?${params}`, {
      credentials: "same-origin",
    });
    const data = (await res.json().catch(() => ({}))) as MinutaExportResposta;
    if (!res.ok) {
      throw new Error(data.error ?? "Não foi possível gerar o termo.");
    }

    const docId = data.documentId?.trim() || "";
    if (docId) {
      setDocumentId(docId);
      onMinutaDocumentIdChange?.(docId);
    } else {
      await atualizarDocumentIdDaProposta();
    }

    if (data.usarDownloadArquivo) {
      const downloadParams = new URLSearchParams({ formato: formatoEscolhido });
      const downloadRes = await fetch(`/api/propostas/${propostaId}/minuta/download?${downloadParams}`, {
        credentials: "same-origin",
      });
      if (!downloadRes.ok) {
        const erro = (await downloadRes.json().catch(() => ({}))) as { error?: string };
        throw new Error(erro.error ?? "Não foi possível baixar o termo.");
      }
      const blob = await downloadRes.blob();
      const ext = formatoEscolhido === "pdf" ? ".pdf" : ".docx";
      const nome =
        nomeArquivoResposta(downloadRes.headers.get("Content-Disposition")) ??
        data.fileName?.trim() ??
        `termo-acordo-${propostaId}${ext}`;
      dispararDownloadBlob(blob, nome);
    } else {
      await baixarArquivoJaGerado(formatoEscolhido, docId || undefined);
    }

    const aviso = data.avisoScriptDesatualizado?.trim();
    toast({
      variant: aviso ? "info" : "success",
      title: "Termo pronto",
      description: aviso ?? `Download do ${rotuloFormato(formatoEscolhido)} iniciado.`,
    });
  }

  async function gerarEBaixar(formatoEscolhido: FormatoTermo) {
    if (gerando || disabled) return;
    setMenuAberto(false);

    setGerando(true);
    const toastId = toast({
      variant: "info",
      title: "Gerando termo",
      description: `Preenchendo o termo no Google Docs… 0%`,
      loading: true,
      progress: 0,
      duration: 0,
    });

    const inicio = performance.now();
    cancelAnimationFrame(progressoQuadroRef.current);
    const atualizarProgresso = () => {
      const pct = Math.round(progressoGeracaoTermo(performance.now() - inicio));
      updateToast(toastId, { description: `Preenchendo o termo no Google Docs… ${pct}%`, progress: pct });
      progressoQuadroRef.current = requestAnimationFrame(atualizarProgresso);
    };
    progressoQuadroRef.current = requestAnimationFrame(atualizarProgresso);

    try {
      await solicitarDownload(formatoEscolhido);
      cancelAnimationFrame(progressoQuadroRef.current);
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

  const temCache = Boolean(documentId);
  const rotuloBaixar = gerando ? "Gerando…" : temCache ? "Baixar minuta" : "Gerar e baixar minuta";
  const opcoes: FormatoTermo[] = ["docx", "pdf"];

  return (
    <div className={`flex flex-wrap items-center gap-sm ${className ?? ""}`}>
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
              {opcoes.map((opcao) => (
                <button
                  key={opcao}
                  type="button"
                  role="menuitem"
                  className="flex min-h-11 cursor-pointer items-center gap-sm px-md text-left text-body-md text-on-surface hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brass"
                  onClick={() => void gerarEBaixar(opcao)}
                >
                  {rotuloFormato(opcao)}
                </button>
              ))}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

"use client";

import { Download, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { usePermissao } from "@/hooks/use-permissao";

type FormatoTermo = "docx" | "pdf";

type Props = {
  propostaId: string;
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

function urlExportGoogle(documentId: string, formato: FormatoTermo) {
  return `https://docs.google.com/document/d/${documentId}/export?format=${formato}`;
}

function nomeArquivoResposta(contentDisposition: string | null): string | null {
  if (!contentDisposition) return null;
  const simples = /filename="([^"]+)"/i.exec(contentDisposition);
  return simples?.[1] ?? null;
}

function dispararDownloadGoogleDocs(exportUrl: string) {
  const link = document.createElement("a");
  link.href = exportUrl;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  link.remove();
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

function MinutaFormatoToggle({
  value,
  onChange,
  disabled,
}: {
  value: FormatoTermo;
  onChange: (value: FormatoTermo) => void;
  disabled?: boolean;
}) {
  const opcoes: FormatoTermo[] = ["docx", "pdf"];
  return (
    <div
      role="radiogroup"
      aria-label="Formato do download"
      className="inline-flex shrink-0 rounded-lg border border-outline-variant p-0.5"
    >
      {opcoes.map((opcao) => {
        const selecionado = value === opcao;
        return (
          <button
            key={opcao}
            type="button"
            role="radio"
            aria-checked={selecionado}
            disabled={disabled}
            onClick={() => onChange(opcao)}
            className={[
              "min-w-[3.25rem] rounded-md px-sm py-1 text-body-sm font-medium transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass/30",
              selecionado
                ? "bg-primary-container text-on-primary-container"
                : "text-on-surface-variant hover:bg-surface-container",
              disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer",
            ].join(" ")}
          >
            {rotuloFormato(opcao)}
          </button>
        );
      })}
    </div>
  );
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
  const [formato, setFormato] = useState<FormatoTermo>("docx");
  const [documentId, setDocumentId] = useState(minutaGoogleDocumentId?.trim() ?? "");

  useEffect(() => {
    setDocumentId(minutaGoogleDocumentId?.trim() ?? "");
  }, [minutaGoogleDocumentId]);

  const podeGerar = pode("negociacoes", "ler") || pode("atendimentos", "ler");
  if (!podeGerar) return null;

  const progressoQuadroRef = useRef(0);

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

  function baixarComDocumentId(docId: string) {
    dispararDownloadGoogleDocs(urlExportGoogle(docId, formato));
    toast({
      variant: "success",
      title: "Download",
      description: `Abrindo ${rotuloFormato(formato)} no Google Docs.`,
    });
  }

  async function solicitarDownload(regenerar: boolean) {
    const params = new URLSearchParams({ formato });
    if (regenerar) params.set("regenerar", "1");
    const res = await fetch(`/api/propostas/${propostaId}/minuta/download?${params}`, {
      credentials: "same-origin",
      redirect: "manual",
    });

    if (res.status === 302) {
      const loc = res.headers.get("Location");
      if (!loc) throw new Error("Não foi possível obter o link de download.");
      dispararDownloadGoogleDocs(loc);
      await atualizarDocumentIdDaProposta();
      toast({
        variant: "success",
        title: "Termo pronto",
        description: `Download em ${rotuloFormato(formato)} aberto pelo Google Docs.`,
      });
      return;
    }

    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(data.error ?? "Não foi possível gerar o termo.");
    }

    const blob = await res.blob();
    const ext = formato === "pdf" ? ".pdf" : ".docx";
    const nome =
      nomeArquivoResposta(res.headers.get("Content-Disposition")) ?? `termo-acordo-${propostaId.slice(0, 8)}${ext}`;
    dispararDownloadBlob(blob, nome);

    const avisoHdr = res.headers.get("X-Minuta-Aviso");
    const aviso = avisoHdr ? decodeURIComponent(avisoHdr) : null;
    toast({
      variant: aviso ? "info" : "success",
      title: "Termo gerado",
      description: aviso ?? `O download do ${rotuloFormato(formato)} começou.`,
    });
  }

  async function gerarEBaixar(regenerar = false) {
    if (gerando || disabled) return;

    if (documentId && !regenerar) {
      baixarComDocumentId(documentId);
      return;
    }

    setGerando(true);
    const toastId = toast({
      variant: "info",
      title: regenerar ? "Regenerando termo" : "Gerando termo",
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
      await solicitarDownload(regenerar);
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

  const temCache = Boolean(documentId);

  return (
    <div className={`flex flex-wrap items-center gap-sm ${className ?? ""}`}>
      <MinutaFormatoToggle value={formato} onChange={setFormato} disabled={disabled || gerando} />
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={disabled || gerando}
        onClick={() => void gerarEBaixar(false)}
      >
        <Download className="size-4" aria-hidden />
        {gerando ? "Gerando…" : temCache ? "Baixar termo" : "Gerar e baixar termo"}
      </Button>
      {temCache ?
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="text-on-surface-variant"
          disabled={disabled || gerando}
          onClick={() => void gerarEBaixar(true)}
          title="Gera de novo no Google Docs se os dados do acordo mudaram"
        >
          <RefreshCw className="size-4" aria-hidden />
          Regenerar
        </Button>
      : null}
    </div>
  );
}
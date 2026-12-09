"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, FileText, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { useToast } from "@/components/ui/toast";
import { downloadBlob } from "@/lib/download-blob";
import type { PropostaNegociacao } from "@/data/catalogo";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  proposta: PropostaNegociacao | null;
  onSalvo?: () => void;
};

function base64ParaBlobUrl(base64: string): string {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  const blob = new Blob([bytes], { type: "application/pdf" });
  return URL.createObjectURL(blob);
}

export function PropostaMinutaSheet({ open, onOpenChange, proposta, onSalvo }: Props) {
  const { toast } = useToast();
  const [pdfBase64, setPdfBase64] = useState("");
  const [tituloModelo, setTituloModelo] = useState("");
  const [nomeArquivo, setNomeArquivo] = useState("minuta.pdf");
  const [carregando, setCarregando] = useState(false);
  const [salvando, setSalvando] = useState(false);

  const pdfUrl = useMemo(() => {
    if (!pdfBase64.trim()) return "";
    return base64ParaBlobUrl(pdfBase64);
  }, [pdfBase64]);

  useEffect(() => {
    return () => {
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    };
  }, [pdfUrl]);

  const carregar = useCallback(async () => {
    if (!proposta?.id) return;
    setCarregando(true);
    try {
      const res = await fetch(`/api/propostas/${proposta.id}/minuta`);
      const data = (await res.json()) as {
        error?: string;
        pdfBase64?: string;
        minutaSalvaPdfBase64?: string;
        tituloModelo?: string;
        nomeArquivo?: string;
      };
      if (!res.ok) throw new Error(data.error ?? "Não foi possível gerar a minuta.");
      const salva = data.minutaSalvaPdfBase64?.trim();
      setPdfBase64(salva || data.pdfBase64 || "");
      setTituloModelo(data.tituloModelo ?? "");
      setNomeArquivo(data.nomeArquivo ?? "minuta.pdf");
    } catch (error) {
      toast({
        variant: "error",
        title: "Minuta",
        description: error instanceof Error ? error.message : "Falha ao carregar.",
      });
    } finally {
      setCarregando(false);
    }
  }, [proposta?.id, toast]);

  useEffect(() => {
    if (!open || !proposta) return;
    void carregar();
  }, [open, proposta, carregar]);

  async function salvar() {
    if (!proposta?.id || !pdfBase64.trim()) return;
    setSalvando(true);
    try {
      const res = await fetch(`/api/propostas/${proposta.id}/minuta`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pdfBase64 }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Não foi possível salvar.");
      const bin = atob(pdfBase64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
      downloadBlob(new Blob([bytes], { type: "application/pdf" }), nomeArquivo);
      toast({ title: "Minuta salva", description: "O PDF foi salvo no acordo e baixado." });
      onSalvo?.();
    } catch (error) {
      toast({
        variant: "error",
        title: "Minuta",
        description: error instanceof Error ? error.message : "Falha ao salvar.",
      });
    } finally {
      setSalvando(false);
    }
  }

  async function baixar() {
    if (!proposta?.id) return;
    try {
      const res = await fetch(`/api/propostas/${proposta.id}/minuta/download?salva=1`);
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error ?? "Download indisponível.");
      }
      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") ?? "";
      const match = /filename="([^"]+)"/.exec(disposition);
      downloadBlob(blob, match?.[1] ?? nomeArquivo);
    } catch (error) {
      toast({
        variant: "error",
        title: "Download",
        description: error instanceof Error ? error.message : "Falha no download.",
      });
    }
  }

  const encerrada = proposta?.status === "Recusada" || proposta?.status === "Cancelada";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full max-w-[min(100vw,56rem)] flex-col p-0 sm:max-w-[min(100vw,56rem)]">
        <SheetHeader className="px-md pt-md">
          <SheetHeaderLead>
            <SheetHeaderIcon icon={FileText} />
            <SheetHeaderText>
              <SheetTitle>Minuta do acordo</SheetTitle>
              <SheetDescription>
                {tituloModelo ? `Modelo: ${tituloModelo}` : "Termo em PDF conforme o padrão do escritório."}
              </SheetDescription>
            </SheetHeaderText>
          </SheetHeaderLead>
        </SheetHeader>
        <SheetBody className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#525659] p-0">
          {carregando ? (
            <p className="p-md text-body-sm text-white/90">Gerando minuta…</p>
          ) : pdfUrl ? (
            <iframe title="Prévia da minuta em PDF" src={pdfUrl} className="h-full min-h-[70vh] w-full border-0" />
          ) : (
            <p className="p-md text-body-sm text-white/90">Nenhum PDF disponível.</p>
          )}
        </SheetBody>
        <SheetFooter className="flex flex-wrap gap-2 border-t border-border-subtle px-md py-sm sm:justify-between">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => void carregar()} disabled={carregando || encerrada}>
              <RefreshCw className="size-4" />
              Gerar novamente
            </Button>
            <Button type="button" variant="outline" onClick={() => void baixar()} disabled={!pdfBase64.trim()}>
              <Download className="size-4" />
              Baixar PDF
            </Button>
          </div>
          <div className="flex gap-2">
            <SheetClose asChild>
              <Button type="button" variant="ghost">
                Fechar
              </Button>
            </SheetClose>
            {!encerrada ? (
              <Button type="button" onClick={() => void salvar()} disabled={salvando || !pdfBase64.trim()}>
                Salvar PDF
              </Button>
            ) : null}
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
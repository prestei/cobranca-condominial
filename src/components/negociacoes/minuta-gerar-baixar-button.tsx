"use client";

import { Download } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { usePermissao } from "@/hooks/use-permissao";

type Props = {
  propostaId: string;
  className?: string;
  disabled?: boolean;
};

function nomeArquivoResposta(contentDisposition: string | null): string | null {
  if (!contentDisposition) return null;
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(contentDisposition);
  if (utf8?.[1]) {
    try {
      return decodeURIComponent(utf8[1]);
    } catch {
      return utf8[1];
    }
  }
  const simples = /filename="([^"]+)"/i.exec(contentDisposition);
  return simples?.[1] ?? null;
}

export function MinutaGerarBaixarButton({ propostaId, className, disabled }: Props) {
  const { toast } = useToast();
  const { pode } = usePermissao();
  const [gerando, setGerando] = useState(false);

  const podeGerar = pode("negociacoes", "ler") || pode("atendimentos", "ler");
  if (!podeGerar) return null;

  async function gerarEBaixar() {
    if (gerando || disabled) return;
    setGerando(true);
    try {
      const res = await fetch(`/api/propostas/${propostaId}/minuta/download`, { credentials: "same-origin" });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        toast({
          variant: "error",
          title: "Termo",
          description: data.error ?? "Não foi possível gerar o termo.",
        });
        return;
      }
      const blob = await res.blob();
      const nome =
        nomeArquivoResposta(res.headers.get("Content-Disposition")) ?? `termo-acordo-${propostaId.slice(0, 8)}.pdf`;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = nome;
      link.rel = "noopener";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast({ variant: "success", title: "Termo gerado", description: "O download do PDF começou." });
    } finally {
      setGerando(false);
    }
  }

  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      className={className}
      disabled={disabled || gerando}
      onClick={() => void gerarEBaixar()}
    >
      <Download className="size-4" aria-hidden />
      {gerando ? "Gerando…" : "Gerar e baixar termo"}
    </Button>
  );
}
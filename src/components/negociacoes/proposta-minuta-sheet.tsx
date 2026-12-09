"use client";

import { useCallback, useEffect, useState } from "react";
import { ExternalLink, FileText, RefreshCw } from "lucide-react";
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
import type { PropostaNegociacao } from "@/data/catalogo";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  proposta: PropostaNegociacao | null;
};

type MinutaPropostaMeta = {
  tituloModelo?: string;
  urlGoogleDocs?: string | null;
};

export function PropostaMinutaSheet({ open, onOpenChange, proposta }: Props) {
  const { toast } = useToast();
  const [meta, setMeta] = useState<MinutaPropostaMeta>({});
  const [carregando, setCarregando] = useState(false);

  const carregar = useCallback(async () => {
    if (!proposta?.id) return;
    setCarregando(true);
    try {
      const res = await fetch(`/api/propostas/${proposta.id}/minuta`);
      const data = (await res.json()) as MinutaPropostaMeta & { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Não foi possível consultar a minuta.");
      setMeta(data);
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
                {meta.tituloModelo ? `Modelo: ${meta.tituloModelo}` : "Termo conforme o modelo cadastrado no escritório."}
              </SheetDescription>
            </SheetHeaderText>
          </SheetHeaderLead>
        </SheetHeader>
        <SheetBody className="flex min-h-0 flex-1 flex-col overflow-hidden bg-surface-subtle p-md">
          {carregando ?
            <p className="text-body-sm text-on-surface-variant">Carregando…</p>
          : <div className="flex flex-1 flex-col justify-center gap-md text-body-sm text-on-surface-variant">
              <p>
                {meta.urlGoogleDocs ?
                  "No Google Docs, use o menu Termo de acordo e confissão da dívida e escolha Preencher com dados da proposta. Cole o ID abaixo quando o documento pedir."
                : "O modelo ainda não tem link do Google Docs. Peça ao administrador para configurar em Minutas."}
              </p>
              {proposta?.id ?
                <div className="rounded-md border border-border-subtle bg-surface-card px-md py-sm">
                  <p className="text-label-sm font-medium text-on-surface">ID da proposta</p>
                  <p className="mt-xs break-all font-mono text-body-sm text-on-surface-variant">{proposta.id}</p>
                </div>
              : null}
            </div>
          }
        </SheetBody>
        <SheetFooter className="flex flex-wrap gap-2 border-t border-border-subtle px-md py-sm sm:justify-between">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => void carregar()} disabled={carregando || encerrada}>
              <RefreshCw className="size-4" />
              Atualizar
            </Button>
            {meta.urlGoogleDocs && !encerrada ?
              <Button
                type="button"
                variant="secondary"
                onClick={() => window.open(meta.urlGoogleDocs!, "_blank", "noopener,noreferrer")}
              >
                <ExternalLink className="size-4" />
                Abrir no Google Docs
              </Button>
            : null}
          </div>
          <SheetClose asChild>
            <Button type="button" variant="ghost">
              Fechar
            </Button>
          </SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
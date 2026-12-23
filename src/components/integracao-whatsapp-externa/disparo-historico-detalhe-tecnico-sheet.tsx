"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { ScrollText } from "lucide-react";
import { Alert } from "@/components/ui/alert";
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
  SheetPanel,
  SheetTitle,
} from "@/components/ui/sheet";
import { SkeletonDisparoWhatsapp } from "@/components/ui/skeleton";

type AlvoDetalheTecnicoHistorico = {
  historicoId: number;
  itemId: number | null;
  rotuloUnidade: string;
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  alvo: AlvoDetalheTecnicoHistorico | null;
};

function formatarLogTecnico(log: Record<string, unknown>): string {
  try {
    return JSON.stringify(log, null, 2);
  } catch {
    return String(log);
  }
}

export function DisparoHistoricoDetalheTecnicoSheet({ open, onOpenChange, alvo }: Props) {
  const sheetId = useId();
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [log, setLog] = useState<Record<string, unknown> | null>(null);

  const carregar = useCallback(async () => {
    if (!alvo) return;
    setCarregando(true);
    setErro(null);
    setLog(null);
    try {
      const params = new URLSearchParams({ historicoId: String(alvo.historicoId) });
      if (alvo.itemId != null && alvo.itemId > 0) {
        params.set("itemId", String(alvo.itemId));
      }
      const response = await fetch(
        `/api/integracao-whatsapp/disparos/historico/detalhe?${params.toString()}`,
        { credentials: "same-origin" },
      );
      const data = (await response.json()) as {
        log?: Record<string, unknown>;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error ?? "Não foi possível carregar o log.");
      }
      setLog(data.log ?? {});
    } catch (error) {
      setErro(error instanceof Error ? error.message : "Falha ao carregar detalhes técnicos.");
    } finally {
      setCarregando(false);
    }
  }, [alvo]);

  useEffect(() => {
    if (!open || !alvo) return;
    void carregar();
  }, [open, alvo, carregar]);

  useEffect(() => {
    if (open) return;
    setErro(null);
    setLog(null);
  }, [open]);

  const titulo = alvo?.rotuloUnidade?.trim() || "Envio WhatsApp";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent size="wide" aria-labelledby={`${sheetId}-titulo`} aria-describedby={`${sheetId}-desc`}>
        <SheetHeader>
          <SheetHeaderLead>
            <SheetHeaderIcon>
              <Icon icon={ScrollText} size="md" />
            </SheetHeaderIcon>
            <SheetHeaderText>
              <SheetTitle id={`${sheetId}-titulo`}>Detalhes técnicos</SheetTitle>
              <SheetDescription id={`${sheetId}-desc`}>
                Log do envio — {titulo}
                {alvo?.itemId ? ` · item #${alvo.itemId}` : null}
              </SheetDescription>
            </SheetHeaderText>
          </SheetHeaderLead>
          <SheetClose />
        </SheetHeader>
        <SheetBody className="flex flex-col gap-md">
          {carregando ? <SkeletonDisparoWhatsapp label="Carregando log técnico" /> : null}
          {!carregando && erro ? (
            <Alert variant="error" title="Detalhes indisponíveis">
              {erro}
            </Alert>
          ) : null}
          {!carregando && !erro && log ? (
            <SheetPanel>
              <p className="mb-sm text-label-md text-on-surface-variant">
                Resposta do assistente, registro de histórico e metadados do item na fila
              </p>
              <pre className="max-h-[min(60vh,32rem)] overflow-auto rounded-md border border-border-subtle bg-surface-subtle p-md text-body-sm text-on-surface whitespace-pre-wrap break-all">
                {formatarLogTecnico(log)}
              </pre>
            </SheetPanel>
          ) : null}
        </SheetBody>
        <SheetFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
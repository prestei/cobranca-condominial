"use client";

import { useId } from "react";
import { FileText } from "lucide-react";
import { MinutaGerarBaixarButton } from "@/components/negociacoes/minuta-gerar-baixar-button";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import {
  Sheet,
  SheetBody,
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
import { usePermissao } from "@/hooks/use-permissao";

export type UnidadeMinutaAlvo = {
  unidadeId: number;
  condominioId: number;
  identificacao: string;
};

type Props = {
  alvo: UnidadeMinutaAlvo | null;
  onClose: () => void;
};

export function UnidadeMinutaSheet({ alvo, onClose }: Props) {
  const formId = useId();
  const { pode } = usePermissao();
  const podeGerarMinuta = pode("negociacoes", "ler") || pode("atendimentos", "ler");

  if (!podeGerarMinuta) return null;

  return (
    <Sheet
      open={alvo != null}
      onOpenChange={(aberto) => {
        if (!aberto) onClose();
      }}
    >
      <SheetContent aria-labelledby={`${formId}-title`} aria-describedby={`${formId}-desc`}>
        <SheetHeader>
          <SheetHeaderLead>
            <SheetHeaderIcon>
              <Icon icon={FileText} size="md" />
            </SheetHeaderIcon>
            <SheetHeaderText>
              <SheetTitle id={`${formId}-title`}>Termo de acordo</SheetTitle>
              <SheetDescription id={`${formId}-desc`}>
                {alvo
                  ? `Unidade ${alvo.identificacao} — gere a minuta com os dados cadastrais e os débitos em aberto, sem acordo confirmado.`
                  : "Gere a minuta com os dados da unidade."}
              </SheetDescription>
            </SheetHeaderText>
          </SheetHeaderLead>
        </SheetHeader>
        <SheetBody>
          {alvo ? (
            <SheetPanel variant="tint">
              <MinutaGerarBaixarButton
                origem="unidade"
                unidadeId={alvo.unidadeId}
                condominioId={alvo.condominioId}
              />
            </SheetPanel>
          ) : null}
        </SheetBody>
        <SheetFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Fechar
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
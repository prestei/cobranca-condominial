"use client";

import { useCallback, useEffect, useId, useState } from "react";
import type { MinutaPendenciasResposta } from "@/components/negociacoes/minuta-complemento-sheet";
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
  SheetTitle,
} from "@/components/ui/sheet";
import { usePermissao } from "@/hooks/use-permissao";

export type UnidadeMinutaAlvo = {
  unidadeId: number;
  condominioId: number;
  identificacao: string;
};

type RodapeComplementoMinuta = {
  formId: string;
  saveLabel: string;
  saveDisabled: boolean;
};

type Props = {
  alvo: UnidadeMinutaAlvo | null;
  onClose: () => void;
};

function cabecalhoDePendencias(
  data: MinutaPendenciasResposta,
  identificacaoUnidade: string,
): { titulo: string; descricao: string } {
  const nomeCondominio = data.contexto.condominioNome?.trim();
  if (data.pendencias.length > 0 && nomeCondominio) {
    return {
      titulo: "Dados faltando no termo",
      descricao: `Complete o cadastro antes de baixar a minuta — ${nomeCondominio}.`,
    };
  }
  return {
    titulo: "Termo de acordo",
    descricao: `Unidade ${identificacaoUnidade}. Escolha DOCX ou PDF para gerar o termo.`,
  };
}

export function UnidadeMinutaSheet({ alvo, onClose }: Props) {
  const formId = useId();
  const { pode } = usePermissao();
  const podeGerarMinuta = pode("negociacoes", "ler") || pode("atendimentos", "ler");
  const [cabecalho, setCabecalho] = useState({
    titulo: "Termo de acordo",
    descricao: "Gere a minuta com os dados da unidade.",
  });
  const complementoFormId = useId();
  const [rodapeComplemento, setRodapeComplemento] = useState<RodapeComplementoMinuta | null>(null);

  const onPendenciasCarregadas = useCallback(
    (data: MinutaPendenciasResposta) => {
      if (!alvo) return;
      setCabecalho(cabecalhoDePendencias(data, alvo.identificacao));
    },
    [alvo],
  );

  useEffect(() => {
    if (!alvo) {
      setCabecalho({ titulo: "Termo de acordo", descricao: "Gere a minuta com os dados da unidade." });
      setRodapeComplemento(null);
      return;
    }
    setCabecalho({
      titulo: "Termo de acordo",
      descricao: `Unidade ${alvo.identificacao}. Verificando dados do termo…`,
    });
    setRodapeComplemento(null);
  }, [alvo]);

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
            <SheetHeaderText className="!gap-0.5">
              <SheetTitle id={`${formId}-title`} className="leading-tight">
                {cabecalho.titulo}
              </SheetTitle>
              <SheetDescription id={`${formId}-desc`} className="!mt-0 leading-snug">
                {alvo ? cabecalho.descricao : "Gere a minuta com os dados da unidade."}
              </SheetDescription>
            </SheetHeaderText>
          </SheetHeaderLead>
        </SheetHeader>
        <SheetBody>
          {alvo ? (
            <MinutaGerarBaixarButton
              origem="unidade"
              painelUnidade
              unidadeId={alvo.unidadeId}
              condominioId={alvo.condominioId}
              complementoFormId={complementoFormId}
              onRodapeComplementoExterno={setRodapeComplemento}
              onPendenciasMinutaCarregadas={onPendenciasCarregadas}
            />
          ) : null}
        </SheetBody>
        <SheetFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Fechar
          </Button>
          {rodapeComplemento ? (
            <Button
              type="submit"
              form={rodapeComplemento.formId}
              disabled={rodapeComplemento.saveDisabled}
            >
              {rodapeComplemento.saveLabel}
            </Button>
          ) : null}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
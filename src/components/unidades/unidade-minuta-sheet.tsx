"use client";

import { useEffect, useId, useState } from "react";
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

export function UnidadeMinutaSheet({ alvo, onClose }: Props) {
  const formId = useId();
  const { pode } = usePermissao();
  const podeGerarMinuta = pode("negociacoes", "ler") || pode("atendimentos", "ler");
  const [cabecalho, setCabecalho] = useState({ titulo: "Termo de acordo", descricao: "" });
  const complementoFormId = useId();
  const [rodapeComplemento, setRodapeComplemento] = useState<RodapeComplementoMinuta | null>(null);

  useEffect(() => {
    if (!alvo || !podeGerarMinuta) {
      setCabecalho({ titulo: "Termo de acordo", descricao: "" });
      setRodapeComplemento(null);
      return;
    }
    let ativo = true;
    setCabecalho({
      titulo: "Termo de acordo",
      descricao: `Unidade ${alvo.identificacao}. Carregando…`,
    });
    void fetch(`/api/unidades/${alvo.unidadeId}/minuta/pendencias`, { credentials: "same-origin" })
      .then(async (res) => {
        const data = (await res.json()) as MinutaPendenciasResposta & { error?: string };
        if (!res.ok) throw new Error(data.error);
        return data;
      })
      .then((data) => {
        if (!ativo) return;
        const nomeCondominio = data.contexto.condominioNome?.trim();
        if (data.pendencias.length > 0 && nomeCondominio) {
          setCabecalho({
            titulo: "Dados faltando no termo",
            descricao: `Complete o cadastro antes de baixar a minuta — ${nomeCondominio}.`,
          });
          return;
        }
        setCabecalho({
          titulo: "Termo de acordo",
          descricao: `Unidade ${alvo.identificacao}. Escolha DOCX ou PDF para gerar o termo.`,
        });
      })
      .catch(() => {
        if (!ativo) return;
        setCabecalho({
          titulo: "Termo de acordo",
          descricao: `Unidade ${alvo.identificacao}. Complete os campos em falta, se aparecerem, e baixe o termo.`,
        });
      });
    return () => {
      ativo = false;
    };
  }, [alvo, podeGerarMinuta]);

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
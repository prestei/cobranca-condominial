"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Scale, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetFooterForm,
  SheetForm,
  SheetHeader,
  SheetHeaderIcon,
  SheetHeaderLead,
  SheetHeaderText,
  SheetTitle,
} from "@/components/ui/sheet";
import type { EncaminhamentoJuridicoAcaoFormHandle } from "@/components/juridico/encaminhamento-juridico-acao-form";
import { EncaminhamentoJuridicoPainelDetalhe } from "@/components/juridico/encaminhamento-juridico-painel-detalhe";
import { acaoRapidaKanban } from "@/lib/juridico/kanban-colunas";
import { valorDebitosEncaminhamento } from "@/lib/juridico/helpers";
import { formatarMoeda, nomeCondominio, type Cadastros } from "@/data/catalogo";
import type { EncaminhamentoJuridicoDetalhe } from "@/shared/types/juridico";

function identificacaoUnidade(unidadeId: number, cadastros: Cadastros) {
  return cadastros.unidades.find((u) => u.id === unidadeId)?.identificacao?.trim() || "—";
}

type Props = {
  item: EncaminhamentoJuridicoDetalhe | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cadastros: Cadastros;
  podeEditar: boolean;
  abaInicial?: "resumo" | "acao";
  /** Pré-seleciona o próximo status na aba Ação (vindo do botão do card). */
  statusSugerido?: string;
  onSalvo?: () => void;
};

/** Resumo do caso (Kanban): resumo, ação e documentos no mesmo sheet. */
export function EncaminhamentoJuridicoDetalheSheet({
  item,
  open,
  onOpenChange,
  cadastros,
  podeEditar,
  abaInicial,
  statusSugerido,
  onSalvo,
}: Props) {
  const tituloId = useId();
  const acaoFormRef = useRef<EncaminhamentoJuridicoAcaoFormHandle>(null);
  const [aba, setAba] = useState<"resumo" | "acao" | "documentos">("resumo");
  const [salvandoAcao, setSalvandoAcao] = useState(false);

  const titulo = item ? nomeCondominio(item.condominioId, cadastros) : "Caso jurídico";
  const descricao = item
    ? `Unidade ${identificacaoUnidade(item.unidadeId, cadastros)} · ${formatarMoeda(String(valorDebitosEncaminhamento(item, cadastros)))}`
    : "Encaminhamento jurídico";

  const abrirNaAcao: "resumo" | "acao" =
    abaInicial ??
    (Boolean(item) && podeEditar && acaoRapidaKanban(item!.status) ? "acao" : "resumo");

  useEffect(() => {
    setAba(abrirNaAcao);
  }, [item?.id, abrirNaAcao]);

  const podeRegistrarAcao =
    Boolean(item) &&
    podeEditar &&
    item!.status !== "Aguardando aprovação" &&
    item!.status !== "Rejeitado";

  const exibirSalvarAcao = podeRegistrarAcao && aba === "acao";

  function handleSalvo() {
    onSalvo?.();
    onOpenChange(false);
  }

  function handleAtualizado() {
    onSalvo?.();
  }

  return (
    <Sheet open={open && item !== null} onOpenChange={onOpenChange}>
      <SheetContent aria-labelledby={tituloId} className="flex min-h-0 flex-col">
        <SheetHeader>
          <SheetHeaderLead>
            <SheetHeaderIcon>
              <Icon icon={Scale} size="md" />
            </SheetHeaderIcon>
            <SheetHeaderText>
              <SheetTitle id={tituloId}>{titulo}</SheetTitle>
              <SheetDescription>{descricao}</SheetDescription>
            </SheetHeaderText>
          </SheetHeaderLead>
          <SheetClose />
        </SheetHeader>

        {item ? (
          <SheetForm
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={(event) => {
              event.preventDefault();
              if (exibirSalvarAcao) {
                void acaoFormRef.current?.submit();
              }
            }}
          >
            <SheetBody className="gap-md">
              <EncaminhamentoJuridicoPainelDetalhe
                item={item}
                cadastros={cadastros}
                podeEditar={podeEditar}
                modoSheet
                somenteAbas
                abaInicial={abrirNaAcao}
                abaAtiva={aba}
                onAbaChange={(next) => setAba(next as typeof aba)}
                statusSugerido={statusSugerido}
                acaoFormRef={acaoFormRef}
                onSalvandoAcaoChange={setSalvandoAcao}
                onSalvo={handleSalvo}
                onAtualizado={handleAtualizado}
              />
            </SheetBody>
            {exibirSalvarAcao ? (
              <SheetFooterForm
                onClose={() => onOpenChange(false)}
                saveLabel={salvandoAcao ? "Salvando…" : "Salvar ação"}
                saveDisabled={salvandoAcao}
              />
            ) : (
              <SheetFooter>
                <Button type="button" variant="outline" className="gap-sm" onClick={() => onOpenChange(false)}>
                  <X className="size-4 shrink-0" strokeWidth={2.5} aria-hidden />
                  Fechar
                </Button>
              </SheetFooter>
            )}
          </SheetForm>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
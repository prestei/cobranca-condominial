"use client";

import { Building2, User } from "lucide-react";
import {
  criarListagemRecorteVisaoTab,
  ListagemRecorteTabs,
} from "@/components/ui/listagem-recorte-tabs";

export type NegociacoesVisaoListagemId = "condominio" | "atendente";

type Props = {
  value: NegociacoesVisaoListagemId;
  onValueChange: (value: NegociacoesVisaoListagemId) => void;
  /** Visão global (admin): exibe aba por negociador. Operacional vê só por condomínio. */
  mostrarPorAtendente: boolean;
  className?: string;
  variant?: "card" | "toolbar";
};

const ITEM_CONDOMINIO = criarListagemRecorteVisaoTab("condominio", "Por condomínio", Building2);
const ITEM_ATENDENTE = criarListagemRecorteVisaoTab("atendente", "Por negociador", User);

export function NegociacoesVisaoListagemTabs({
  value,
  onValueChange,
  mostrarPorAtendente,
  className,
  variant = "toolbar",
}: Props) {
  const itens = mostrarPorAtendente ? [ITEM_ATENDENTE, ITEM_CONDOMINIO] : [ITEM_CONDOMINIO];

  return (
    <ListagemRecorteTabs
      items={itens}
      value={value}
      onValueChange={(next) => onValueChange(next as NegociacoesVisaoListagemId)}
      defaultValue={mostrarPorAtendente ? "atendente" : "condominio"}
      ariaLabel="Visão da listagem de negociações"
      className={className}
      variant={variant}
    />
  );
}
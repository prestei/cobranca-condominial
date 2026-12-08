"use client";

import { Building2, List } from "lucide-react";
import {
  ListagemRecorteTabs,
  type ListagemRecorteTabItem,
} from "@/components/ui/listagem-recorte-tabs";

export type NegociacoesVisaoListagemId = "condominio" | "geral";

type Props = {
  value: NegociacoesVisaoListagemId;
  onValueChange: (value: NegociacoesVisaoListagemId) => void;
  className?: string;
  variant?: "card" | "toolbar";
};

const ITENS: ListagemRecorteTabItem[] = [
  {
    id: "condominio",
    label: "Por condomínio",
    icon: Building2,
    iconBadgeClassName: "bg-primary-container text-on-primary-container",
    activeBorderClassName: "border-primary-container",
    inactiveHoverClassName:
      "hover:border-primary-container/35 hover:bg-primary-fixed/15 hover:text-on-surface",
  },
  {
    id: "geral",
    label: "Geral",
    icon: List,
    iconBadgeClassName: "bg-surface-subtle text-on-surface-variant",
    activeBorderClassName: "border-brass",
    inactiveHoverClassName: "hover:border-brass/40 hover:bg-gold-subtle/60 hover:text-on-surface",
  },
];

export function NegociacoesVisaoListagemTabs({
  value,
  onValueChange,
  className,
  variant = "toolbar",
}: Props) {
  return (
    <ListagemRecorteTabs
      items={ITENS}
      value={value}
      onValueChange={(next) => onValueChange(next as NegociacoesVisaoListagemId)}
      defaultValue="condominio"
      ariaLabel="Visão da listagem de negociações"
      className={className}
      variant={variant}
    />
  );
}
"use client";

import { Briefcase, List } from "lucide-react";
import {
  ListagemRecorteTabs,
  type ListagemRecorteTabItem,
} from "@/components/ui/listagem-recorte-tabs";

export type ColaboradoresVisaoListagemId = "cargo" | "geral";

type Props = {
  value: ColaboradoresVisaoListagemId;
  onValueChange: (value: ColaboradoresVisaoListagemId) => void;
  className?: string;
  variant?: "card" | "toolbar";
};

const ITENS: ListagemRecorteTabItem[] = [
  {
    id: "cargo",
    label: "Por cargo",
    icon: Briefcase,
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

export function ColaboradoresVisaoListagemTabs({
  value,
  onValueChange,
  className,
  variant = "toolbar",
}: Props) {
  return (
    <ListagemRecorteTabs
      items={ITENS}
      value={value}
      onValueChange={(next) => onValueChange(next as ColaboradoresVisaoListagemId)}
      defaultValue="cargo"
      ariaLabel="Visão da listagem de colaboradores"
      className={className}
      variant={variant}
    />
  );
}
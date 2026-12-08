"use client";

import { List, User } from "lucide-react";
import {
  ListagemRecorteTabs,
  type ListagemRecorteTabItem,
} from "@/components/ui/listagem-recorte-tabs";

export type JuridicoVisaoListagemId = "advogado" | "geral";

type Props = {
  value: JuridicoVisaoListagemId;
  onValueChange: (value: JuridicoVisaoListagemId) => void;
  className?: string;
  variant?: "card" | "toolbar";
};

const ITENS: ListagemRecorteTabItem[] = [
  {
    id: "advogado",
    label: "Por advogados",
    icon: User,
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

export function JuridicoVisaoListagemTabs({
  value,
  onValueChange,
  className,
  variant = "toolbar",
}: Props) {
  return (
    <ListagemRecorteTabs
      items={ITENS}
      value={value}
      onValueChange={(next) => onValueChange(next as JuridicoVisaoListagemId)}
      defaultValue="advogado"
      ariaLabel="Visão da listagem jurídica"
      className={className}
      variant={variant}
    />
  );
}
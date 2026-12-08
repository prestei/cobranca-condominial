"use client";

import { List, MapPin } from "lucide-react";
import {
  ListagemRecorteTabs,
  type ListagemRecorteTabItem,
} from "@/components/ui/listagem-recorte-tabs";

export type CondominiosVisaoListagemId = "cidade" | "geral";

type Props = {
  value: CondominiosVisaoListagemId;
  onValueChange: (value: CondominiosVisaoListagemId) => void;
  className?: string;
  variant?: "card" | "toolbar";
};

const ITENS: ListagemRecorteTabItem[] = [
  {
    id: "cidade",
    label: "Por cidade",
    icon: MapPin,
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

export function CondominiosVisaoListagemTabs({
  value,
  onValueChange,
  className,
  variant = "toolbar",
}: Props) {
  return (
    <ListagemRecorteTabs
      items={ITENS}
      value={value}
      onValueChange={(next) => onValueChange(next as CondominiosVisaoListagemId)}
      defaultValue="cidade"
      ariaLabel="Visão da listagem de condomínios"
      className={className}
      variant={variant}
    />
  );
}
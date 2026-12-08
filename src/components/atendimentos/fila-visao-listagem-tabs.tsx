"use client";

import { Building2, List, User } from "lucide-react";
import {
  ListagemRecorteTabs,
  type ListagemRecorteTabItem,
} from "@/components/ui/listagem-recorte-tabs";

export type FilaVisaoListagemId = "condominio" | "atendente" | "geral";

type Props = {
  value: FilaVisaoListagemId;
  onValueChange: (value: FilaVisaoListagemId) => void;
  mostrarPorAtendente: boolean;
  className?: string;
  variant?: "card" | "toolbar";
};

const ITEM_CONDOMINIO: ListagemRecorteTabItem = {
  id: "condominio",
  label: "Por condomínio",
  icon: Building2,
  iconBadgeClassName: "bg-primary-container text-on-primary-container",
  activeBorderClassName: "border-primary-container",
  inactiveHoverClassName:
    "hover:border-primary-container/35 hover:bg-primary-fixed/15 hover:text-on-surface",
};

const ITEM_ATENDENTE: ListagemRecorteTabItem = {
  id: "atendente",
  label: "Por atendente",
  icon: User,
  iconBadgeClassName: "bg-primary-fixed/50 text-primary-container",
  activeBorderClassName: "border-primary-container",
  inactiveHoverClassName:
    "hover:border-primary-container/35 hover:bg-primary-fixed/15 hover:text-on-surface",
};

const ITEM_GERAL: ListagemRecorteTabItem = {
  id: "geral",
  label: "Geral",
  icon: List,
  iconBadgeClassName: "bg-surface-subtle text-on-surface-variant",
  activeBorderClassName: "border-brass",
  inactiveHoverClassName: "hover:border-brass/40 hover:bg-gold-subtle/60 hover:text-on-surface",
};

export function FilaVisaoListagemTabs({
  value,
  onValueChange,
  mostrarPorAtendente,
  className,
  variant = "toolbar",
}: Props) {
  const itens = mostrarPorAtendente
    ? [ITEM_ATENDENTE, ITEM_CONDOMINIO, ITEM_GERAL]
    : [ITEM_CONDOMINIO, ITEM_GERAL];

  return (
    <ListagemRecorteTabs
      items={itens}
      value={value}
      onValueChange={(next) => onValueChange(next as FilaVisaoListagemId)}
      defaultValue={mostrarPorAtendente ? "atendente" : "condominio"}
      ariaLabel="Visão da fila de cobranças"
      className={className}
      variant={variant}
    />
  );
}
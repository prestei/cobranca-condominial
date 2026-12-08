"use client";

import { CheckCircle2, UserX, Users } from "lucide-react";
import {
  ListagemRecorteTabs,
  type ListagemRecorteTabItem,
} from "@/components/ui/listagem-recorte-tabs";

export type ColaboradoresSituacaoId = "todos" | "ativos" | "inativos";

type Props = {
  value: ColaboradoresSituacaoId;
  onValueChange: (value: ColaboradoresSituacaoId) => void;
  className?: string;
};

const ITENS: ListagemRecorteTabItem[] = [
  {
    id: "todos",
    label: "Todos",
    icon: Users,
    iconBadgeClassName: "bg-primary-fixed/50 text-primary-container",
    activeBorderClassName: "border-primary-container",
    inactiveHoverClassName:
      "hover:!border-primary-container hover:bg-primary-fixed/40 hover:text-on-surface hover:shadow-md",
  },
  {
    id: "ativos",
    label: "Ativos",
    icon: CheckCircle2,
    iconBadgeClassName:
      "bg-[color-mix(in_srgb,var(--color-status-settled)_14%,var(--color-surface-card))] text-status-settled",
    activeBorderClassName: "border-status-settled",
    inactiveHoverClassName:
      "hover:!border-status-settled hover:bg-[color-mix(in_srgb,var(--color-status-settled)_22%,var(--color-surface-card))] hover:text-on-surface hover:shadow-md",
  },
  {
    id: "inativos",
    label: "Inativos",
    icon: UserX,
    iconBadgeClassName: "bg-surface-subtle text-on-surface-variant",
    activeBorderClassName: "border-brass",
    inactiveHoverClassName: "hover:!border-brass hover:bg-gold-subtle/60 hover:text-on-surface hover:shadow-md",
  },
];

export function ColaboradoresSituacaoTabs({ value, onValueChange, className }: Props) {
  return (
    <ListagemRecorteTabs
      items={ITENS}
      value={value}
      onValueChange={(next) => onValueChange(next as ColaboradoresSituacaoId)}
      defaultValue="todos"
      ariaLabel="Situação dos colaboradores"
      className={className}
      variant="card"
    />
  );
}
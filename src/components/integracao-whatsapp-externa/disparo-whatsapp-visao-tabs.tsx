"use client";

import { ClipboardList, History } from "lucide-react";
import {
  criarListagemRecorteVisaoTab,
  ListagemRecorteTabs,
  type ListagemRecorteTabItem,
} from "@/components/ui/listagem-recorte-tabs";

export type DisparoWhatsappVisaoId = "fila" | "historico";

const ITENS: ListagemRecorteTabItem[] = [
  criarListagemRecorteVisaoTab("fila", "Fila", ClipboardList),
  {
    id: "historico",
    label: "Histórico de envio",
    icon: History,
    iconBadgeClassName:
      "bg-[color-mix(in_srgb,var(--color-status-settled)_14%,var(--color-surface-card))] text-status-settled",
    activeBorderClassName: "border-status-settled",
    inactiveHoverClassName:
      "hover:!border-status-settled hover:bg-[color-mix(in_srgb,var(--color-status-settled)_22%,var(--color-surface-card))] hover:text-on-surface hover:shadow-md",
  },
];

type Props = {
  value: DisparoWhatsappVisaoId;
  onValueChange: (value: DisparoWhatsappVisaoId) => void;
  className?: string;
  variant?: "card" | "toolbar";
};

export function DisparoWhatsappVisaoTabs({
  value,
  onValueChange,
  className,
  variant = "toolbar",
}: Props) {
  return (
    <ListagemRecorteTabs
      items={ITENS}
      value={value}
      onValueChange={(next) => onValueChange(next as DisparoWhatsappVisaoId)}
      defaultValue="fila"
      ariaLabel="Visão do disparo de cobrança"
      variant={variant}
      className={className}
    />
  );
}
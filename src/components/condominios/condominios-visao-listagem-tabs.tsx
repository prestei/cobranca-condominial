"use client";

import { List, MapPin } from "lucide-react";
import {
  criarListagemRecorteVisaoTab,
  ListagemRecorteTabs,
} from "@/components/ui/listagem-recorte-tabs";

export type CondominiosVisaoListagemId = "cidade" | "geral";

type Props = {
  value: CondominiosVisaoListagemId;
  onValueChange: (value: CondominiosVisaoListagemId) => void;
  className?: string;
  variant?: "card" | "toolbar";
};

const ITENS = [
  criarListagemRecorteVisaoTab("cidade", "Por cidade", MapPin),
  criarListagemRecorteVisaoTab("geral", "Geral", List),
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
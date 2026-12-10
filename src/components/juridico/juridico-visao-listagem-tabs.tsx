"use client";

import { List, User } from "lucide-react";
import {
  criarListagemRecorteVisaoTab,
  ListagemRecorteTabs,
} from "@/components/ui/listagem-recorte-tabs";

export type JuridicoVisaoListagemId = "advogado" | "geral";

type Props = {
  value: JuridicoVisaoListagemId;
  onValueChange: (value: JuridicoVisaoListagemId) => void;
  className?: string;
  variant?: "card" | "toolbar";
};

const ITENS = [
  criarListagemRecorteVisaoTab("advogado", "Por advogados", User),
  criarListagemRecorteVisaoTab("geral", "Geral", List),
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
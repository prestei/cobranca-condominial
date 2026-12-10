"use client";

import { Briefcase, List } from "lucide-react";
import {
  criarListagemRecorteVisaoTab,
  ListagemRecorteTabs,
} from "@/components/ui/listagem-recorte-tabs";

export type ColaboradoresVisaoListagemId = "cargo" | "geral";

type Props = {
  value: ColaboradoresVisaoListagemId;
  onValueChange: (value: ColaboradoresVisaoListagemId) => void;
  className?: string;
  variant?: "card" | "toolbar";
};

const ITENS = [
  criarListagemRecorteVisaoTab("cargo", "Por cargo", Briefcase),
  criarListagemRecorteVisaoTab("geral", "Geral", List),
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
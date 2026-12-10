"use client";

import { Building2, List } from "lucide-react";
import {
  criarListagemRecorteVisaoTab,
  ListagemRecorteTabs,
} from "@/components/ui/listagem-recorte-tabs";

export type UnidadesVisaoListagemId = "condominio" | "geral";

type Props = {
  value: UnidadesVisaoListagemId;
  onValueChange: (value: UnidadesVisaoListagemId) => void;
  className?: string;
  variant?: "card" | "toolbar";
};

const ITENS = [
  criarListagemRecorteVisaoTab("condominio", "Por condomínio", Building2),
  criarListagemRecorteVisaoTab("geral", "Geral", List),
];

export function UnidadesVisaoListagemTabs({
  value,
  onValueChange,
  className,
  variant = "toolbar",
}: Props) {
  return (
    <ListagemRecorteTabs
      items={ITENS}
      value={value}
      onValueChange={(next) => onValueChange(next as UnidadesVisaoListagemId)}
      defaultValue="condominio"
      ariaLabel="Visão da listagem de unidades"
      className={className}
      variant={variant}
    />
  );
}
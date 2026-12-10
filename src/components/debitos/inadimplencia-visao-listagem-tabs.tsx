"use client";

import { Building2, List } from "lucide-react";
import {
  criarListagemRecorteVisaoTab,
  ListagemRecorteTabs,
} from "@/components/ui/listagem-recorte-tabs";

export type InadimplenciaVisaoListagemId = "condominio" | "geral";

type Props = {
  value: InadimplenciaVisaoListagemId;
  onValueChange: (value: InadimplenciaVisaoListagemId) => void;
  className?: string;
  variant?: "card" | "toolbar";
};

const ITENS = [
  criarListagemRecorteVisaoTab("condominio", "Por condomínio", Building2),
  criarListagemRecorteVisaoTab("geral", "Geral", List),
];

export function InadimplenciaVisaoListagemTabs({
  value,
  onValueChange,
  className,
  variant = "toolbar",
}: Props) {
  return (
    <ListagemRecorteTabs
      items={ITENS}
      value={value}
      onValueChange={(next) => onValueChange(next as InadimplenciaVisaoListagemId)}
      defaultValue="condominio"
      ariaLabel="Visão da listagem de inadimplência"
      className={className}
      variant={variant}
    />
  );
}
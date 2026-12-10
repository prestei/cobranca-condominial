"use client";

import { Building2, List } from "lucide-react";
import {
  criarListagemRecorteVisaoTab,
  ListagemRecorteTabs,
} from "@/components/ui/listagem-recorte-tabs";

export type NegociacoesVisaoListagemId = "condominio" | "geral";

type Props = {
  value: NegociacoesVisaoListagemId;
  onValueChange: (value: NegociacoesVisaoListagemId) => void;
  className?: string;
  variant?: "card" | "toolbar";
};

const ITENS = [
  criarListagemRecorteVisaoTab("condominio", "Por condomínio", Building2),
  criarListagemRecorteVisaoTab("geral", "Geral", List),
];

export function NegociacoesVisaoListagemTabs({
  value,
  onValueChange,
  className,
  variant = "toolbar",
}: Props) {
  return (
    <ListagemRecorteTabs
      items={ITENS}
      value={value}
      onValueChange={(next) => onValueChange(next as NegociacoesVisaoListagemId)}
      defaultValue="condominio"
      ariaLabel="Visão da listagem de negociações"
      className={className}
      variant={variant}
    />
  );
}
"use client";

import { Building2, User } from "lucide-react";
import {
  criarListagemRecorteVisaoTab,
  ListagemRecorteTabs,
} from "@/components/ui/listagem-recorte-tabs";

export type NegociacoesVisaoListagemId = "condominio" | "atendente";

type Props = {
  value: NegociacoesVisaoListagemId;
  onValueChange: (value: NegociacoesVisaoListagemId) => void;
  className?: string;
  variant?: "card" | "toolbar";
};

const ITENS = [
  criarListagemRecorteVisaoTab("atendente", "Por negociador", User),
  criarListagemRecorteVisaoTab("condominio", "Por condomínio", Building2),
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
      defaultValue="atendente"
      ariaLabel="Visão da listagem de negociações"
      className={className}
      variant={variant}
    />
  );
}
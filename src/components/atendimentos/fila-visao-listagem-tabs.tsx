"use client";

import { Building2, List, User } from "lucide-react";
import {
  criarListagemRecorteVisaoTab,
  ListagemRecorteTabs,
} from "@/components/ui/listagem-recorte-tabs";

export type FilaVisaoListagemId = "condominio" | "atendente" | "geral";

type Props = {
  value: FilaVisaoListagemId;
  onValueChange: (value: FilaVisaoListagemId) => void;
  mostrarPorAtendente: boolean;
  className?: string;
  variant?: "card" | "toolbar";
};

const ITEM_CONDOMINIO = criarListagemRecorteVisaoTab("condominio", "Por condomínio", Building2);
const ITEM_ATENDENTE = criarListagemRecorteVisaoTab("atendente", "Por negociador", User);
const ITEM_GERAL = criarListagemRecorteVisaoTab("geral", "Geral", List);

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
"use client";

import {
  AlertCircle,
  Archive,
  CheckCircle2,
  Handshake,
} from "lucide-react";
import {
  ListagemRecorteTabs,
  type ListagemRecorteTabItem,
} from "@/components/ui/listagem-recorte-tabs";
import {
  RECORTES_LISTAGEM_INADIMPLENCIA,
  ROTULOS_RECORTE_LISTAGEM,
  type RecorteListagemInadimplenciaId,
  type SituacaoPainelId,
} from "@/lib/debitos/painel-situacao";

const ITENS_RECORTE: Record<SituacaoPainelId, ListagemRecorteTabItem> = {
  em_aberto: {
    id: "em_aberto",
    label: ROTULOS_RECORTE_LISTAGEM.em_aberto,
    icon: AlertCircle,
    iconBadgeClassName: "bg-gold-subtle text-brass",
    activeBorderClassName: "border-brass",
    inactiveHoverClassName:
      "hover:!border-brass hover:bg-gold-subtle hover:text-on-surface hover:shadow-md",
  },
  em_negociacao: {
    id: "em_negociacao",
    label: ROTULOS_RECORTE_LISTAGEM.em_negociacao,
    icon: Handshake,
    iconBadgeClassName: "bg-primary-fixed/45 text-primary-container",
    activeBorderClassName: "border-primary-container",
    inactiveHoverClassName:
      "hover:!border-primary-container hover:bg-primary-fixed/40 hover:text-on-surface hover:shadow-md",
  },
  quitadas: {
    id: "quitadas",
    label: ROTULOS_RECORTE_LISTAGEM.quitadas,
    icon: CheckCircle2,
    iconBadgeClassName: "bg-[color-mix(in_srgb,var(--color-status-settled)_14%,var(--color-surface-card))] text-status-settled",
    activeBorderClassName: "border-status-settled",
    inactiveHoverClassName:
      "hover:!border-status-settled hover:bg-[color-mix(in_srgb,var(--color-status-settled)_22%,var(--color-surface-card))] hover:text-on-surface hover:shadow-md",
  },
  prescritas: {
    id: "prescritas",
    label: ROTULOS_RECORTE_LISTAGEM.prescritas,
    icon: Archive,
    iconBadgeClassName: "bg-gold-subtle text-brass",
    activeBorderClassName: "border-brass",
    inactiveHoverClassName:
      "hover:!border-brass hover:bg-gold-subtle hover:text-on-surface hover:shadow-md",
  },
};

type Props = {
  value: RecorteListagemInadimplenciaId;
  onValueChange: (value: RecorteListagemInadimplenciaId) => void;
  className?: string;
};

export function InadimplenciaRecorteSituacaoTabs({ value, onValueChange, className }: Props) {
  const itens = RECORTES_LISTAGEM_INADIMPLENCIA.map((id) => ITENS_RECORTE[id as SituacaoPainelId]);

  return (
    <ListagemRecorteTabs
      items={itens}
      value={value === "historico" ? "em_aberto" : value}
      onValueChange={(next) => onValueChange(next as RecorteListagemInadimplenciaId)}
      defaultValue="em_aberto"
      ariaLabel="Situação da inadimplência no recorte"
      className={className}
    />
  );
}
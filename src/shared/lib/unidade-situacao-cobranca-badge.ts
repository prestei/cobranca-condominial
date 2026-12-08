import { situacoesUnidade } from "@/data/catalogo";

export type VariantBadgeUi = "primary" | "secondary" | "neutral" | "success" | "error";

export function rotuloSituacaoCobrancaUnidade(situacao: string): string {
  return situacao.trim() || "—";
}

export function variantBadgeSituacaoCobrancaUnidade(situacao: string): VariantBadgeUi {
  const label = rotuloSituacaoCobrancaUnidade(situacao);
  if (!situacoesUnidade.includes(label as (typeof situacoesUnidade)[number])) {
    return "neutral";
  }
  switch (label) {
    case "Sem cobrança":
      return "neutral";
    case "Em cobrança":
      return "secondary";
    case "Em acordo":
    case "Quitada":
      return "success";
    case "Notificada":
      return "primary";
    case "Ajuizada":
      return "error";
    default:
      return "neutral";
  }
}
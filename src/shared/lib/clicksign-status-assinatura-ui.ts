import type { StatusAssinaturaDigitalClicksign } from "@/lib/integracao-clicksign";

export type VarianteBadgeStatusAssinatura = "success" | "secondary" | "neutral" | "error";

export function rotuloBadgeStatusAssinaturaClicksign(
  envelopeExiste: boolean,
  status: StatusAssinaturaDigitalClicksign | null,
): { texto: string; variant: VarianteBadgeStatusAssinatura; titulo?: string } {
  if (!envelopeExiste) {
    return { texto: "Assinatura: sem envelope", variant: "neutral" };
  }
  if (!status || status.indisponivel) {
    return {
      texto: "Assinatura: indisponível",
      variant: "neutral",
      titulo: "Não foi possível consultar o status na Clicksign. Tente atualizar a página.",
    };
  }
  if (status.envelopeStatus === "canceled") {
    return { texto: "Assinatura: cancelada", variant: "error" };
  }
  if (status.devedorAssinado && status.escritorioAssinado) {
    return { texto: "Assinatura: concluída", variant: "success" };
  }
  if (status.devedorAssinado && !status.escritorioAssinado) {
    return {
      texto: "Assinatura: aguardando escritório",
      variant: "secondary",
      titulo: "O condômino já assinou na Clicksign. Falta o representante do escritório.",
    };
  }
  return {
    texto: "Assinatura: aguardando condômino",
    variant: "secondary",
    titulo: "O link de assinatura do condômino ainda não foi concluído na Clicksign.",
  };
}
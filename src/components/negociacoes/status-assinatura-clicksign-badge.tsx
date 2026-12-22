"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import type { StatusAssinaturaDigitalClicksign } from "@/lib/integracao-clicksign";
import { rotuloBadgeStatusAssinaturaClicksign } from "@/shared/lib/clicksign-status-assinatura-ui";

const API_ASSINATURA_CLICKSIGN = (id: number) => `/api/propostas/${id}/minuta/assinatura-clicksign`;

type Props = {
  propostaId: number;
  envelopeExiste: boolean;
  /** Atualiza status periodicamente enquanto a etapa de confirmação estiver em aberto. */
  etapaAtual?: boolean;
  className?: string;
};

export function StatusAssinaturaClicksignBadge({
  propostaId,
  envelopeExiste,
  etapaAtual = false,
  className,
}: Props) {
  const [status, setStatus] = useState<StatusAssinaturaDigitalClicksign | null>(null);
  const [carregando, setCarregando] = useState(envelopeExiste);

  useEffect(() => {
    if (!envelopeExiste) {
      setStatus(null);
      setCarregando(false);
      return;
    }

    let cancelado = false;

    async function carregar() {
      try {
        const res = await fetch(API_ASSINATURA_CLICKSIGN(propostaId), { credentials: "same-origin" });
        if (!res.ok || cancelado) return;
        const data = (await res.json()) as { statusAssinatura?: StatusAssinaturaDigitalClicksign | null };
        if (cancelado) return;
        setStatus(data.statusAssinatura ?? null);
      } catch {
        if (!cancelado) {
          setStatus({
            envelopeStatus: "desconhecido",
            devedorAssinado: false,
            escritorioAssinado: false,
            consultadoEm: new Date().toISOString(),
            indisponivel: true,
          });
        }
      } finally {
        if (!cancelado) setCarregando(false);
      }
    }

    void carregar();
    const intervalo =
      etapaAtual && envelopeExiste
        ? window.setInterval(() => {
            void carregar();
          }, 45_000)
        : undefined;

    return () => {
      cancelado = true;
      if (intervalo) window.clearInterval(intervalo);
    };
  }, [envelopeExiste, etapaAtual, propostaId]);

  if (carregando && envelopeExiste) {
    return (
      <Badge variant="neutral" className={className}>
        Assinatura: consultando…
      </Badge>
    );
  }

  const rotulo = rotuloBadgeStatusAssinaturaClicksign(envelopeExiste, status);

  return (
    <Badge variant={rotulo.variant} className={className} title={rotulo.titulo}>
      {rotulo.texto}
    </Badge>
  );
}
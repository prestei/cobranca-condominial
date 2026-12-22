"use client";

import { useCallback, useEffect, useState } from "react";
import type { IntegracaoClicksignStatus } from "@/shared/types/clicksign-integracao";

const API = "/api/minutas/integracao-clicksign";

type UseClicksignIntegracaoArgs = {
  podeLer: boolean;
  sessaoPronta: boolean;
};

export function useClicksignIntegracao({ podeLer, sessaoPronta }: UseClicksignIntegracaoArgs) {
  const [status, setStatus] = useState<IntegracaoClicksignStatus | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [sheetAberto, setSheetAberto] = useState(false);

  const carregar = useCallback(async () => {
    if (!podeLer) {
      setStatus(null);
      setCarregando(false);
      return;
    }
    setCarregando(true);
    try {
      const res = await fetch(API, { credentials: "same-origin" });
      const data = (await res.json()) as { integracao?: IntegracaoClicksignStatus };
      if (res.ok && data.integracao) {
        setStatus(data.integracao);
      } else {
        setStatus({ conectado: false, ambiente: null, tokenMascarado: null });
      }
    } catch {
      setStatus({ conectado: false, ambiente: null, tokenMascarado: null });
    } finally {
      setCarregando(false);
    }
  }, [podeLer]);

  useEffect(() => {
    if (!sessaoPronta) return;
    void carregar();
  }, [carregar, sessaoPronta]);

  return {
    status,
    setStatus,
    carregando,
    sheetAberto,
    setSheetAberto,
  };
}
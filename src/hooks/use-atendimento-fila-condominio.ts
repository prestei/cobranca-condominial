"use client";

import { useEffect } from "react";
import { useAuth } from "@/context/auth-context";
import { useCadastrosStatus } from "@/context/cadastros-context";

/** Palitagem, propostas e débitos do condomínio visível na fila do atendente (um por vez). */
export function useAtendimentoFilaCondominio(condominioId: number | null | undefined) {
  const { user, loading: sessaoCarregando } = useAuth();
  const {
    enfileirarDadosAtendimentoCondominios,
    enfileirarDebitosCondominios,
    loading: referenciasCarregando,
  } = useCadastrosStatus();

  useEffect(() => {
    if (sessaoCarregando || referenciasCarregando || !user?.userId) return;
    if (!Number.isFinite(condominioId) || !condominioId || condominioId <= 0) return;
    enfileirarDadosAtendimentoCondominios([condominioId], condominioId);
    enfileirarDebitosCondominios([condominioId], condominioId);
  }, [
    condominioId,
    enfileirarDadosAtendimentoCondominios,
    enfileirarDebitosCondominios,
    referenciasCarregando,
    sessaoCarregando,
    user?.userId,
  ]);
}
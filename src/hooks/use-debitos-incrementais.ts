"use client";

import { useEffect } from "react";
import { useAuth } from "@/context/auth-context";
import { useCadastrosStatus } from "@/context/cadastros-context";

/** Enfileira débitos por condomínio (um a um), priorizando o grupo visível. */
export function useDebitosIncrementais(ids: number[], prioridadeId?: number) {
  const { user, loading: sessaoCarregando } = useAuth();
  const { enfileirarDebitosCondominios, loading: referenciasCarregando } = useCadastrosStatus();
  const chave = [...new Set(ids.filter((id) => Number.isFinite(id) && id > 0))]
    .sort((a, b) => a - b)
    .join(",");

  useEffect(() => {
    if (sessaoCarregando || referenciasCarregando || !user?.userId || !chave) return;
    const lista = chave.split(",").map((item) => Number(item));
    enfileirarDebitosCondominios(lista, prioridadeId);
  }, [
    chave,
    enfileirarDebitosCondominios,
    prioridadeId,
    referenciasCarregando,
    sessaoCarregando,
    user?.userId,
  ]);
}

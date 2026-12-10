"use client";

import { useEffect, useMemo } from "react";
import { useAuth } from "@/context/auth-context";
import { useCadastrosStatus } from "@/context/cadastros-context";
import type { ModuloDadosOperacionais } from "@/lib/client/dados-operacionais-fetch";

function chaveModulos(modulos: ModuloDadosOperacionais[]): string {
  return [...modulos].sort().join(",");
}

/** Garante que os módulos informados foram buscados nas APIs de domínio (sem catálogo único). */
export function useGarantirDadosOperacionais(...modulos: ModuloDadosOperacionais[]) {
  const { user, loading: sessaoCarregando } = useAuth();
  const { ensureModulos, loading: referenciasCarregando } = useCadastrosStatus();
  const chave = useMemo(() => chaveModulos(modulos), [modulos]);

  useEffect(() => {
    if (sessaoCarregando || referenciasCarregando || !user?.userId || modulos.length === 0) return;
    void ensureModulos(modulos);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `modulos` é novo a cada render; `chave` estabiliza o conjunto.
  }, [chave, ensureModulos, referenciasCarregando, sessaoCarregando, user?.userId]);
}
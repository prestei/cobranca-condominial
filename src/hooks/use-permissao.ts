"use client";

import { useCallback, useMemo } from "react";
import { useAuth } from "@/context/auth-context";
import type { AcaoPermissao, ModuloPermissao } from "@/lib/permissions/modulos";
import { temPermissao } from "@/lib/permissions/check";
import { permissoesVazias } from "@/lib/permissions/parse";

/** Permissões efetivas na UI: vêm do PostgreSQL via `GET /api/auth/session`. */
export function usePermissao() {
  const { permissoes: permissoesSessao, loading: sessaoCarregando } = useAuth();

  const permissoes = useMemo(() => {
    return permissoesSessao && typeof permissoesSessao === "object" ? permissoesSessao : permissoesVazias();
  }, [permissoesSessao]);

  const pode = useCallback(
    (modulo: ModuloPermissao, acao: AcaoPermissao) => temPermissao(permissoes, modulo, acao),
    [permissoes],
  );

  return { permissoes, pode, carregando: sessaoCarregando };
}
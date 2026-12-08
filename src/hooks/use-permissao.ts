"use client";

import { useCallback, useMemo } from "react";
import { useAuth } from "@/context/auth-context";
import { cadastrosVazios, useCadastrosContextOptional } from "@/context/cadastros-context";
import type { AcaoPermissao, ModuloPermissao } from "@/lib/permissions/modulos";
import { temPermissao } from "@/lib/permissions/check";
import { parsePermissoesJson, permissoesVazias, unirPermissoesCargo } from "@/lib/permissions/parse";

/**
 * Permissões efetivas na UI: sessão (JWT) unida ao JSON do cargo no catálogo (PostgreSQL).
 * Evita botões ocultos quando a sessão ficou atrás de uma migration, mas o catálogo já atualizou.
 */
export function usePermissao() {
  const { permissoes: permissoesSessao, user, loading: sessaoCarregando } = useAuth();
  const cadastrosCtx = useCadastrosContextOptional();
  const cadastros = cadastrosCtx?.cadastros ?? cadastrosVazios;
  const catalogoCarregando = cadastrosCtx?.loading ?? false;

  const permissoes = useMemo(() => {
    const daSessao =
      permissoesSessao && typeof permissoesSessao === "object" ? permissoesSessao : permissoesVazias();
    const cargoId = user?.cargoId;
    if (cargoId == null) return daSessao;
    const cargo = cadastros.cargos.find((item) => item.id === cargoId);
    if (!cargo?.permissaoJson?.trim()) return daSessao;
    return unirPermissoesCargo(daSessao, parsePermissoesJson(cargo.permissaoJson));
  }, [cadastros.cargos, permissoesSessao, user?.cargoId]);

  const pode = useCallback(
    (modulo: ModuloPermissao, acao: AcaoPermissao) => temPermissao(permissoes, modulo, acao),
    [permissoes],
  );

  const carregando = sessaoCarregando || (user?.userId != null && catalogoCarregando);

  return { permissoes, pode, carregando };
}
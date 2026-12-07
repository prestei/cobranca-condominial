"use client";

import { useMemo } from "react";
import {
  copyAtendimentoOperacao,
  type VisaoOperacaoAtendimentos,
} from "@/shared/lib/atendimentos-visao-operacao-copy";
import { resolverPerfilOperacional } from "@/lib/perfil-operacional";
import { usePermissao } from "@/hooks/use-permissao";

/** Atendente operacional vs advogado (escopo por condomínio). */
export function useVisaoAtendimentosOperacao() {
  const { permissoes } = usePermissao();
  const perfil = useMemo(() => resolverPerfilOperacional(permissoes), [permissoes]);
  const visao: VisaoOperacaoAtendimentos = perfil === "advogado" ? "advogado" : "atendente";
  const copy = useMemo(() => copyAtendimentoOperacao(visao), [visao]);
  return { visao, copy, perfil };
}
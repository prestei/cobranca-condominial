"use client";

import { useEffect, useMemo, useState } from "react";

/** Uma página = um grupo (condomínio, cidade, atendente…), sem montar a lista inteira. */
export function usePaginaUmGrupo<T>(grupos: T[]) {
  const [page, setPage] = useState(1);
  const total = grupos.length;
  const pageCount = Math.max(1, total);
  const currentPage = Math.min(Math.max(page, 1), pageCount);
  const grupoAtual = total === 0 ? undefined : grupos[currentPage - 1];

  useEffect(() => {
    setPage((atual) => Math.min(Math.max(atual, 1), Math.max(1, grupos.length)));
  }, [grupos.length]);

  const visiveis = useMemo(() => (grupoAtual == null ? [] : [grupoAtual]), [grupoAtual]);

  return {
    page: currentPage,
    pageCount,
    setPage,
    visiveis,
    total,
  };
}

export function abrirSomente<T>(chave: T | undefined) {
  return (atual: Set<T>) => {
    if (chave == null) return atual.size === 0 ? atual : new Set<T>();
    if (atual.size === 1 && atual.has(chave)) return atual;
    return new Set<T>([chave]);
  };
}

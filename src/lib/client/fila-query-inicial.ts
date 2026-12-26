const RETORNO_OPCOES_FILA_GESTAO = ["todos", "atrasado", "hoje", "semana", "sem"] as const;

/** Valor inicial de `appliedRetorno` / `retorno` na fila de gestão (evita effect que dispara fetch extra). */
export function retornoFilaGestaoFromSearchParams(searchParams: URLSearchParams | null | undefined): string {
  const retornoQuery = searchParams?.get("retorno");
  if (retornoQuery && (RETORNO_OPCOES_FILA_GESTAO as readonly string[]).includes(retornoQuery)) {
    return retornoQuery;
  }
  if (searchParams?.get("aba") === "retornos") return "hoje";
  return "todos";
}

export function destaqueUnidadeIdFromSearchParams(searchParams: URLSearchParams | null | undefined): number | null {
  const unidadeQuery = searchParams?.get("unidade");
  const unidadeNum = Number(unidadeQuery);
  if (Number.isFinite(unidadeNum) && unidadeNum > 0) return unidadeNum;
  return null;
}
export type RetornoAgrupavel = {
  unidadeId: number;
  dataPrevista: string;
  situacaoAgenda: string;
};

function prioridadeSituacaoRetorno(situacao: string): number {
  if (situacao === "atrasado") return 0;
  if (situacao === "hoje") return 1;
  if (situacao === "semana") return 2;
  if (situacao === "agendado") return 3;
  return 4;
}

/** Uma linha por unidade — prioriza o retorno mais urgente e a data mais próxima. */
export function agruparRetornosPorUnidade<T extends RetornoAgrupavel>(
  itens: T[],
): Array<T & { retornosAdicionais?: number }> {
  const porUnidade = new Map<number, T[]>();
  for (const item of itens) {
    const lista = porUnidade.get(item.unidadeId) ?? [];
    lista.push(item);
    porUnidade.set(item.unidadeId, lista);
  }

  const saida: Array<T & { retornosAdicionais?: number }> = [];
  for (const lista of porUnidade.values()) {
    const ordenados = [...lista].sort((a, b) => {
      const prio = prioridadeSituacaoRetorno(a.situacaoAgenda) - prioridadeSituacaoRetorno(b.situacaoAgenda);
      if (prio !== 0) return prio;
      return a.dataPrevista.localeCompare(b.dataPrevista);
    });
    const principal = ordenados[0];
    if (!principal) continue;
    if (ordenados.length > 1) {
      saida.push({ ...principal, retornosAdicionais: ordenados.length - 1 });
    } else {
      saida.push(principal);
    }
  }

  return saida.sort((a, b) => {
    const prio = prioridadeSituacaoRetorno(a.situacaoAgenda) - prioridadeSituacaoRetorno(b.situacaoAgenda);
    if (prio !== 0) return prio;
    return a.dataPrevista.localeCompare(b.dataPrevista);
  });
}
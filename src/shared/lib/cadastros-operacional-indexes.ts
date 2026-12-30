import type { Atendimento, AtribuicaoCobranca, Cadastros, Debito } from "@/data/catalogo";

export type CadastrosOperacionalIndexes = {
  debitosPorUnidade: Map<number, Debito[]>;
  atendimentosPorUnidade: Map<number, Atendimento[]>;
  propostasPorUnidade: Map<number, Cadastros["propostasNegociacao"]>;
  atribuicaoVigentePorUnidade: Map<number, AtribuicaoCobranca>;
  usuarioPorId: Map<number, Cadastros["usuarios"][number]>;
};

/** Índices por unidade — uma passagem no catálogo para listagens e fila (evita filter/sort por linha). */
export function buildCadastrosOperacionalIndexes(cadastros: Cadastros): CadastrosOperacionalIndexes {
  const debitosPorUnidade = new Map<number, Debito[]>();
  for (const debito of cadastros.debitos) {
    const lista = debitosPorUnidade.get(debito.unidadeId) ?? [];
    lista.push(debito);
    debitosPorUnidade.set(debito.unidadeId, lista);
  }

  const atendimentosPorUnidade = new Map<number, Atendimento[]>();
  for (const item of cadastros.atendimentos) {
    const unidadeId = Number(item.unidadeId);
    if (!Number.isFinite(unidadeId)) continue;
    const lista = atendimentosPorUnidade.get(unidadeId) ?? [];
    lista.push(item);
    atendimentosPorUnidade.set(unidadeId, lista);
  }
  for (const lista of atendimentosPorUnidade.values()) {
    lista.sort((a, b) => b.dataHora.localeCompare(a.dataHora));
  }

  const propostasPorUnidade = new Map<number, Cadastros["propostasNegociacao"]>();
  for (const proposta of cadastros.propostasNegociacao) {
    const lista = propostasPorUnidade.get(proposta.unidadeId) ?? [];
    lista.push(proposta);
    propostasPorUnidade.set(proposta.unidadeId, lista);
  }
  for (const lista of propostasPorUnidade.values()) {
    lista.sort((a, b) => b.criadoEm.localeCompare(a.criadoEm) || b.id - a.id);
  }

  const atribuicaoVigentePorUnidade = new Map<number, AtribuicaoCobranca>();
  for (const item of cadastros.atribuicoesCobranca) {
    if (item.encerradoEm) continue;
    atribuicaoVigentePorUnidade.set(item.unidadeId, item);
  }

  const usuarioPorId = new Map<number, Cadastros["usuarios"][number]>();
  for (const usuario of cadastros.usuarios) {
    usuarioPorId.set(usuario.id, usuario);
  }

  return {
    debitosPorUnidade,
    atendimentosPorUnidade,
    propostasPorUnidade,
    atribuicaoVigentePorUnidade,
    usuarioPorId,
  };
}
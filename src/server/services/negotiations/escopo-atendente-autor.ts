import { escopoUnidades, type Cadastros } from "@/data/catalogo";
import { listNegotiationProposals } from "@/lib/db/repositories/negotiation-repository";
import { temPermissao } from "@/lib/permissions/check";
import type { PermissoesCargo } from "@/lib/permissions/modulos";

/**
 * Unidades que entram na listagem de negociações para atendente:
 * carteira vigente + unidades de propostas que ele registrou (acompanhamento após Aceita).
 *
 * `cadastros.propostasNegociacao` precisa vir do banco (`listNegotiationProposals`);
 * `loadCadastrosForScope` não carrega propostas.
 */
export function unidadeIdsEscopoListagemNegociacoes(
  cadastros: Cadastros,
  userId: number,
  perm: PermissoesCargo,
): Set<number> {
  const ids = new Set(escopoUnidades(cadastros, userId).map((item) => item.id));
  if (temPermissao(perm, "usuarios", "criar")) {
    return ids;
  }
  const atendenteOperacional =
    temPermissao(perm, "atendimentos", "ler") && !temPermissao(perm, "juridico", "ler");
  if (!atendenteOperacional) {
    return ids;
  }
  for (const proposta of cadastros.propostasNegociacao) {
    if (proposta.usuarioId === userId) {
      ids.add(proposta.unidadeId);
    }
  }
  return ids;
}

export function atendenteAutorPropostaAceitaNaUnidade(
  cadastros: Cadastros,
  userId: number,
  unidadeId: number,
): boolean {
  return cadastros.propostasNegociacao.some(
    (item) => item.unidadeId === unidadeId && item.usuarioId === userId && item.status === "Aceita",
  );
}

/** Verifica autor de acordo **Aceita** na unidade (fonte: banco — não depende de `loadCadastrosForScope`). */
export async function atendenteAutorPropostaAceitaNaUnidadeDb(
  userId: number,
  unidadeId: number,
): Promise<boolean> {
  const propostas = await listNegotiationProposals();
  return propostas.some(
    (item) => item.unidadeId === unidadeId && item.usuarioId === userId && item.status === "Aceita",
  );
}
import { escopoUnidades, type Cadastros } from "@/data/catalogo";
import { openAssignmentForUnit } from "@/lib/db/service-context";
import { listNegotiationProposals } from "@/lib/db/repositories/negotiation-repository";
import { resolverPermissoesUsuario } from "@/lib/permissions/access";
import { temPermissao } from "@/lib/permissions/check";
import type { PermissoesCargo } from "@/lib/permissions/modulos";

export const MENSAGEM_COBRANCA_FORA_DA_CARTEIRA =
  "Esta cobrança não está na sua carteira. Peça redistribuição à administradora.";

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

function propostaAtivaDoAutorNaUnidade(
  propostas: { unidadeId: number; usuarioId: number; status: string }[],
  userId: number,
  unidadeId: number,
  statuses: Set<string>,
): boolean {
  return propostas.some(
    (item) => item.unidadeId === unidadeId && item.usuarioId === userId && statuses.has(item.status),
  );
}

export function atendenteAutorPropostaAtivaNaUnidade(
  cadastros: Cadastros,
  userId: number,
  unidadeId: number,
): boolean {
  return propostaAtivaDoAutorNaUnidade(
    cadastros.propostasNegociacao,
    userId,
    unidadeId,
    new Set(["Em análise", "Aceita"]),
  );
}

export function atendenteAutorPropostaAceitaNaUnidade(
  cadastros: Cadastros,
  userId: number,
  unidadeId: number,
): boolean {
  return propostaAtivaDoAutorNaUnidade(cadastros.propostasNegociacao, userId, unidadeId, new Set(["Aceita"]));
}

/** Autor de proposta **Em análise** ou **Aceita** (fonte: banco). */
export async function atendenteAutorPropostaAtivaNaUnidadeDb(
  userId: number,
  unidadeId: number,
): Promise<boolean> {
  const propostas = await listNegotiationProposals();
  return propostaAtivaDoAutorNaUnidade(propostas, userId, unidadeId, new Set(["Em análise", "Aceita"]));
}

/** Verifica autor de acordo **Aceita** na unidade (fonte: banco — não depende de `loadCadastrosForScope`). */
export async function atendenteAutorPropostaAceitaNaUnidadeDb(
  userId: number,
  unidadeId: number,
): Promise<boolean> {
  const propostas = await listNegotiationProposals();
  return propostaAtivaDoAutorNaUnidade(propostas, userId, unidadeId, new Set(["Aceita"]));
}

/**
 * Registro na carteira: RE vigente, ou autor de proposta Em análise/Aceita (acompanhamento após redistribuição).
 */
export async function assertCarteiraParaRegistrarNaUnidade(
  userId: number,
  unidadeId: number,
  criarErro: (message: string, status: number) => Error,
): Promise<void> {
  const perm = await resolverPermissoesUsuario(userId);
  if (temPermissao(perm, "usuarios", "criar")) return;
  if (temPermissao(perm, "negociacoes", "editar") && !temPermissao(perm, "atendimentos", "criar")) {
    return;
  }
  if (await atendenteAutorPropostaAtivaNaUnidadeDb(userId, unidadeId)) {
    return;
  }
  const vigente = await openAssignmentForUnit(unidadeId);
  if (vigente && vigente.atendenteId !== userId) {
    throw criarErro(MENSAGEM_COBRANCA_FORA_DA_CARTEIRA, 403);
  }
}
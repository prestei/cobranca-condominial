import { escopoCondominios, type Cadastros } from "@/data/catalogo";
import { atendimentoComRetornoAberto } from "@/shared/lib/fila-helpers";
import { permissoesDoUsuarioId } from "@/lib/permissions/access";
import { usuarioRestritoCarteiraVigente } from "@/lib/permissions/check";

function unidadeIdsNaCarteira(cadastros: Cadastros, userId: number): Set<number> | null {
  const perm = permissoesDoUsuarioId(userId, cadastros);
  if (!usuarioRestritoCarteiraVigente(perm)) return null;
  const ids = new Set<number>();
  for (const item of cadastros.atribuicoesCobranca) {
    if (!item.encerradoEm && item.atendenteId === userId) ids.add(item.unidadeId);
  }
  return ids;
}

/** Carteira vigente ou retorno aberto registrado pelo próprio atendente (ex.: após acordo). */
export function unidadeNoEscopoRetornoOperacional(
  cadastros: Cadastros,
  userId: number,
  unidadeId: number,
): boolean {
  const unidade = cadastros.unidades.find((item) => item.id === unidadeId);
  if (!unidade) return false;
  const condominio = cadastros.condominios.find((item) => item.id === unidade.condominioId);
  if (!condominio || condominio.status !== "Ativo") return false;

  const carteiraIds = unidadeIdsNaCarteira(cadastros, userId);
  if (carteiraIds === null) {
    const idsCondominio = new Set(escopoCondominios(cadastros, userId).map((item) => item.id));
    return idsCondominio.has(unidade.condominioId);
  }
  if (carteiraIds.has(unidadeId)) return true;

  const semResponsavelVigente = !cadastros.atribuicoesCobranca.some(
    (item) => item.unidadeId === unidadeId && !item.encerradoEm,
  );
  if (semResponsavelVigente) return true;

  return cadastros.atendimentos.some(
    (atendimento) =>
      Number(atendimento.unidadeId) === unidadeId &&
      atendimentoComRetornoAberto(atendimento) &&
      atendimento.usuarioId === userId,
  );
}
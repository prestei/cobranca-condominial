import { DecisaoProximoPassoNegociacao } from "@/data/catalogo";
import { prisma } from "@/lib/db/prisma";
import { dateFromIsoDateTime, mapNextStepDecisionToDecisao } from "@/lib/db/mappers";

function texto(value: string | null | undefined): string | null {
  const t = value?.trim();
  return t ? t : null;
}

function decisaoToData(item: DecisaoProximoPassoNegociacao) {
  return {
    id: item.id,
    proposta_id: item.propostaId,
    condominio_id: item.condominioId,
    unidade_id: item.unidadeId,
    usuario_id: item.usuarioId,
    decidido_em: dateFromIsoDateTime(item.decididoEm) ?? new Date(),
    acao: item.acao,
    alvo_analise: texto(item.destinoAnalise) || null,
    rotulo_destino: item.destinoRotulo,
    usuario_responsavel_id: item.responsavelUsuarioId,
    encaminhamento_juridico_id: texto(item.encaminhamentoJuridicoId) || null,
    observacoes: texto(item.observacoes),
    chave_idempotencia: item.idempotencyKey,
  };
}

export async function findNextStepDecisionByProposalId(
  proposalId: number,
): Promise<DecisaoProximoPassoNegociacao | null> {
  const row = await prisma.negociacao_proximo_passo.findUnique({ where: { proposta_id: proposalId } });
  return row ? mapNextStepDecisionToDecisao(row) : null;
}

export async function findNextStepDecisionByIdempotencyKey(
  idempotencyKey: string,
): Promise<DecisaoProximoPassoNegociacao | null> {
  const row = await prisma.negociacao_proximo_passo.findUnique({ where: { chave_idempotencia: idempotencyKey } });
  return row ? mapNextStepDecisionToDecisao(row) : null;
}

export async function listNextStepDecisionsByUnit(unitId: number): Promise<DecisaoProximoPassoNegociacao[]> {
  const rows = await prisma.negociacao_proximo_passo.findMany({
    where: { unidade_id: unitId },
    orderBy: { decidido_em: "asc" },
  });
  return rows.map(mapNextStepDecisionToDecisao);
}

export async function createNextStepDecision(
  item: DecisaoProximoPassoNegociacao,
): Promise<DecisaoProximoPassoNegociacao> {
  const row = await prisma.negociacao_proximo_passo.create({ data: decisaoToData(item) });
  return mapNextStepDecisionToDecisao(row);
}
import { formatarMoeda, type Cadastros, type PropostaNegociacao, type Unidade } from "@/data/catalogo";
import { propostaContaComoNegociacaoCriada } from "@/shared/lib/proposta-helpers";

function maiorDataIso(a: string | null | undefined, b: string | null | undefined): string | null {
  const left = a?.trim() || "";
  const right = b?.trim() || "";
  if (!left) return right || null;
  if (!right) return left;
  return left.localeCompare(right) >= 0 ? left : right;
}
import { unidadeEmNegociacaoOperacionalFromUnidade } from "@/lib/debitos/settlement-rules";

type SituacaoFilaReflexo = "Novo" | "Em cobrança" | "Em negociação" | "Revisar situação";

/** Status da proposta que mantém o caso em «Em negociação» na fila de atendimentos (≠ status da proposta na UI). */
export const STATUS_PROPOSTA_REFLETE_EM_NEGOCIACAO_FILA = ["Pendente", "Em análise"] as const;

export type FilaNegociacaoResumo = {
  propostaId: string;
  statusProposta: string;
  valorProposto: string;
  indicador: string;
};

export function propostaEmFluxoAtendimento(status: string): boolean {
  const norm = status.trim();
  return (STATUS_PROPOSTA_REFLETE_EM_NEGOCIACAO_FILA as readonly string[]).includes(norm);
}

export function rotuloIndicadorNegociacaoFila(status: string): string {
  const norm = status.trim();
  if (norm === "Em análise" || norm === "Pendente") return "Proposta em análise";
  if (norm === "Aceita") return "Acordo confirmado";
  if (norm === "Recusada") return "Proposta recusada";
  if (norm === "Cancelada") return "Proposta cancelada";
  return `Proposta: ${norm || "—"}`;
}

export function propostasDaUnidadeOrdenadas(
  cadastros: Pick<Cadastros, "propostasNegociacao">,
  unidadeId: number,
): PropostaNegociacao[] {
  return cadastros.propostasNegociacao
    .filter((item) => item.unidadeId === unidadeId)
    .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm) || b.id.localeCompare(a.id));
}

export function propostaMaisRecenteUnidade(
  cadastros: Pick<Cadastros, "propostasNegociacao">,
  unidadeId: number,
): PropostaNegociacao | null {
  return propostasDaUnidadeOrdenadas(cadastros, unidadeId)[0] ?? null;
}

export function unidadeTemPropostaEmFluxoAtendimento(
  cadastros: Pick<Cadastros, "propostasNegociacao">,
  unidadeId: number,
): boolean {
  return cadastros.propostasNegociacao.some(
    (item) => item.unidadeId === unidadeId && propostaEmFluxoAtendimento(item.status),
  );
}

/** Proposta ativa em fluxo (Em análise / Pendente) mais recente — para indicador visual na fila. */
export function propostaVigenteIndicadorFila(
  cadastros: Pick<Cadastros, "propostasNegociacao">,
  unidadeId: number,
): PropostaNegociacao | null {
  for (const proposta of propostasDaUnidadeOrdenadas(cadastros, unidadeId)) {
    if (!propostaContaComoNegociacaoCriada(proposta)) continue;
    if (propostaEmFluxoAtendimento(proposta.status)) return proposta;
  }
  return null;
}

/** Data/hora do último evento de negociação relevante (criação ou confirmação de acordo). */
export function dataHoraUltimoEventoNegociacaoUnidade(
  cadastros: Pick<Cadastros, "propostasNegociacao">,
  unidadeId: number,
): string | null {
  let max: string | null = null;
  for (const proposta of propostasDaUnidadeOrdenadas(cadastros, unidadeId)) {
    if (!propostaContaComoNegociacaoCriada(proposta)) continue;
    max = maiorDataIso(max, proposta.criadoEm);
    if (proposta.acordoConfirmadoEm?.trim()) {
      max = maiorDataIso(max, proposta.acordoConfirmadoEm);
    }
  }
  return max;
}

export function consolidarUltimoAtendimentoUnidade(
  cadastros: Pick<Cadastros, "propostasNegociacao">,
  unidadeId: number,
  ultimoRegistroPalitagem: string | null,
): string | null {
  return maiorDataIso(ultimoRegistroPalitagem, dataHoraUltimoEventoNegociacaoUnidade(cadastros, unidadeId));
}

export function resumoNegociacaoFilaUnidade(
  cadastros: Pick<Cadastros, "propostasNegociacao">,
  unidadeId: number,
): FilaNegociacaoResumo | null {
  const proposta = propostaVigenteIndicadorFila(cadastros, unidadeId);
  if (!proposta) return null;
  return {
    propostaId: proposta.id,
    statusProposta: proposta.status,
    valorProposto: proposta.valorProposto,
    indicador: rotuloIndicadorNegociacaoFila(proposta.status),
  };
}

export function textoIndicadorNegociacaoFila(resumo: FilaNegociacaoResumo): string {
  const valor = formatarMoeda(resumo.valorProposto);
  return `${resumo.indicador} · ${valor}`;
}

function unidadeComPalitagemRegistrada(
  cadastros: Pick<Cadastros, "atendimentos">,
  unidadeId: number,
): boolean {
  return cadastros.atendimentos.some(
    (item) => Number(item.unidadeId) === unidadeId && item.dataHora.trim(),
  );
}

function unidadeRequerRevisaoAposPropostaEncerrada(
  cadastros: Cadastros,
  unidadeId: number,
): boolean {
  if (unidadeTemPropostaEmFluxoAtendimento(cadastros, unidadeId)) return false;
  const recente = propostaMaisRecenteUnidade(cadastros, unidadeId);
  if (!recente) return false;
  const encerrada = recente.status === "Recusada" || recente.status === "Cancelada";
  if (!encerrada) return false;
  const temHistoricoAtendimento = cadastros.atendimentos.some(
    (item) => Number(item.unidadeId) === unidadeId && item.dataHora.trim(),
  );
  return temHistoricoAtendimento || Boolean(recente.criadoEm.trim());
}

/**
 * Situação operacional da coluna Situação em `/atendimentos`, refletindo negociações sem confundir com o status da proposta.
 */
export function situacaoOperacionalFilaComNegociacao(
  cadastros: Cadastros,
  unidade: Unidade,
  temAtribuicaoVigente: boolean,
): SituacaoFilaReflexo {
  if (unidadeEmNegociacaoOperacionalFromUnidade(cadastros, unidade)) return "Em negociação";
  if (unidadeTemPropostaEmFluxoAtendimento(cadastros, unidade.id)) return "Em negociação";
  if (unidadeRequerRevisaoAposPropostaEncerrada(cadastros, unidade.id)) return "Revisar situação";
  if (temAtribuicaoVigente) return "Em cobrança";
  if (unidadeComPalitagemRegistrada(cadastros, unidade.id)) return "Em cobrança";
  return "Novo";
}
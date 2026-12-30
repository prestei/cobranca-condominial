import {
  debitoAbertoNaData,
  debitoEmAberto,
  debitoEmAbertoOperacional,
  hojeIso,
  situacaoRetorno,
  unidadeComDebitoOperacional,
  unidadeNaFilaCobrancaAtiva,
  type Atendimento,
  type Cadastros,
  type Debito,
  type Unidade,
} from "@/data/catalogo";
import { debitoInadimplenciaAtiva } from "@/lib/debitos/operational-situation";
import { unidadeEmNegociacaoOperacionalFromUnidade } from "@/lib/debitos/settlement-rules";
import {
  situacaoOperacionalFilaComNegociacao,
  unidadeTemPropostaEmFluxoAtendimento,
} from "@/shared/lib/negociacao-fila-reflexo";

function unidadeTemDebitoOperacionalAberto(
  cadastros: Pick<Cadastros, "debitos">,
  unidadeId: number,
): boolean {
  for (const item of cadastros.debitos) {
    if (item.unidadeId !== unidadeId) continue;
    if (!debitoEmAberto(item)) continue;
    if (debitoEmAbertoOperacional(item)) return true;
  }
  return false;
}

/** Critério de inclusão na fila operacional de `/atendimentos` (cobrança ativa, fora de acordo confirmado / Aceita). */
export function unidadeElegivelFilaAtendimento(
  unidade: Pick<Unidade, "id" | "status" | "situacao">,
  cadastros: Pick<Cadastros, "propostasNegociacao" | "debitos">,
): boolean {
  if (unidade.status === "Inativa") return false;
  if (unidadeEmNegociacaoOperacionalFromUnidade(cadastros as Cadastros, unidade as Unidade)) return false;
  if (unidadeNaFilaCobrancaAtiva(unidade)) return true;
  /** Mesma base do filtro «Inadimplente» em Unidades (débito vencido em aberto, não quitada). */
  return unidadeComDebitoOperacional(
    unidade,
    unidadeTemDebitoOperacionalAberto(cadastros, unidade.id),
  );
}

/** Situação operacional exibida na coluna Situação da fila de atendimentos (distinta de `unit.situacao`). */
export const SITUACOES_FILA_OPERACIONAL = ["Novo", "Em cobrança", "Em negociação", "Revisar situação"] as const;

export type SituacaoFilaOperacional = (typeof SITUACOES_FILA_OPERACIONAL)[number];

export function rotuloSituacaoFila(situacao: string): string {
  return situacao.trim() || "—";
}

export function variantBadgeSituacaoFila(
  situacao: string,
): "primary" | "secondary" | "neutral" | "success" | "error" {
  const label = rotuloSituacaoFila(situacao);
  const canonico = SITUACOES_FILA_OPERACIONAL.includes(label as SituacaoFilaOperacional)
    ? (label as SituacaoFilaOperacional)
    : "Novo";
  switch (canonico) {
    case "Novo":
      return "neutral";
    case "Em cobrança":
      return "secondary";
    case "Em negociação":
      return "success";
    case "Revisar situação":
      return "error";
  }
}

/** Prioridade: negociação → atribuído ou com palitagem → novo na carteira. */
export function situacaoOperacionalFila(
  cadastros: Cadastros,
  unidade: Unidade,
  temAtribuicaoVigente: boolean,
): SituacaoFilaOperacional {
  return situacaoOperacionalFilaComNegociacao(cadastros, unidade, temAtribuicaoVigente);
}

/** Coluna «Último atendimento» em tabelas da fila: data (dd/mm/aaaa) e horário quando persistido no ISO. */
export function formatarDataHoraUltimoAtendimentoFila(iso: string | null | undefined): string {
  if (!iso?.trim()) return "";
  const dataDia = iso.slice(0, 10);
  const hora = iso.includes("T") ? iso.slice(11, 16) : "";
  const [year, month, day] = dataDia.split("-");
  if (!year || !month || !day) return "";
  const data = `${day}/${month}/${year}`;
  if (hora) return `${data} · ${hora}`;
  return data;
}

/** Rótulo compacto na fila do atendente (hoje = só hora; ontem; demais = data sem hora). */
export function formatarDataHoraLista(iso: string | null | undefined): string {
  if (!iso?.trim()) return "";
  const dataDia = iso.slice(0, 10);
  const hora = iso.includes("T") ? iso.slice(11, 16) : "";
  const hoje = hojeIso();

  if (dataDia === hoje) {
    return hora && hora !== "00:00" ? hora : "";
  }

  const [y, m, d] = dataDia.split("-");
  const [hy, hm, hd] = hoje.split("-");
  if (y && m && d && hy && hm && hd) {
    const alvo = new Date(Number(y), Number(m) - 1, Number(d));
    const ref = new Date(Number(hy), Number(hm) - 1, Number(hd));
    const diffDias = Math.round((alvo.getTime() - ref.getTime()) / 86_400_000);
    if (diffDias === -1) return "Ontem";
  }

  const [year, month, day] = dataDia.split("-");
  if (!year || !month || !day) return "";
  return `${day}/${month}/${year}`;
}

/** Rótulo amigável para a coluna «Próximo retorno» (ex.: «Hoje, 15:00»). */
export function formatarProximoRetorno(dataIso: string | null | undefined): string {
  if (!dataIso?.trim()) return "—";
  const situacao = situacaoRetorno(dataIso);
  const [, timePart] = dataIso.split("T");
  const hora = timePart?.slice(0, 5);

  if (situacao === "hoje") {
    return hora && hora !== "00:00" ? `Hoje, ${hora}` : "Hoje";
  }
  if (situacao === "atrasado") {
    return hora && hora !== "00:00" ? `Atrasado · ${hora}` : "Atrasado";
  }

  const hoje = hojeIso();
  const [y, m, d] = dataIso.slice(0, 10).split("-");
  const [hy, hm, hd] = hoje.split("-");
  if (y && m && d && hy && hm && hd) {
    const alvo = new Date(Number(y), Number(m) - 1, Number(d));
    const ref = new Date(Number(hy), Number(hm) - 1, Number(hd));
    const diffDias = Math.round((alvo.getTime() - ref.getTime()) / 86_400_000);
    if (diffDias === 1) return hora && hora !== "00:00" ? `Amanhã, ${hora}` : "Amanhã";
    if (diffDias === -1) return hora && hora !== "00:00" ? `Ontem, ${hora}` : "Ontem";
  }

  const [year, month, day] = dataIso.slice(0, 10).split("-");
  if (!year || !month || !day) return dataIso;
  const data = `${day}/${month}/${year}`;
  return hora && hora !== "00:00" ? `${data} · ${hora}` : data;
}

/** Débitos da unidade que compõem a inadimplência ativa na fila (mesma base do total da coluna). */
export function debitosInadimplenciaAtivaUnidade(cadastros: Cadastros, unidadeId: number): Debito[] {
  const dataBase = hojeIso();
  return cadastros.debitos
    .filter(
      (item) =>
        item.unidadeId === unidadeId &&
        debitoInadimplenciaAtiva(item) &&
        debitoAbertoNaData(item, dataBase),
    )
    .sort((a, b) => {
      const porVencimento = a.dataVencimento.localeCompare(b.dataVencimento);
      if (porVencimento !== 0) return porVencimento;
      return a.id - b.id;
    });
}

/** Subconjunto elegível para nova proposta (status em aberto na cobrança). */
export function debitosAbertosParaProposta(cadastros: Cadastros, unidadeId: number): Debito[] {
  return debitosInadimplenciaAtivaUnidade(cadastros, unidadeId).filter(debitoEmAberto);
}

/** Unidade com proposta em análise ou pendente (recorte «Com proposta» na fila do atendente). */
export function unidadeComPropostaEmAnalise(
  cadastros: Pick<Cadastros, "propostasNegociacao">,
  unidadeId: number,
): boolean {
  return unidadeTemPropostaEmFluxoAtendimento(cadastros, unidadeId);
}

/** Sem palitagem nem proposta — destaque tipo conversa não lida na fila do atendente. */
export function unidadeAguardandoPrimeiroContato(
  cadastros: Pick<Cadastros, "propostasNegociacao">,
  unidadeId: number,
  ultimoAtendimento: string | null | undefined,
): boolean {
  if (ultimoAtendimento?.trim()) return false;
  return !cadastros.propostasNegociacao.some((item) => item.unidadeId === unidadeId);
}

export function atendimentoComRetornoAberto(
  atendimento: Pick<Atendimento, "dataProximaAcao" | "retornoConcluidoEm">,
): boolean {
  if (!atendimento.dataProximaAcao.trim()) return false;
  return !atendimento.retornoConcluidoEm?.trim();
}

export function unidadeIdsComRetornoAberto(cadastros: Cadastros): Set<number> {
  const ids = new Set<number>();
  for (const atendimento of cadastros.atendimentos) {
    if (!atendimentoComRetornoAberto(atendimento)) continue;
    ids.add(Number(atendimento.unidadeId));
  }
  return ids;
}

const BLOCO_PLACEHOLDER = /^[-—–]$/;

/** Ignora bloco vazio ou travessão usado como placeholder em importações/planilhas. */
export function blocoUnidadeParaRotulo(bloco?: string | null): string | null {
  const texto = bloco?.trim() ?? "";
  if (!texto || BLOCO_PLACEHOLDER.test(texto)) return null;
  return texto;
}

export function rotuloIdentificacaoUnidade(
  identificacao: string,
  bloco?: string | null,
  opts?: { separador?: " · " | " - " },
): string {
  const id = identificacao.trim();
  const blocoRotulo = blocoUnidadeParaRotulo(bloco);
  const separador = opts?.separador ?? " · ";
  if (blocoRotulo) return `${id}${separador}${blocoRotulo}`;
  return id || "—";
}
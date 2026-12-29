import {
  debitoAbertoNaData,
  debitoPrescrito,
  type Cadastros,
  type Debito,
} from "@/data/catalogo";
import { debitoInadimplenciaAtiva, idsDebitosEmNegociacaoAtiva } from "@/lib/debitos/operational-situation";
import { debitoEmNegociacaoPainel } from "@/lib/debitos/settlement-rules";

export type SituacaoPainelId = "em_aberto" | "em_negociacao" | "quitadas" | "prescritas";

/** Recorte da listagem de inadimplência (abas acima da tabela). */
export type RecorteListagemInadimplenciaId = SituacaoPainelId | "historico";

/** Abas visíveis na listagem (sem Histórico). */
export const RECORTES_LISTAGEM_INADIMPLENCIA: RecorteListagemInadimplenciaId[] = [
  "em_aberto",
  "em_negociacao",
  "quitadas",
  "prescritas",
];

function debitoQuitadoNaData(item: Debito, dataBase: string) {
  return item.status === "Pago" && Boolean(item.dataPagamento) && item.dataPagamento <= dataBase;
}

export type ClassificacaoDebitoPainel = SituacaoPainelId | null;

/** Classifica um débito na data-base em uma fatia do painel (mutuamente exclusivo). */
export function classificarDebitoSituacaoPainel(
  item: Debito,
  dataBase: string,
  cadastros: Cadastros,
  debitoIdsEmNegociacaoAtiva?: Set<number>,
): ClassificacaoDebitoPainel {
  if (debitoQuitadoNaData(item, dataBase)) return "quitadas";
  if (!debitoAbertoNaData(item, dataBase)) return null;

  const emNegociacaoIds =
    debitoIdsEmNegociacaoAtiva ?? idsDebitosEmNegociacaoAtiva(cadastros.propostasNegociacao);
  // Acordo formalizado / fila de negociação prevalece sobre prescrição (T24/T25), como na fila e em operational-situation.
  if (
    debitoInadimplenciaAtiva(item) &&
    debitoEmNegociacaoPainel(item, cadastros, emNegociacaoIds)
  ) {
    return "em_negociacao";
  }
  if (debitoPrescrito(item)) return "prescritas";
  if (!debitoInadimplenciaAtiva(item)) return null;
  return "em_aberto";
}

const ROTULOS: Record<SituacaoPainelId, string> = {
  em_aberto: "Em aberto",
  em_negociacao: "Em negociação",
  quitadas: "Quitadas",
  prescritas: "Prescritas",
};

export const ROTULOS_RECORTE_LISTAGEM: Record<RecorteListagemInadimplenciaId, string> = {
  ...ROTULOS,
  historico: "Histórico",
};

/** Classifica o recorte da listagem; **Histórico** reúne registros fora das quatro situações operacionais. */
export function recorteListagemInadimplencia(
  item: Debito,
  dataBase: string,
  cadastros: Cadastros,
): RecorteListagemInadimplenciaId {
  const situacao = classificarDebitoSituacaoPainel(item, dataBase, cadastros);
  return situacao ?? "historico";
}

export function filtrarDebitosPorRecorteListagem(
  itens: Debito[],
  recorte: RecorteListagemInadimplenciaId,
  dataBase: string,
  cadastros: Cadastros,
): Debito[] {
  return itens.filter((item) => recorteListagemInadimplencia(item, dataBase, cadastros) === recorte);
}
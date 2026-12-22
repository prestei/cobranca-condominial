import {
  type Cadastros,
  type Debito,
  type PropostaNegociacao,
  somaHonorariosDebitosCentavos,
} from "@/data/catalogo";
import { calcularResumoAcordo } from "@/lib/acordos/resumo";
import { propostaAcordoQuitado } from "@/lib/negociacoes/helpers";
import { centavosMonetarios } from "@/lib/negociacoes/parcelamento";
import { propostaContaComoNegociacaoCriada } from "@/shared/lib/proposta-helpers";
import { contatoResponsavelDaUnidade } from "@/shared/lib/contato-responsavel";
import { COLUNAS_LANCAMENTOS_MENSAIS, type LinhaLancamentosMensais } from "@/lib/relatorios/lancamentos-mensais/colunas";

/** Percentual de honorários exibido na planilha operacional (coluna «%»). */
export const PERCENTUAL_HONORARIO_PLANILHA = 0.2;

function numeroPlanilha(valor: string | undefined | null): number {
  const texto = (valor ?? "").trim();
  if (!texto) return 0;
  const n = Number(texto.replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

function debitosDaProposta(cadastros: Pick<Cadastros, "debitos">, proposta: PropostaNegociacao): Debito[] {
  const ids = new Set(proposta.debitoIds);
  return cadastros.debitos.filter((item) => ids.has(item.id));
}

function valorHonorarioLinha(proposta: PropostaNegociacao, debitos: Debito[]): number {
  const honorDebitosCent = somaHonorariosDebitosCentavos(debitos);
  if (honorDebitosCent > 0) return honorDebitosCent / 100;
  const entrada = numeroPlanilha(proposta.valorEntrada);
  if (entrada > 0) return entrada;
  const base = numeroPlanilha(proposta.valorDividaOriginal || proposta.valorDividaAtualizada);
  if (base <= 0) return 0;
  return Math.round(base * PERCENTUAL_HONORARIO_PLANILHA * 100) / 100;
}

function situacaoPlanilha(
  proposta: PropostaNegociacao,
  cadastros: Pick<Cadastros, "parcelasAcordo" | "pagamentosAcordo">,
): string {
  if (proposta.status !== "Aceita") return "";
  const parcelas = cadastros.parcelasAcordo.filter((item) => item.propostaId === proposta.id);
  const pagamentos = cadastros.pagamentosAcordo.filter((item) => item.propostaId === proposta.id);
  const resumo = calcularResumoAcordo(proposta, parcelas, pagamentos);
  if (propostaAcordoQuitado(proposta, resumo)) return "PAGO ";
  return "Aguardando";
}

function observacaoPlanilha(proposta: PropostaNegociacao): string {
  const obs = proposta.observacoes?.trim();
  if (obs) return obs;
  const termos = proposta.termosAprovados?.trim();
  if (termos) return termos.split("\n")[0]?.trim() ?? "";
  return "";
}

function lancadoPlanilha(proposta: PropostaNegociacao): string {
  return proposta.homologatedAt?.trim() ? "OK" : "";
}

export function montarLinhaLancamentosMensais(
  proposta: PropostaNegociacao,
  cadastros: Cadastros,
): LinhaLancamentosMensais | null {
  if (!propostaContaComoNegociacaoCriada(proposta)) return null;

  const condominio = cadastros.condominios.find((item) => item.id === proposta.condominioId);
  const unidade = cadastros.unidades.find((item) => item.id === proposta.unidadeId);
  if (!condominio || !unidade) return null;

  const debitos = debitosDaProposta(cadastros, proposta);
  const condomino = contatoResponsavelDaUnidade(cadastros, proposta.unidadeId).nome.trim();
  const valorDebito = numeroPlanilha(proposta.valorDividaOriginal || proposta.valorDividaAtualizada);
  const valorHonorario = valorHonorarioLinha(proposta, debitos);
  const valorAcordo = numeroPlanilha(proposta.valorProposto);

  return [
    condominio.nome.trim(),
    condomino,
    unidade.identificacao.trim(),
    valorDebito,
    PERCENTUAL_HONORARIO_PLANILHA,
    valorHonorario,
    valorAcordo,
    situacaoPlanilha(proposta, cadastros),
    observacaoPlanilha(proposta),
    lancadoPlanilha(proposta),
  ];
}

export function ordenarPropostasPlanilha(a: PropostaNegociacao, b: PropostaNegociacao, cadastros: Cadastros): number {
  const nomeA = cadastros.condominios.find((c) => c.id === a.condominioId)?.nome ?? "";
  const nomeB = cadastros.condominios.find((c) => c.id === b.condominioId)?.nome ?? "";
  const cmp = nomeA.localeCompare(nomeB, "pt-BR", { sensitivity: "base" });
  if (cmp !== 0) return cmp;
  const unA = cadastros.unidades.find((u) => u.id === a.unidadeId)?.identificacao ?? "";
  const unB = cadastros.unidades.find((u) => u.id === b.unidadeId)?.identificacao ?? "";
  const cmpUn = unA.localeCompare(unB, "pt-BR", { sensitivity: "base", numeric: true });
  if (cmpUn !== 0) return cmpUn;
  return a.id - b.id;
}

export function montarMatrizLancamentosMensais(
  propostas: PropostaNegociacao[],
  cadastros: Cadastros,
): LinhaLancamentosMensais[] {
  const ordenadas = [...propostas].sort((a, b) => ordenarPropostasPlanilha(a, b, cadastros));
  const linhas: LinhaLancamentosMensais[] = [];
  for (const proposta of ordenadas) {
    const linha = montarLinhaLancamentosMensais(proposta, cadastros);
    if (linha) linhas.push(linha);
  }
  return linhas;
}

export function cabecalhoLancamentosMensais(): string[] {
  return [...COLUNAS_LANCAMENTOS_MENSAIS];
}

/** Garante que valor monetário da planilha bate com centavos internos ao montar textos. */
export function valorDebitoCoerente(proposta: PropostaNegociacao): boolean {
  const raw = proposta.valorDividaOriginal || proposta.valorDividaAtualizada || "0";
  return centavosMonetarios(raw) >= 0;
}
import {
  formatarMoeda,
  type AcaoProximoPassoNegociacao,
  type Cadastros,
  type DestinoAnaliseNegociacao,
  type PropostaNegociacao,
} from "@/data/catalogo";
import { calcularResumoAcordo, type ResumoAcordo } from "@/lib/acordos/resumo";
import {
  centavosMonetarios,
  distribuirValorEmParcelas,
  valorLiquidoParaParcelamento,
} from "@/lib/negociacoes/parcelamento";
import type { AcaoPermissao, PermissoesCargo } from "@/lib/permissions/modulos";
import { temPermissao } from "@/lib/permissions/check";
import { contatoResponsavelDaUnidade } from "@/shared/lib/contato-responsavel";

/** Saldo restante em centavos (mesma regra de `calcularResumoAcordo`). */
function saldoEmCentavos(valor: string): number {
  const n = Number(String(valor).replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

/**
 * Proposta com acordo quitado: status Aceita e saldo restante zerado
 * com base apenas em pagamentos Confirmados (T16).
 */
export function propostaAcordoQuitado(
  proposta: PropostaNegociacao,
  resumo: ResumoAcordo | undefined,
): boolean {
  if (proposta.status !== "Aceita") return false;
  if (!resumo) return false;
  return saldoEmCentavos(resumo.saldoRestante) === 0;
}

export function resumoAcordoPropostaEmCadastros(
  proposta: PropostaNegociacao,
  cadastros: Pick<Cadastros, "parcelasAcordo" | "pagamentosAcordo">,
): ResumoAcordo | undefined {
  if (proposta.status !== "Aceita") return undefined;
  const parcelas = cadastros.parcelasAcordo.filter((item) => item.propostaId === proposta.id);
  const pagamentos = cadastros.pagamentosAcordo.filter((item) => item.propostaId === proposta.id);
  return calcularResumoAcordo(proposta, parcelas, pagamentos);
}

export const MENSAGEM_AVISO_MINUTA_SEM_PARCELAS =
  "Não há parcelas no cronograma. A minuta pode sair sem os valores de parcelamento — cadastre as parcelas antes de gerar ou edite o termo depois. Você pode continuar o fluxo normalmente.";

/** Indica se o termo provavelmente ficará sem dados de parcelas (cronograma vazio, saldo a parcelar). */
export function exibirAvisoMinutaSemParcelasCronograma(
  proposta: PropostaNegociacao,
  resumo?: ResumoAcordo | null,
): boolean {
  if (proposta.status !== "Aceita") return false;
  if ((proposta.quantidadeParcelas ?? 0) > 0) return false;

  let valorParcelavelCent = 0;
  let parcelasTotal = 0;

  if (resumo) {
    parcelasTotal = resumo.parcelasTotal;
    valorParcelavelCent = centavosMonetarios(resumo.valorParcelavel);
  } else {
    try {
      valorParcelavelCent = centavosMonetarios(
        valorLiquidoParaParcelamento(proposta.valorProposto, proposta.valorEntrada),
      );
    } catch {
      return false;
    }
  }

  if (parcelasTotal > 0) return false;
  return valorParcelavelCent > 0;
}

export type VariantBadgeStatusPropostaNegociacao = "success" | "secondary" | "error" | "neutral";

const VARIANT_BADGE_STATUS_PROPOSTA: Record<string, VariantBadgeStatusPropostaNegociacao> = {
  Aceita: "success",
  "Em análise": "secondary",
  Recusada: "error",
  Cancelada: "neutral",
};

/** Selo exibido na UI; acordo quitado não altera o status gravado (continua Aceita). */
export function rotuloStatusExibicaoPropostaNegociacao(
  proposta: PropostaNegociacao,
  resumo?: ResumoAcordo | null,
  opcoes?: { rotuloAceita?: string },
): string {
  if (propostaAcordoQuitado(proposta, resumo ?? undefined)) return "Quitada";
  if (proposta.status === "Aceita" && opcoes?.rotuloAceita) return opcoes.rotuloAceita;
  return proposta.status;
}

export function variantBadgeStatusPropostaNegociacao(
  proposta: PropostaNegociacao,
  resumo?: ResumoAcordo | null,
): VariantBadgeStatusPropostaNegociacao {
  if (propostaAcordoQuitado(proposta, resumo ?? undefined)) return "success";
  return VARIANT_BADGE_STATUS_PROPOSTA[proposta.status] ?? "secondary";
}

/** Indica se a negociação exige intervenção do advogado para análise jurídica. */
export function negociacaoExigeIntervencaoAdvogado(
  proposta: PropostaNegociacao,
  resumo?: ResumoAcordo | null,
): boolean {
  if (proposta.assuncaoJuridicaEm?.trim()) return false;

  if (proposta.status === "Em análise") return true;

  if (proposta.status === "Aceita" && resumo) {
    if (resumo.parcelasVencidas > 0) return true;
    if (resumo.potencialDescumprimento) return true;
  }

  return false;
}

export function propostaJaAssumidaJuridicamente(proposta: PropostaNegociacao): boolean {
  return Boolean(proposta.assuncaoJuridicaEm?.trim());
}

export type StatusPropostaDecisao = "Aceita" | "Recusada" | "Cancelada";

const ACAO_POR_STATUS: Record<StatusPropostaDecisao, AcaoPermissao> = {
  Aceita: "confirmar",
  Recusada: "recusar",
  Cancelada: "cancelar",
};

const MENSAGEM_POR_STATUS: Record<StatusPropostaDecisao, string> = {
  Aceita: "Sem permissão para confirmar o acordo.",
  Recusada: "Sem permissão para recusar a proposta.",
  Cancelada: "Sem permissão para cancelar a proposta.",
};

export function acaoNegociacoesParaStatusProposta(status: string): AcaoPermissao | null {
  if (status === "Aceita" || status === "Recusada" || status === "Cancelada") {
    return ACAO_POR_STATUS[status];
  }
  return null;
}

export function podeDecidirStatusProposta(permissoes: PermissoesCargo, status: string): boolean {
  const acao = acaoNegociacoesParaStatusProposta(status);
  return acao != null && temPermissao(permissoes, "negociacoes", acao);
}

export function podeDecidirPropostaEmAnalise(permissoes: PermissoesCargo): boolean {
  return (Object.values(ACAO_POR_STATUS) as AcaoPermissao[]).some((acao) =>
    temPermissao(permissoes, "negociacoes", acao),
  );
}

export function mensagemSemPermissaoDecisaoProposta(status: string): string {
  if (status === "Aceita" || status === "Recusada" || status === "Cancelada") {
    return MENSAGEM_POR_STATUS[status];
  }
  return "Sem permissão para alterar o status da proposta.";
}

export type PropostaNegociacaoResumoCampos = {
  devedorNome: string;
  descontoConcedido: string;
  descontoPercent: string;
  valorParcelaIndicativo: string;
};

function deCentavos(c: number): string {
  return (c / 100).toFixed(2);
}

/** Campos derivados do resumo (cliente ou servidor), a partir dos cadastros já carregados. */
export function montarResumoCamposProposta(
  proposta: PropostaNegociacao,
  cadastros: Cadastros,
): PropostaNegociacaoResumoCampos {
  const nomeResponsavel = contatoResponsavelDaUnidade(cadastros, proposta.unidadeId).nome;
  const devedor = nomeResponsavel || "—";

  const atualizadoCent = centavosMonetarios(proposta.valorDividaAtualizada || "0");
  const propostoCent = centavosMonetarios(proposta.valorProposto);
  const descontoCent = Math.max(0, atualizadoCent - propostoCent);
  const descontoPercent =
    atualizadoCent > 0 ? ((descontoCent / atualizadoCent) * 100).toFixed(2) : "0.00";

  const qtdParcelas = proposta.quantidadeParcelas && proposta.quantidadeParcelas > 0 ? proposta.quantidadeParcelas : null;
  let valorParcelaIndicativo = "—";
  if (qtdParcelas != null) {
    try {
      const liquido = valorLiquidoParaParcelamento(proposta.valorProposto, proposta.valorEntrada);
      const parcelas = distribuirValorEmParcelas(liquido, qtdParcelas);
      valorParcelaIndicativo = formatarMoeda(parcelas[0] ?? "0.00");
    } catch {
      valorParcelaIndicativo = "—";
    }
  }

  return {
    devedorNome: devedor,
    descontoConcedido: formatarMoeda(deCentavos(descontoCent)),
    descontoPercent,
    valorParcelaIndicativo,
  };
}

export type TextoTermosAcordoResumoInput = {
  proposta: PropostaNegociacao;
  cadastros: Cadastros;
  condominioNome: string;
  unidadeIdentificacao: string;
};

/** Texto padrão dos termos ao confirmar acordo (resumo da proposta, editável na UI). */
export function montarTextoTermosAcordoResumo({
  proposta,
  cadastros,
  condominioNome,
  unidadeIdentificacao,
}: TextoTermosAcordoResumoInput): string {
  const resumo = montarResumoCamposProposta(proposta, cadastros);
  const linhas: string[] = [
    `Condomínio: ${condominioNome}`,
    `Unidade: ${unidadeIdentificacao}`,
    `Devedor: ${resumo.devedorNome}`,
  ];

  if (proposta.valorDividaOriginal?.trim()) {
    linhas.push(`Valor original da dívida: ${formatarMoeda(proposta.valorDividaOriginal)}`);
  }
  if (proposta.valorDividaAtualizada?.trim()) {
    linhas.push(`Valor atualizado: ${formatarMoeda(proposta.valorDividaAtualizada)}`);
  }

  const descontoCent = Math.max(
    0,
    centavosMonetarios(proposta.valorDividaAtualizada || "0") - centavosMonetarios(proposta.valorProposto),
  );
  if (descontoCent > 0) {
    linhas.push(`Desconto concedido: ${resumo.descontoConcedido} (${resumo.descontoPercent}%)`);
  }

  linhas.push(`Valor negociado: ${formatarMoeda(proposta.valorProposto)}`);

  const entrada = proposta.valorEntrada?.trim() ? proposta.valorEntrada : "0.00";
  if (centavosMonetarios(entrada) > 0) {
    linhas.push(`Entrada: ${formatarMoeda(entrada)}`);
  }

  if (proposta.quantidadeParcelas != null && proposta.quantidadeParcelas > 0) {
    linhas.push(`Parcelas: ${proposta.quantidadeParcelas}`);
    if (resumo.valorParcelaIndicativo !== "—") {
      linhas.push(`Valor por parcela (indicativo): ${resumo.valorParcelaIndicativo}`);
    }
  }

  if (proposta.observacoes?.trim()) {
    linhas.push(`Observações: ${proposta.observacoes.trim()}`);
  }

  return linhas.join("\n");
}

/** Rótulo da ação para UI e histórico (pt-BR). */
export function rotuloAcaoProximoPassoNegociacao(acao: AcaoProximoPassoNegociacao): string {
  switch (acao) {
    case "forward_negotiation_queue":
      return "Encaminhar para negociação";
    case "continue_service":
      return "Continuar atendimento";
    case "forward_analysis":
      return "Encaminhar para análise";
    default:
      return acao;
  }
}

export function rotuloDestinoAnalise(destino: DestinoAnaliseNegociacao): string {
  switch (destino) {
    case "lawyer_negotiation":
      return "Análise do advogado responsável";
    case "juridico":
      return "Encaminhamento jurídico";
    default:
      return destino;
  }
}

/** Valida combinação ação + destino de análise. */
export function validarCombinacaoProximoPasso(
  acao: string,
  destinoAnalise?: string,
): { ok: true; acao: AcaoProximoPassoNegociacao; destinoAnalise?: DestinoAnaliseNegociacao } | { ok: false; mensagem: string } {
  if (acao === "forward_negotiation_queue" || acao === "continue_service") {
    if (destinoAnalise?.trim()) {
      return { ok: false, mensagem: "Destino de análise só se aplica à opção Encaminhar para análise." };
    }
    return { ok: true, acao };
  }
  if (acao === "forward_analysis") {
    const destino = destinoAnalise?.trim();
    if (destino !== "lawyer_negotiation" && destino !== "juridico") {
      return { ok: false, mensagem: "Selecione o destino da análise." };
    }
    return { ok: true, acao, destinoAnalise: destino };
  }
  return { ok: false, mensagem: "Ação de próximo passo inválida." };
}

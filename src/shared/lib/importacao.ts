import type { LinhaConferencia, SituacaoLinhaImportacao } from "@/shared/types/import-center";
import type {
  IndicadorPreVisualizacaoImportacao,
  LinhaPreVisualizacaoSerializada,
} from "@/shared/types/import-preview";
import type { SituacaoImportacao } from "@/shared/types/import-status";
import type { ResultadoValidacaoImportacao } from "@/shared/types/import-validation";

export const SITUACOES_IMPORTACAO_UI = [
  "Em processamento",
  "Aguardando conferencia",
  "Aguardando aprovacao",
  "Aprovada",
  "Concluida",
  "Concluida parcialmente",
  "Cancelada",
  "Rejeitada",
  "Falhou",
] as const satisfies readonly SituacaoImportacao[];

const LEGADO_PARA_SITUACAO: Record<string, SituacaoImportacao> = {
  Processando: "Em processamento",
  Erro: "Falhou",
};

export function normalizarSituacaoImportacao(status: string): SituacaoImportacao {
  const trimmed = status.trim();
  if ((SITUACOES_IMPORTACAO_UI as readonly string[]).includes(trimmed)) {
    return trimmed as SituacaoImportacao;
  }
  return LEGADO_PARA_SITUACAO[trimmed] ?? "Em processamento";
}

export function importacaoConcluidaOuParcial(status: string): boolean {
  const sit = normalizarSituacaoImportacao(status);
  return sit === "Concluida" || sit === "Concluida parcialmente" || sit === "Aprovada";
}

/** Rascunhos de prévia não entram no histórico — só importações concluídas ou com desfecho final. */
export function importacaoExibeNoHistorico(status: string): boolean {
  const sit = normalizarSituacaoImportacao(status);
  return (
    sit !== "Em processamento" && sit !== "Aguardando conferencia" && sit !== "Aguardando aprovacao"
  );
}

export const SITUACOES_IMPORTACAO_FILTRO = SITUACOES_IMPORTACAO_UI.filter((item) =>
  importacaoExibeNoHistorico(item),
);

export function rotuloSituacaoImportacao(status: string): string {
  const sit = normalizarSituacaoImportacao(status);
  const rotulos: Record<SituacaoImportacao, string> = {
    "Em processamento": "Em processamento",
    "Aguardando conferencia": "Em conferência",
    "Aguardando aprovacao": "Em conferência",
    Aprovada: "Aprovada",
    Concluida: "Concluída",
    "Concluida parcialmente": "Concluída parcialmente",
    Cancelada: "Cancelada",
    Rejeitada: "Rejeitada",
    Falhou: "Falhou",
  };
  return rotulos[sit] ?? status;
}

export function badgeVariantSituacaoImportacao(
  status: string,
): "primary" | "success" | "error" | "secondary" | "neutral" {
  const sit = normalizarSituacaoImportacao(status);
  switch (sit) {
    case "Em processamento":
    case "Aguardando conferencia":
    case "Aguardando aprovacao":
      return "primary";
    case "Aprovada":
    case "Concluida":
      return "success";
    case "Concluida parcialmente":
      return "neutral";
    case "Falhou":
    case "Rejeitada":
      return "error";
    case "Cancelada":
    default:
      return "secondary";
  }
}

/** Correspondência exata com débito já salvo (mesma unidade e chave natural). */
export function linhaJaNaBase(item: Pick<LinhaConferencia, "situacao">): boolean {
  return item.situacao === "duplicado";
}

export function situacaoPermiteIgnorarNaPrevia(situacao: SituacaoLinhaImportacao, ignoradoLocal?: boolean): boolean {
  if (ignoradoLocal) return true;
  return situacao === "duplicado" || situacao === "manual_protegido";
}

export function indicadorLinhaPreVisualizacao(
  item: Pick<LinhaConferencia, "situacao" | "validacao">,
): IndicadorPreVisualizacaoImportacao {
  if (item.situacao === "erro") return "erro";
  const motor: ResultadoValidacaoImportacao | undefined = item.validacao?.resultado;
  if (motor === "erro") return "erro";
  /** Igual ao cadastro: será pulado na gravação, mas os dados do arquivo estão ok. */
  if (item.situacao === "duplicado") return "valido";
  if (item.situacao === "manual_protegido" || item.situacao === "revisao" || motor === "atencao") {
    return "atencao";
  }
  if (item.situacao === "ignorado") return "atencao";
  return "valido";
}

export function mensagensLinhaPreVisualizacao(
  item: Pick<LinhaConferencia, "mensagem" | "validacao">,
): string[] {
  const mensagens: string[] = [];
  if (item.mensagem?.trim()) mensagens.push(item.mensagem.trim());
  for (const inc of item.validacao?.inconsistencias ?? []) {
    mensagens.push(inc.mensagem);
  }
  return [...new Set(mensagens)];
}

export function valoresEditadosDaLinha(
  item: Pick<LinhaPreVisualizacaoSerializada, "correcoes" | "resumo">,
): Record<string, string> | undefined {
  if (!item.correcoes?.length) return undefined;
  const editados: Record<string, string> = {};
  for (const correcao of item.correcoes) {
    editados[correcao.campo] = correcao.valorCorrigido;
    if (correcao.campo === "valorAtualizado") editados.total = correcao.valorCorrigido;
  }
  return editados;
}
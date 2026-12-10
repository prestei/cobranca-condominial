import type { ContagensPreVisualizacaoImportacao } from "@/shared/types/import-preview";
import type { ContadoresImportacao } from "@/shared/types/import-center";
import type { InconsistenciaValidacao } from "@/shared/types/import-validation";

export type TotalFinanceiroResumoAprovacao = {
  valor: string;
  moeda: "BRL";
};

export type ResumoAprovacaoImportacao = {
  moduloDestino: string;
  arquivo: string;
  origem: string;
  hashArquivo: string;
  quantidadeTotal: number;
  contagens: ContagensPreVisualizacaoImportacao;
  registrosValidos: number;
  registrosAtencao: number;
  registrosErro: number;
  /** Já existentes no cadastro (escopo) — não inclui linhas repetidas só no arquivo. */
  seraoIgnorados: number;
  /** Mesma chave repetida no arquivo enviado; não compara com a base. */
  seraoDuplicadosNoArquivo: number;
  /** Linhas em conflito com a base (diferença em valor ou chave); não gravam sem decisão na confirmação. */
  seraoEmRevisao: number;
  seraoAtualizados: number;
  seraoNovos: number;
  seraoGravados: number;
  exclusoesPorProblema: number;
  totalFinanceiro?: TotalFinanceiroResumoAprovacao;
  importacaoParcial: boolean;
  permitirImportacaoParcial: boolean;
  arquivoJaImportado: boolean;
  errosBloqueantes: string[];
  podeConfirmar: boolean;
  motivoBloqueio?: string;
  mensagemImpacto: string;
  contadoresConferencia: ContadoresImportacao;
  dataBase?: string;
  inconsistenciasArquivo?: InconsistenciaValidacao[];
};
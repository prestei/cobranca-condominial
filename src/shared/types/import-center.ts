import type { Importacao } from "@/data/catalogo";
import type { RegistroHistoricoCorrecaoPrevia } from "@/shared/types/import-preview-correction";
import type { ConflitoImportacaoLinha, DecisaoLinhaImportacao } from "@/shared/types/import-duplicates";
import type { InconsistenciaValidacao, RegistroValidadoImportacao } from "@/shared/types/import-validation";
import type { ResultadoNormalizacao } from "@/shared/types/import-normalization";
import type { ResumoAprovacaoImportacao } from "@/shared/types/import-approval";

export type SituacaoLinhaImportacao =
  | "novo"
  | "atualizacao"
  | "duplicado"
  | "erro"
  | "manual_protegido"
  | "ignorado"
  | "revisao";

export type LinhaParseada<TPayload> = {
  linha: number;
  payload?: TPayload;
  erro?: string;
  validacao?: RegistroValidadoImportacao<TPayload>;
  camposNormalizados?: Record<string, ResultadoNormalizacao<string>>;
};

export type LinhaConferencia<TPayload = unknown> = {
  linha: number;
  situacao: SituacaoLinhaImportacao;
  mensagem?: string;
  resumo?: Record<string, string>;
  conflito?: ConflitoImportacaoLinha;
  payload?: TPayload;
  validacao?: RegistroValidadoImportacao<TPayload>;
};

export type EntradaImportacaoArquivo = {
  origem: string;
  arquivo?: string;
  conteudo?: string;
  processoId?: string;
  hashArquivo?: string;
  matrizPlanilha?: string[][];
};

export type EntradaConfirmacaoImportacao = EntradaImportacaoArquivo & {
  decisoesLinha?: DecisaoLinhaImportacao[];
  confirmacaoExplicita?: boolean;
  cienciaImportacaoParcial?: boolean;
  linhasIgnoradas?: number[];
  dataBase?: string;
};

export type DadosAprovacaoImportacao = {
  confirmacaoExplicita: true;
  aprovadoPorUsuarioId: number;
  aprovadoEm: string;
  hashArquivo: string;
  importacaoParcial: boolean;
};

export type ContadoresImportacao = {
  novos: number;
  atualizacoes: number;
  duplicados: number;
  erros: number;
  manualProtegido: number;
  ignorados: number;
  revisoes: number;
};

export type PreviewImportacaoCentral = {
  hashArquivo: string;
  formato: string;
  arquivo: string;
  origem: string;
  quantidadeRegistros: number;
  contadores: ContadoresImportacao;
  arquivoJaImportado: boolean;
  linhas: LinhaConferencia[];
  amostraValida: LinhaConferencia[];
  dataBase?: string;
  registrosValidados?: RegistroValidadoImportacao[];
  inconsistenciasArquivo?: InconsistenciaValidacao[];
  resumoAprovacao?: ResumoAprovacaoImportacao;
};

export type ResultadoConfirmacaoCentral = {
  importacao?: Importacao;
  contadores: ContadoresImportacao;
  idempotente: boolean;
};

export type MetaExecucaoImportacao = {
  ip?: string;
  userAgent?: string;
};

export type PoliticaAprovacaoModuloImportacao = {
  permitirImportacaoParcial: boolean;
  suportaTotalFinanceiro: boolean;
};

export type MetadadosLeituraArquivoImportacao = {
  tipo: string;
  inconsistencias: InconsistenciaValidacao[];
  dataBase?: string;
};

export type EntradaGanchosLeituraImportacao<TContexto> = {
  metadadosRelatorio?: MetadadosLeituraArquivoImportacao;
  contextoSessao?: TContexto;
};

export type SacolaPersistencia<TPayload, TContexto> = {
  contexto: TContexto;
  payloadsPorLinha: Map<number, TPayload>;
};

export interface AdaptadorImportacao<TPayload, TContexto> {
  readonly modulo: string;
  readonly tipoImportacao: Importacao["tipo"];
  readonly formato: string;
  readonly politicaAprovacao?: PoliticaAprovacaoModuloImportacao;

  prepararContexto(userId: number): TContexto;

  interpretarMatriz(matriz: string[][], contexto: TContexto): LinhaParseada<TPayload>[];

  validarOrigem(origem: string): string | null;

  chaveDuplicidadeNoArquivo(payload: TPayload): string;

  classificarContraBase(
    payload: TPayload,
    contexto: TContexto,
  ): Pick<LinhaConferencia<TPayload>, "situacao" | "mensagem" | "resumo">;

  arquivoJaImportado(hashArquivo: string): boolean;

  buscarImportacaoIdempotente(hashArquivo: string): Importacao | undefined;

  persistirLinha(
    payload: TPayload,
    situacao: SituacaoLinhaImportacao,
    contexto: TContexto,
    meta: { origem: string; arquivo: string; userId: number },
  ): "novo" | "atualizacao" | "ignorado";

  finalizarPersistencia(
    contexto: TContexto,
    meta?: { userId: number; origem?: string; arquivo?: string } & MetaExecucaoImportacao,
  ): void;

  montarRegistroImportacao(input: {
    userId: number;
    origem: string;
    arquivo: string;
    hashArquivo: string;
    processoId?: string;
    contadores: ContadoresImportacao;
    quantidadeRegistros: number;
    importacaoParcial?: boolean;
    aprovacao?: DadosAprovacaoImportacao;
    relatorio: {
      erros: Array<{ linha: number; mensagem: string }>;
      ignorados: Array<{ linha: number; mensagem: string }>;
      decisoes?: DecisaoLinhaImportacao[];
      correcoesPrevia?: RegistroHistoricoCorrecaoPrevia[];
    };
  }): Importacao;

  registrarAuditoriaConfirmacao(
    importacao: Importacao,
    contadores: ContadoresImportacao,
    userId: number,
    meta?: MetaExecucaoImportacao,
    aprovacao?: DadosAprovacaoImportacao,
  ): void;

  antesDeInterpretar?(
    matriz: string[][],
    meta: {
      userId: number;
      origem: string;
      execucao?: MetaExecucaoImportacao;
      modo?: "preview" | "confirmacao";
    },
  ): void | Promise<void>;

  aplicarMetadadosLeitura?(
    contexto: TContexto,
    entrada: EntradaGanchosLeituraImportacao<TContexto>,
  ): TContexto;

  inconsistenciasArquivo?(contexto: TContexto): InconsistenciaValidacao[];

  formatoEfetivo?(contexto: TContexto): string | undefined;

  dataBaseEfetivo?(contexto: TContexto): string | undefined;

  aposConferencia?(linhas: LinhaConferencia<TPayload>[], contexto: TContexto): LinhaConferencia<TPayload>[];

  assertAntesDePersistir?(
    userId: number,
    linhas: LinhaConferencia<TPayload>[],
    input: EntradaConfirmacaoImportacao,
  ): void;
}
import type { Importacao } from "@/data/catalogo";
import type { ResumoInconsistenciasImportacao } from "@/shared/types/import-status";

export type AcaoAuditoriaImportacao =
  | "arquivo_recebido"
  | "previa_gerada"
  | "aprovacao_solicitada"
  | "confirmacao_gravada"
  | "confirmacao_idempotente"
  | "cancelada"
  | "rejeitada";

export type RegistroAcaoImportacao = {
  acao: AcaoAuditoriaImportacao;
  usuarioId: number;
  em: string;
  detalhe?: string;
};

export type ModuloImportacaoHistorico = "debitos" | "unidades" | "condominios" | "responsaveis";

export type RetomadaImportacaoHistorico =
  | {
      disponivel: true;
      processoId: string;
      hashArquivo: string;
      origem: string;
      arquivo: string;
      modulo: ModuloImportacaoHistorico;
    }
  | { disponivel: false; motivo: string };

export type ImportacaoConsulta = Importacao & {
  resumoInconsistencias?: ResumoInconsistenciasImportacao;
  resultadoFinanceiro?: { valor: string; moeda: "BRL" };
  dataBase?: string;
  processoId?: string;
  iniciadoEm?: string;
  aprovadoEm?: string | null;
  usuarioAprovacaoId?: number | null;
  acoes?: RegistroAcaoImportacao[];
  hashArquivoMascarado?: string;
};
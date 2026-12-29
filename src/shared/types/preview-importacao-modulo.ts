import type { Importacao } from "@/data/catalogo";
import type { DecisaoLinhaImportacao } from "@/shared/types/import-duplicates";
import type { ResumoAprovacaoImportacao } from "@/shared/types/import-approval";
import type {
  ContagensPreVisualizacaoImportacao,
  LinhaPreVisualizacaoSerializada,
} from "@/shared/types/import-preview";
import type { CondominioComplementoCadastroImportacao } from "@/shared/types/import-condominio-complemento-cadastro";
import type { RegistroValidadoImportacao } from "@/shared/types/import-validation";

export type LinhaPreviewImportacaoModulo = LinhaPreVisualizacaoSerializada & {
  situacao: string;
  resumo?: Record<string, string>;
  validacao?: RegistroValidadoImportacao<unknown>;
};

export type PreviewImportacaoModulo = {
  hashArquivo: string;
  formato: string;
  arquivo: string;
  origem: string;
  moduloDestino: string;
  quantidadeRegistros: number;
  novos: number;
  atualizacoes: number;
  duplicados: number;
  erros: number;
  manualProtegido: number;
  revisoes: number;
  arquivoJaImportado: boolean;
  dataBase?: string;
  contagensPrevia: ContagensPreVisualizacaoImportacao;
  linhas: LinhaPreviewImportacaoModulo[];
  amostraValida: LinhaPreviewImportacaoModulo[];
  resumoAprovacao: ResumoAprovacaoImportacao;
  sessaoPreviaId?: string;
};

export type ResultadoConfirmacaoModulo = {
  importacao: Importacao;
  novos: number;
  atualizados: number;
  duplicados: number;
  erros: number;
  manualProtegido: number;
  dataBase?: string;
  /** Débitos/PDF: condomínios provisionados sem cidade/UF — complemento opcional após gravar. */
  complementoCadastroCondominios?: CondominioComplementoCadastroImportacao[];
};

export type EntradaPreviewImportacaoModulo = {
  origem: string;
  arquivo?: string;
  conteudo?: string;
  processoId?: string;
  hashArquivo?: string;
};

export type EntradaConfirmarImportacaoModulo = EntradaPreviewImportacaoModulo & {
  decisoesLinha?: DecisaoLinhaImportacao[];
  confirmacaoExplicita?: boolean;
  cienciaImportacaoParcial?: boolean;
  linhasIgnoradas?: number[];
  dataBase?: string;
};
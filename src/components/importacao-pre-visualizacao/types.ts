import type { SituacaoLinhaImportacao } from "@/shared/types/import-center";
import type { RegistroValidadoImportacao } from "@/shared/types/import-validation";
import type {
  ContagensPreVisualizacaoImportacao,
  CorrecaoPreviaSerializada,
  IndicadorPreVisualizacaoImportacao,
} from "@/shared/types/import-preview";

export type ColunaPreVisualizacaoImportacao = {
  id: string;
  rotulo: string;
  /** Chave em `resumo` ou função customizada. */
  valor: (linha: LinhaPreVisualizacaoImportacaoUi) => string;
  alinhamento?: "left" | "right";
  editavel?: boolean;
  campoNormalizado?: string;
  className?: string;
  /** Oculta na tabela da conferência (edição em **Detalhes**). */
  ocultarNaTabela?: boolean;
};

export type LinhaPreVisualizacaoImportacaoUi = {
  linha: number;
  situacao: SituacaoLinhaImportacao;
  mensagem?: string;
  resumo?: Record<string, string>;
  validacao?: RegistroValidadoImportacao;
  indicador: IndicadorPreVisualizacaoImportacao;
  jaNaBase: boolean;
  ignoradoPeloUsuario: boolean;
  valoresEditados?: Record<string, string>;
  correcoes?: CorrecaoPreviaSerializada[];
};

export type DadosCabecalhoPreVisualizacao = {
  nomeArquivo: string;
  moduloDestino: string;
  moduloRotulo: string;
  usuarioResponsavel: string;
  dataHoraImportacao: string;
  origem: string;
  quantidadeRegistros: number;
  contagens: ContagensPreVisualizacaoImportacao;
  arquivoJaImportado?: boolean;
  /** Data a que se referem os valores (`AAAA-MM-DD`). */
  dataBase?: string;
};

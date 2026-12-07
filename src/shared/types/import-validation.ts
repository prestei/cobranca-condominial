/** Categorias de validação do motor central (Ticket 05). */
export type CategoriaValidacaoImportacao =
  | "estrutural"
  | "cadastral"
  | "relacional"
  | "financeira"
  | "negocio";

export type SeveridadeInconsistencia = "erro" | "atencao";

export type ResultadoValidacaoImportacao = "valido" | "atencao" | "erro";

export type InconsistenciaValidacao = {
  categoria: CategoriaValidacaoImportacao;
  severidade: SeveridadeInconsistencia;
  codigo: string;
  mensagem: string;
  campo?: string;
};

export type RegistroValidadoImportacao<TPayload = unknown> = {
  identificador: string;
  linha: number;
  pagina?: number;
  dadosOriginais: Record<string, string>;
  dadosNormalizados: TPayload | Record<string, unknown> | null;
  camposNormalizados?: Record<
    string,
    { original: string; normalizado: string | null; vazio: boolean; ambiguo?: boolean; erro?: string }
  >;
  resultado: ResultadoValidacaoImportacao;
  inconsistencias: InconsistenciaValidacao[];
  regrasAplicadas: string[];
};

export type EntradaValidacaoRegistro<TPayload, TContexto> = {
  linha: number;
  linhaBruta: string[];
  cabecalho: string[];
  payload?: TPayload;
  erroParse?: string;
  contexto: TContexto;
  camposNormalizados?: RegistroValidadoImportacao["camposNormalizados"];
};

export type ValidadorModuloImportacao<TPayload = unknown, TContexto = unknown> = {
  readonly modulo: string;
  readonly colunasReconhecidas: ReadonlySet<string>;
  readonly colunasObrigatorias: readonly string[];
  readonly regrasDoModulo?: readonly string[];

  validarEstruturaArquivo?(matriz: string[][]): InconsistenciaValidacao[];

  validarRegistro(entrada: EntradaValidacaoRegistro<TPayload, TContexto>): Omit<
    RegistroValidadoImportacao<TPayload>,
    "identificador" | "linha" | "pagina" | "resultado"
  >;
};
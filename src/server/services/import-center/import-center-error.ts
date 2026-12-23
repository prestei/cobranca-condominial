export type DetalheRespostaErroImportacao = {
  resumoEstruturaIa?: string;
  paginasAnalisadasIa?: number;
  iaIndisponivel?: boolean;
};

export class ImportacaoCentroError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly detalhe?: DetalheRespostaErroImportacao,
  ) {
    super(message);
  }
}
export class ImportacaoCentroError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
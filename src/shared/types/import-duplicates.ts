export type TipoCorrespondencia = "nenhuma" | "exata" | "possivel";

export type AcaoConflitoImportacao =
  | "importar_novo"
  | "ignorar_existente"
  | "atualizar_existente"
  | "solicitar_correcao"
  | "revisao_manual";

export type ResultadoDetecaoDuplicidade = {
  correspondencia: TipoCorrespondencia;
  registroExistenteId?: number;
  chaveComparacao?: string;
  criteriosCoincidentes?: string[];
  criteriosDivergentes?: string[];
  acoesPermitidas: AcaoConflitoImportacao[];
  acaoPadrao: AcaoConflitoImportacao;
  mensagem?: string;
};

export type DecisaoLinhaImportacao = {
  linha: number;
  acao: AcaoConflitoImportacao;
  motivo?: string;
};

export type ConflitoImportacaoLinha = {
  correspondencia: TipoCorrespondencia;
  registroExistenteId?: number;
  acoesPermitidas: AcaoConflitoImportacao[];
  acaoPadrao: AcaoConflitoImportacao;
  criteriosCoincidentes?: string[];
  criteriosDivergentes?: string[];
};
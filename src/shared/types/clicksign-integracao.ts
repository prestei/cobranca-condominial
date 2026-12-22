export type ClicksignAmbiente = "sandbox" | "producao";

/** Códigos retornados pela API ao falhar validação/salvamento na Clicksign. */
export type IntegracaoClicksignErroCodigo =
  | "token_ausente"
  | "clicksign_email_nao_configurado"
  | "clicksign_token_invalido"
  | "clicksign_api_nao_liberada"
  | "clicksign_http"
  | "clicksign_rede"
  | "clicksign_timeout";

export type IntegracaoClicksignStatus = {
  conectado: boolean;
  ambiente: ClicksignAmbiente | null;
  tokenMascarado: string | null;
};
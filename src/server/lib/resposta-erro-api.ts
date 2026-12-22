import { registrarErroSistema } from "@/server/lib/log-sistema";

type OpcoesRespostaErroApi = {
  mensagemPadrao?: string;
  statusPadrao?: number;
};

/**
 * Registra no log do sistema e devolve JSON genérico para o cliente.
 * Erros conhecidos (`MinutaServiceError`, etc.) devem ser tratados antes.
 */
export function respostaErroInternoApi(
  origem: string,
  error: unknown,
  opcoes?: OpcoesRespostaErroApi,
): Response {
  registrarErroSistema(origem, error);
  return Response.json(
    { error: opcoes?.mensagemPadrao?.trim() || "Ocorreu um erro. Tente novamente." },
    { status: opcoes?.statusPadrao ?? 500 },
  );
}
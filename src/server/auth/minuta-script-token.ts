/** Rota usada pelo Apps Script (Bearer = `MINUTA_GOOGLE_SCRIPT_TOKEN`). */
export function rotaMinutaVariaveisScript(pathname: string): boolean {
  return /^\/api\/propostas\/[^/]+\/minuta\/variaveis\/?$/.test(pathname);
}

export function tokenMinutaScriptValido(request: Request): boolean {
  const esperado = process.env.MINUTA_GOOGLE_SCRIPT_TOKEN?.trim();
  if (!esperado) return false;
  const autorizacao = request.headers.get("authorization");
  const bearer = autorizacao?.startsWith("Bearer ") ? autorizacao.slice(7).trim() : "";
  const cabecalho = request.headers.get("x-minuta-script-token")?.trim() ?? "";
  return bearer === esperado || cabecalho === esperado;
}
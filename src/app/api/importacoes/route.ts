import { isErrorResponse, requireSession } from "@/lib/api/require-auth";
import { requirePermissaoAcaoImportacao } from "@/lib/importacoes/permissoes";
import { listarImportacoesHistorico } from "@/lib/importacoes/historico-service";
import {
  limparCadastrosProvisionadosPreviaAbandonada,
  reverterProvisionamentoOrfaoImportacaoDebitos,
} from "@/lib/importacoes/inadimplencia/provisionamento-previa";
import { registrarErroSistema } from "@/server/lib/log-sistema";

export async function GET() {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissaoAcaoImportacao(session, "consultarHistorico");
  if (denied) return denied;

  await limparCadastrosProvisionadosPreviaAbandonada(session.userId);
  void reverterProvisionamentoOrfaoImportacaoDebitos(session.userId).catch((error) => {
    registrarErroSistema("api/importacoes", error);
  });
  const importacoes = await listarImportacoesHistorico(session.userId);
  return Response.json({ importacoes });
}

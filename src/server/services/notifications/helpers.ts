import type { NotificacaoInterna } from "@/data/catalogo";
import { loadCadastrosForScope } from "@/lib/db/cadastros-scope";
import { FUSO_OPERACIONAL, dataHoraPartesOperacional } from "@/lib/datetime/fuso-operacional";
import { permissoesDoUsuarioId } from "@/lib/permissions/access";
import { temPermissao } from "@/lib/permissions/check";

/** Quem pode receber alertas operacionais (in-app e push). */
export async function destinatarioPodeReceberNotificacaoOperacional(userId: number): Promise<boolean> {
  const cadastros = await loadCadastrosForScope();
  const perm = permissoesDoUsuarioId(userId, cadastros);
  if (temPermissao(perm, "atendimentos", "ler")) return true;
  return temPermissao(perm, "usuarios", "criar");
}

export function resolverUrlRegistroNotificacao(item: NotificacaoInterna): string | null {
  if (item.entidadeTipo === "service_ticket") {
    return `/atendimentos?retorno=todos&atendimento=${encodeURIComponent(item.registroId)}`;
  }
  if (item.entidadeTipo === "collection_assignment") {
    if (item.registroId.startsWith("lote:") || !item.unidadeId) {
      return "/atendimentos";
    }
    return `/atendimentos?unidade=${item.unidadeId}`;
  }
  if (item.entidadeTipo === "debt" && item.condominioId) {
    return `/debitos?condominio=${item.condominioId}`;
  }
  if (item.entidadeTipo === "negotiation_proposal") {
    return `/negociacoes?proposta=${encodeURIComponent(item.registroId)}`;
  }
  return null;
}

/** Fuso operacional para lembretes internos (T34). */
export const FUSO_NOTIFICACOES = FUSO_OPERACIONAL;

export function dataHoraPartesEmFuso(iso: string, timeZone = FUSO_NOTIFICACOES) {
  return dataHoraPartesOperacional(iso, timeZone);
}

export function hojeEmFuso(timeZone = FUSO_NOTIFICACOES) {
  const partes = dataHoraPartesEmFuso(new Date().toISOString(), timeZone);
  return partes?.data ?? "";
}

export function minutosDesdeMeiaNoite(hora: string) {
  const [h, m] = hora.split(":").map((v) => Number(v));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

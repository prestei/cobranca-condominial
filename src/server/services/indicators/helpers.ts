import { formatarData, type Atendimento, type PropostaNegociacao } from "@/data/catalogo";
import { getCadastros } from "@/data/catalogo-store";
import { codigoReDoUsuario } from "@/lib/colaboradores/re";

export type { MetaPainelIndicadores } from "@/shared/types/dashboard";
import type { MetaPainelIndicadores } from "@/shared/types/dashboard";

export function geradoEmBr(): string {
  return new Date().toLocaleString("pt-BR", { timeZone: "America/Bahia" });
}

export function metaDashboard(dataBase: string, limiteDias: number): MetaPainelIndicadores {
  return {
    geradoEm: geradoEmBr(),
    filtros: [`Data-base: ${formatarData(dataBase)}`, `Limite cobrança amigável: ${limiteDias} dias`],
  };
}

/** Atendente com atribuição vigente na unidade no instante informado (ISO). */
export function atendenteIdNaDataUnidade(unidadeId: number, instanteIso: string): number | null {
  const cadastros = getCadastros();
  let vigente: { atendenteId: number; atribuidoEm: string } | null = null;

  for (const atrib of cadastros.atribuicoesCobranca) {
    if (atrib.unidadeId !== unidadeId) continue;
    if (atrib.atribuidoEm > instanteIso) continue;
    if (atrib.encerradoEm && atrib.encerradoEm <= instanteIso) continue;
    if (!vigente || atrib.atribuidoEm > vigente.atribuidoEm) {
      vigente = { atendenteId: atrib.atendenteId, atribuidoEm: atrib.atribuidoEm };
    }
  }

  return vigente?.atendenteId ?? null;
}

export function reDoUsuarioId(userId: number | null | undefined): string | null {
  if (userId == null) return null;
  const usuario = getCadastros().usuarios.find((item) => item.id === userId);
  if (!usuario) return null;
  return codigoReDoUsuario(usuario);
}

/** Período inclusivo por data civil (AAAA-MM-DD), alinhado a relatórios e produtividade. */
export function diaDentroDoPeriodo(dataIso: string, de: string, ate: string) {
  const dia = dataIso.slice(0, 10);
  if (!dia) return false;
  if (de && dia < de) return false;
  if (ate && dia > ate) return false;
  return true;
}

/** Atendimentos persistidos entram nas contagens; não há estado “cancelado” no protótipo. */
export function atendimentoElegivelIndicador(_item: Atendimento) {
  return true;
}

export {
  propostaAtivaPainelNegociacao,
  propostaContaComoAcordoConfirmado,
  propostaContaComoNegociacaoCriada,
} from "@/shared/lib/proposta-helpers";

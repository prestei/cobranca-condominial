import type { Cadastros } from "@/data/catalogo";
import { rotuloIdentificacaoUnidade } from "@/shared/lib/fila-helpers";

/** Identificação da unidade para mensagem (sem nome do condomínio). */
export function identificacaoUnidadeDisparoWhatsapp(rotuloUnidade: string): string {
  const rotulo = rotuloUnidade.trim();
  if (!rotulo) return "—";
  if (rotulo.includes(" · ")) {
    const identificacao = rotulo.slice(rotulo.indexOf(" · ") + 3).trim();
    return identificacao || "—";
  }
  return rotulo;
}

/** Rótulo usado em `[UNIDADE]` e no snapshot do item da fila de disparo. */
export function rotuloUnidadeVariavelDisparoWhatsapp(cadastros: Cadastros, unidadeId: number): string {
  const unidade = cadastros.unidades.find((item) => item.id === unidadeId);
  if (!unidade) return "—";
  return rotuloIdentificacaoUnidade(unidade.identificacao, unidade.bloco, { separador: " - " });
}
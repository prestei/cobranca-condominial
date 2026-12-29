/** Reconhece layouts de PDF de inadimplência sem interpretar as linhas. */

export function textoPareceRelatorioInadimplenciaGestao(texto: string): boolean {
  const t = texto.trim();
  if (!t.includes("UNIDADES INADIMPLENTES")) return false;
  if (t.includes("Gestão Condominial") || t.includes("Condomínio21")) return true;
  if (/Gestão\s+e\s+Cobrança\s+Condominial/i.test(t)) return true;
  if (/Unidade:\s*[A-Z][A-Z0-9]{0,3}-\d{3,5}/i.test(t) && /Proj\.\s*Rec/i.test(t)) return true;
  if (/\bcondom[ií]nio\s*:?/i.test(t) && /Proj\.\s*Rec/i.test(t)) return true;
  return false;
}

/**
 * Relatório "Inadimplência com composição" (Superlógica e administradoras no mesmo modelo).
 * Aceita variação de título, cabeçalho e ordem das colunas monetárias.
 */
export function textoPareceRelatorioInadimplenciaComposicao(texto: string): boolean {
  const compacto = texto.replace(/\s+/g, " ");
  const titulo = /inadimpl[eê]ncia\s+com\s+composi[cç][aã]o/i.test(compacto);
  const cabecalho =
    /\bvenc(?:imento|\.)?/i.test(compacto) &&
    /\b(?:descri[cç][aã]o|hist[oó]rico)\b/i.test(compacto) &&
    /\bvalor\b/i.test(compacto);
  const lancamento = /\d{2}\/\d{2}\/\d{2,4}\s+\d{2}\/\d{2,4}\s+\d{3,}/.test(compacto);
  const unidade =
    /(?:^|\n)\s*(?:\d{2,6}\s+\d{1,4}|\d{2,6}|[A-Z]{1,4}-\d{2,6})\s*[-–—]\s+\p{L}/u.test(texto);
  if (titulo && (cabecalho || lancamento || unidade)) return true;
  if (cabecalho && lancamento) return true;
  if (cabecalho && unidade && /atualizados\s+at[eé]|composi[cç][aã]o/i.test(compacto)) return true;
  return false;
}

export function textoPareceRelatorioInadimplencia(texto: string): boolean {
  return textoPareceRelatorioInadimplenciaGestao(texto) || textoPareceRelatorioInadimplenciaComposicao(texto);
}

import { valorVariavelMinutaConsideradoVazio } from "@/lib/minutas/variaveis";

const PADRAO_MOEDA_NO_TEXTO = /R\$+[\s\u00a0]*(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}/g;

/** Acordo à vista: uma única parcela ao condomínio (item b do termo). */
export function minutaEhPagamentoAvista(variaveis: Record<string, string>): boolean {
  return variaveis.QTD_PARCELAS?.trim() === "1";
}

function dataDdMmYyyyDeVariavel(valor: string | undefined): string {
  const t = (valor ?? "").trim();
  if (!t || t === "—") return "";
  return t.replace(/^com\s+vencimento\s+para\s+o\s+dia\s+/i, "").trim();
}

/** Data do boleto do condomínio no item (b) à vista. */
export function dataVencimentoItemBCondominioAvista(variaveis: Record<string, string>): string {
  const primeiro = dataDdMmYyyyDeVariavel(variaveis.PRIMEIRO_VENCIMENTO);
  if (primeiro) return primeiro;
  const honorarios = dataDdMmYyyyDeVariavel(variaveis.VENCIMENTO_BOLETO_HONORARIOS);
  if (honorarios && /^\d{2}\/\d{2}\/\d{4}$/.test(honorarios)) return honorarios;
  return "";
}

/** Frase do item (b) no padrão à vista (um boleto ao credor, data fixa). */
export function montarFraseItemBCondominioAvista(variaveis: Record<string, string>): string {
  const moeda = variaveis.VALOR_PARCELA?.trim() ?? "";
  const extensoBruto = variaveis.VALOR_PARCELA_EXTENSO?.trim() ?? "";
  const data = dataVencimentoItemBCondominioAvista(variaveis);
  if (valorVariavelMinutaConsideradoVazio(moeda) || !data) {
    return "";
  }
  let extenso = "";
  if (extensoBruto && !valorVariavelMinutaConsideradoVazio(extensoBruto)) {
    extenso = extensoBruto.replace(/\.$/, "");
  }
  if (!extenso) return "";
  return `A importância de ${moeda} (${extenso}), para o CONDOMÍNIO CREDOR, a ser recebida por meio de boleto bancário, com vencimento para o dia ${data}.`;
}

function paragrafoEhItemBCondominio(texto: string): boolean {
  if (!/CONDOM[IÍ]NIO\s+CREDOR/i.test(texto)) return false;
  if (/honorários advocatícios/i.test(texto)) return false;
  return /Mais\s+1\b/i.test(texto);
}

export function reescreverTextoItemBAvista(texto: string, fraseItemB: string): string {
  if (!fraseItemB || !paragrafoEhItemBCondominio(texto)) return texto;
  const prefixoMatch = texto.match(/^(\s*[bB]\)\s*)/);
  const prefixo = prefixoMatch?.[1] ?? "";
  return `${prefixo}${fraseItemB}`;
}

function textoVisivelParagrafo(paragrafoXml: string): string {
  const interior = paragrafoXml.replace(/^<w:p\b[^>]*>/, "").replace(/<\/w:p>$/, "");
  return [...interior.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("");
}

function escaparTextoWt(texto: string): string {
  return texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function atributosPreservacaoWt(texto: string): string {
  return /^\s|\s$/.test(texto) ? ' xml:space="preserve"' : "";
}

function removerNegritoDoRPr(rPr: string): string {
  return rPr
    .replace(/<w:bCs\b[^/]*\/>/gi, "")
    .replace(/<w:b\b[^/]*\/>/gi, "")
    .replace(/<w:bCs\b[^>]*>[\s\S]*?<\/w:bCs>/gi, "")
    .replace(/<w:b\b[^>]*>[\s\S]*?<\/w:b>/gi, "");
}

function adicionarNegritoAoRPr(rPr: string): string {
  const base = removerNegritoDoRPr(rPr);
  if (!base) return "<w:rPr><w:b/></w:rPr>";
  if (/<\/w:rPr>/.test(base)) return base.replace(/<\/w:rPr>/, "<w:b/></w:rPr>");
  return `${base}<w:rPr><w:b/></w:rPr>`;
}

function extrairRPrDeInteriorRun(interior: string): string {
  return interior.match(/<w:rPr\b[\s\S]*?<\/w:rPr>/)?.[0] ?? "";
}

function montarRunTexto(attrs: string, rPr: string, texto: string, negrito: boolean): string {
  const pr = negrito ? adicionarNegritoAoRPr(rPr) : removerNegritoDoRPr(rPr);
  const esc = escaparTextoWt(texto);
  const sp = atributosPreservacaoWt(texto);
  return `<w:r${attrs}>${pr}<w:t${sp}>${esc}</w:t></w:r>`;
}

function segmentosComMoedaNegrito(texto: string): Array<{ texto: string; negrito: boolean }> {
  const partes: Array<{ texto: string; negrito: boolean }> = [];
  let ultimo = 0;
  const re = new RegExp(PADRAO_MOEDA_NO_TEXTO.source, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(texto)) !== null) {
    if (m.index > ultimo) {
      partes.push({ texto: texto.slice(ultimo, m.index), negrito: false });
    }
    const canon = m[0].replace(/R\$+/, "R$").replace(/[\s\u00a0]/g, "");
    partes.push({ texto: canon, negrito: true });
    ultimo = m.index + m[0].length;
  }
  if (ultimo < texto.length) {
    partes.push({ texto: texto.slice(ultimo), negrito: false });
  }
  if (partes.length === 0 && texto.length > 0) {
    partes.push({ texto, negrito: false });
  }
  return partes;
}

/** Substitui o texto do parágrafo preservando w:pPr e negrito nos valores em R$. */
function substituirTextoParagrafoWord(paragrafoXml: string, textoNovo: string): string {
  const abre = paragrafoXml.match(/^<w:p\b[^>]*>/)?.[0] ?? "<w:p>";
  const interior = paragrafoXml.slice(abre.length, paragrafoXml.length - "</w:p>".length);
  const runs = [...interior.matchAll(/<w:r\b([^>]*)>([\s\S]*?)<\/w:r>/g)];
  const pPr = interior.match(/<w:pPr\b[\s\S]*?<\/w:pPr>/)?.[0] ?? "";
  const attrs = runs[0]?.[1] ?? "";
  const rPrBase = runs[0] ? extrairRPrDeInteriorRun(runs[0][2]) : "";
  const segmentos = segmentosComMoedaNegrito(textoNovo);
  const novosRuns = segmentos
    .filter((s) => s.texto.length > 0)
    .map((s) => montarRunTexto(attrs, rPrBase, s.texto, s.negrito))
    .join("");
  const interiorSemRuns = interior.replace(/<w:r\b[\s\S]*?<\/w:r>/g, "");
  const sufixoEstrutural = interiorSemRuns.replace(pPr, "");
  return `${abre}${pPr}${novosRuns}${sufixoEstrutural}</w:p>`;
}

/** Reescreve o item (b) parcelado («Mais 1 parcela… meses subsequentes») para o texto à vista. */
export function normalizarClausulaPagamentoAvistaNoXml(
  xml: string,
  variaveis: Record<string, string>,
): string {
  if (!minutaEhPagamentoAvista(variaveis)) return xml;
  const frase = montarFraseItemBCondominioAvista(variaveis);
  if (!frase) return xml;

  return xml.replace(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g, (paragrafo) => {
    const texto = textoVisivelParagrafo(paragrafo);
    const novo = reescreverTextoItemBAvista(texto, frase);
    if (novo === texto) return paragrafo;
    return substituirTextoParagrafoWord(paragrafo, novo);
  });
}
import { valorVariavelMinutaConsideradoVazio } from "@/lib/minutas/variaveis";

/** Acordo à vista: uma única parcela ao condomínio (item b do termo). */
export function minutaEhPagamentoAvista(variaveis: Record<string, string>): boolean {
  return variaveis.QTD_PARCELAS?.trim() === "1";
}

/** Frase do item (b) no padrão à vista (um boleto ao credor, data fixa). */
export function montarFraseItemBCondominioAvista(variaveis: Record<string, string>): string {
  const moeda = variaveis.VALOR_PARCELA?.trim() ?? "";
  const extensoBruto = variaveis.VALOR_PARCELA_EXTENSO?.trim() ?? "";
  const data = variaveis.PRIMEIRO_VENCIMENTO?.trim() ?? "";
  if (valorVariavelMinutaConsideradoVazio(moeda) || valorVariavelMinutaConsideradoVazio(data)) {
    return "";
  }
  let extenso = "";
  if (extensoBruto && !valorVariavelMinutaConsideradoVazio(extensoBruto)) {
    extenso = extensoBruto.replace(/\.$/, "");
  }
  if (!extenso) return "";
  return `A importância de ${moeda} (${extenso}.) para o CONDOMÍNIO CREDOR, a ser recebida por meio de boleto bancário, com vencimento para o dia ${data}.`;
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

function interiorParagrafoRunsSomenteTexto(interior: string): boolean {
  const runs = [...interior.matchAll(/<w:r\b([^>]*)>([\s\S]*?)<\/w:r>/g)];
  if (!runs.length) return false;
  return runs.every((r) => {
    const stripped = r[2].replace(/<w:rPr\b[\s\S]*?<\/w:rPr>/g, "").trim();
    return /^<w:t\b[\s\S]*<\/w:t>$/i.test(stripped);
  });
}

function substituirTextoParagrafoWord(paragrafoXml: string, textoNovo: string): string {
  const abre = paragrafoXml.match(/^<w:p\b[^>]*>/)?.[0] ?? "<w:p>";
  const interior = paragrafoXml.slice(abre.length, paragrafoXml.length - "</w:p>".length);
  if (!interiorParagrafoRunsSomenteTexto(interior)) return paragrafoXml;

  const runs = [...interior.matchAll(/<w:r\b([^>]*)>([\s\S]*?)<\/w:r>/g)];
  const primeiro = runs[0]!;
  const ultimo = runs[runs.length - 1]!;
  const rPr = primeiro[2].match(/<w:rPr\b[\s\S]*?<\/w:rPr>/)?.[0] ?? "";
  const attrs = primeiro[1] ?? "";
  const esc = textoNovo
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const sp = /^\s|\s$/.test(textoNovo) ? ' xml:space="preserve"' : "";
  const novoRun = `<w:r${attrs}>${rPr}<w:t${sp}>${esc}</w:t></w:r>`;
  const novoInterior = `${interior.slice(0, primeiro.index)}${novoRun}${interior.slice(ultimo.index! + ultimo[0].length)}`;
  return `${abre}${novoInterior}</w:p>`;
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
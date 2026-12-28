import { colapsarSimboloRealRepetidoNoTexto } from "@/lib/minutas/variaveis";

/** Rótulo de assinatura do devedor no termo (linguagem neutra). */
export const ROTULO_ASSINATURA_DEVEDOR_NEUTRO = "CONDÔMINO(A) DEVEDOR(A)";

/** Qualificação na cláusula 1ª e trechos equivalentes («A CONDÔMINA DEVEDORA» → neutro). */
export const QUALIFICACAO_DEVEDOR_CLAUSULA_NEUTRO = "O(A) CONDÔMINO(A) DEVEDOR(A)";

export const FRASE_RESIDENTE_DOMICILIO_NEUTRO = "residente e domiciliado(a) na";

/** Título da cláusula 1ª para negrito (formas legadas e neutra). */
export const RE_TITULO_CLAUSULA_1 =
  /CLÁUSULA\s*1ª\s*[–—-]\s*(?:O\s*\(A\)\s+COND[ÔO]MINO\s*\(A\)\s+DEVEDOR\s*\(A\)|A\s+COND[ÔO]MINA\s+DEVEDORA|O?\s*COND[ÔO]MINO\s+DEVEDOR)/i;

/** Reconhece rótulo devedor no bloco de assinatura (legado ou neutro). */
export const RE_ROTULO_ASSINATURA_DEVEDOR =
  /COND[ÔO]MIN[OA](?:\s*\(A\))?\s+DEVEDOR(?:\s*\(A\))?/i;

const PARES_LITERAL_XML_NEUTRO: Array<[string, string]> = [
  ["A CONDÔMINA DEVEDORA", QUALIFICACAO_DEVEDOR_CLAUSULA_NEUTRO],
  ["O CONDÔMINO DEVEDOR", QUALIFICACAO_DEVEDOR_CLAUSULA_NEUTRO],
  ["CONDÔMINA DEVEDORA", ROTULO_ASSINATURA_DEVEDOR_NEUTRO],
  ["CONDÔMINO DEVEDOR", ROTULO_ASSINATURA_DEVEDOR_NEUTRO],
  ["residente e domiciliada na", FRASE_RESIDENTE_DOMICILIO_NEUTRO],
  ["residente e domiciliado na", FRASE_RESIDENTE_DOMICILIO_NEUTRO],
];

function jaUsaRotuloNeutroAssinatura(texto: string): boolean {
  return /COND[ÔO]MINO\s*\(A\)\s+DEVEDOR\s*\(A\)/i.test(texto);
}

/** Ajusta trechos do termo para linguagem neutra com (a), sem alterar marcadores [CHAVE]. */
export function normalizarTermosNeutrosMinutaNoTexto(texto: string): string {
  let t = texto;
  t = t.replace(/residente e domiciliad[oa] na/gi, FRASE_RESIDENTE_DOMICILIO_NEUTRO);
  t = t.replace(/\bA\s+COND[ÔO]MINA\s+DEVEDORA\b/gi, QUALIFICACAO_DEVEDOR_CLAUSULA_NEUTRO);
  t = t.replace(/\bO\s+COND[ÔO]MINO\s+DEVEDOR\b/gi, QUALIFICACAO_DEVEDOR_CLAUSULA_NEUTRO);
  if (!jaUsaRotuloNeutroAssinatura(t)) {
    t = t.replace(/\bCOND[ÔO]MINA\s+DEVEDORA\b/gi, ROTULO_ASSINATURA_DEVEDOR_NEUTRO);
    t = t.replace(/\bCOND[ÔO]MINO\s+DEVEDOR\b/gi, ROTULO_ASSINATURA_DEVEDOR_NEUTRO);
  }
  return t;
}

function textoVisivelParagrafoWord(paragrafoXml: string): string {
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

function substituirTextoParagrafoWordRunsTexto(paragrafoXml: string, textoNovo: string): string {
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

function normalizarTextoParagrafoMinuta(texto: string): string {
  return colapsarSimboloRealRepetidoNoTexto(normalizarTermosNeutrosMinutaNoTexto(texto));
}

export function normalizarTermosNeutrosMinutaNoXml(xml: string): string {
  let t = xml;
  for (const [de, para] of PARES_LITERAL_XML_NEUTRO) {
    if (t.includes(de)) t = t.split(de).join(para);
  }
  return t.replace(/(<w:t[^>]*>)([^<]*)(<\/w:t>)/g, (bloco, abre: string, texto: string, fecha: string) => {
    const novo = normalizarTermosNeutrosMinutaNoTexto(texto);
    return novo === texto ? bloco : `${abre}${novo}${fecha}`;
  });
}

/**
 * Mesma neutralização e correção de «R$R$» em nível de parágrafo (runs do Google Docs).
 * Usar só na cópia enviada à conversão em PDF — o DOCX baixado não passa por aqui.
 */
export function normalizarTermosNeutrosMinutaParagrafosParaPdfNoXml(xml: string): string {
  return xml.replace(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g, (paragrafo) => {
    const visivel = textoVisivelParagrafoWord(paragrafo);
    const novo = normalizarTextoParagrafoMinuta(visivel);
    if (novo === visivel) return paragrafo;
    return substituirTextoParagrafoWordRunsTexto(paragrafo, novo);
  });
}
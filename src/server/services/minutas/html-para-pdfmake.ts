import type { Content, StyleDictionary } from "pdfmake/interfaces";

type EstiloParagrafo = {
  alignment?: "left" | "center" | "right" | "justify";
  fontSize?: number;
  bold?: boolean;
  margin?: [number, number, number, number];
  decoration?: string;
};

function parsePx(valor: string | undefined, padrao: number): number {
  if (!valor) return padrao;
  const match = /(\d+(?:\.\d+)?)\s*pt/i.exec(valor) ?? /(\d+(?:\.\d+)?)\s*px/i.exec(valor);
  if (!match) return padrao;
  return Number(match[1]);
}

function estiloDeTag(attrs: string): EstiloParagrafo {
  const styleMatch = /\bstyle\s*=\s*"([^"]*)"/i.exec(attrs) ?? /\bstyle\s*=\s*'([^']*)'/i.exec(attrs);
  const style = styleMatch?.[1] ?? "";
  const estilo: EstiloParagrafo = { fontSize: 11, margin: [0, 0, 0, 8] };
  if (/text-align:\s*center/i.test(style)) estilo.alignment = "center";
  if (/text-align:\s*right/i.test(style)) estilo.alignment = "right";
  if (/text-align:\s*justify/i.test(style)) estilo.alignment = "justify";
  if (/font-weight:\s*bold/i.test(style)) estilo.bold = true;
  if (/text-decoration:\s*underline/i.test(style)) estilo.decoration = "underline";
  const fs = /font-size:\s*([^;]+)/i.exec(style)?.[1];
  estilo.fontSize = parsePx(fs, 11);
  const mt = /margin:\s*([^;]+)/i.exec(style)?.[1];
  if (mt) {
    const partes = mt.trim().split(/\s+/).map((p) => parsePx(p, 0));
    if (partes.length === 4) estilo.margin = [partes[3] ?? 0, partes[0] ?? 0, partes[1] ?? 0, partes[2] ?? 0];
    else if (partes.length === 1) estilo.margin = [0, partes[0] ?? 0, 0, partes[0] ?? 0];
  }
  if (/padding-left:\s*([^;]+)/i.test(style)) {
    const pl = parsePx(/padding-left:\s*([^;]+)/i.exec(style)?.[1], 0);
    estilo.margin = [pl, estilo.margin?.[1] ?? 0, 0, estilo.margin?.[3] ?? 0];
  }
  if (/page-break-before:\s*always/i.test(style)) {
    return { ...estilo, margin: [0, 0, 0, 0], fontSize: 1 };
  }
  return estilo;
}

function textoInlineParaPdfmake(htmlInterno: string): Content {
  const partes: Array<{ text: string; bold?: boolean }> = [];
  const regex = /<strong>([\s\S]*?)<\/strong>|<b>([\s\S]*?)<\/b>|([^<]+)/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(htmlInterno)) !== null) {
    const bold = match[1] ?? match[2];
    const plain = match[3];
    if (bold) partes.push({ text: bold.replace(/<[^>]+>/g, ""), bold: true });
    else if (plain) partes.push({ text: plain.replace(/&nbsp;/g, " ").replace(/<[^>]+>/g, "") });
  }
  if (partes.length === 0) {
    return htmlInterno.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ");
  }
  if (partes.length === 1 && !partes[0].bold) return partes[0].text;
  return partes.map((p) => (p.bold ? { text: p.text, bold: true } : p.text));
}

function blocosDeHtml(html: string): Content[] {
  const resultado: Content[] = [];
  const tagRegex = /<(p|div|h1|h2|h3)([^>]*)>([\s\S]*?)<\/\1>/gi;
  let match: RegExpExecArray | null;
  while ((match = tagRegex.exec(html)) !== null) {
    const tag = match[1].toLowerCase();
    const attrs = match[2];
    const inner = match[3];
    if (/data-minuta-logo/i.test(attrs)) continue;
    const estilo = estiloDeTag(attrs);
    const styleMatch = /\bstyle\s*=\s*"([^"]*)"/i.exec(attrs) ?? /\bstyle\s*=\s*'([^']*)'/i.exec(attrs);
    const styleStr = styleMatch?.[1] ?? "";
    if (/page-break-before:\s*always/i.test(styleStr)) {
      resultado.push({ text: "", pageBreak: "before" });
      continue;
    }
    const texto = textoInlineParaPdfmake(inner);
    if (tag === "h1") estilo.fontSize = Math.max(estilo.fontSize ?? 14, 14);
    const node: Content = typeof texto === "string" ? { text: texto, ...estilo } : { text: texto, ...estilo };
    resultado.push(node);
  }
  return resultado;
}

export function htmlMinutaParaConteudoPdfmake(html: string, styles?: StyleDictionary): Content[] {
  const semLogo = html.replace(/<p[^>]*data-minuta-logo[^>]*>[\s\S]*?<\/p>/gi, "");
  const blocos = blocosDeHtml(semLogo);
  if (blocos.length === 0) {
    const limpo = semLogo.replace(/<[^>]+>/g, " ").trim();
    if (limpo) return [{ text: limpo, fontSize: 11 }];
  }
  return blocos;
}
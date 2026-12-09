import { MARCADOR_TABELA_COMPOSICAO } from "@/lib/minutas/template-termo-padrao-html";

const TAGS_PERMITIDAS = new Set([
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "h1",
  "h2",
  "h3",
  "ul",
  "ol",
  "li",
  "span",
  "div",
  "table",
  "tbody",
  "thead",
  "tr",
  "td",
  "th",
]);

const PROPRIEDADES_CSS_PERMITIDAS = new Set([
  "text-align",
  "margin",
  "margin-top",
  "margin-bottom",
  "margin-left",
  "margin-right",
  "padding",
  "padding-top",
  "padding-bottom",
  "padding-left",
  "padding-right",
  "font-weight",
  "font-size",
  "font-family",
  "text-decoration",
  "line-height",
  "text-indent",
  "width",
  "vertical-align",
  "border",
  "border-top",
  "border-collapse",
  "page-break-before",
  "page-break-after",
  "break-inside",
]);

function estiloInlinePermitido(styleVal: string): boolean {
  const decls = styleVal
    .split(";")
    .map((item) => item.trim())
    .filter(Boolean);
  if (decls.length === 0) return false;
  return decls.every((decl) => {
    const sep = decl.indexOf(":");
    if (sep <= 0) return false;
    const prop = decl.slice(0, sep).trim().toLowerCase();
    const valor = decl.slice(sep + 1).trim();
    if (!PROPRIEDADES_CSS_PERMITIDAS.has(prop)) return false;
    if (/url\s*\(|expression\s*\(/i.test(valor)) return false;
    return true;
  });
}

function escaparTexto(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Remove scripts e tags fora da allowlist (parser simples, sem dependência externa). */
export function sanitizarHtmlMinuta(html: string): string {
  const bruto = html.trim();
  if (!bruto) return "";

  const partes: string[] = [];
  const regex = /<\/?([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>|([^<]+)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(bruto)) !== null) {
    const texto = match[3];
    if (texto) {
      if (texto.includes(MARCADOR_TABELA_COMPOSICAO)) {
        const pedacos = texto.split(MARCADOR_TABELA_COMPOSICAO);
        for (let i = 0; i < pedacos.length; i++) {
          if (pedacos[i]) partes.push(escaparTexto(pedacos[i]!));
          if (i < pedacos.length - 1) partes.push(MARCADOR_TABELA_COMPOSICAO);
        }
      } else {
        partes.push(escaparTexto(texto));
      }
      continue;
    }
    const tag = match[1].toLowerCase();
    const fechamento = match[0].startsWith("</");
    if (!TAGS_PERMITIDAS.has(tag)) continue;
    if (fechamento) {
      partes.push(`</${tag}>`);
      continue;
    }
    const attrs = match[2] ?? "";
    let styleAttr = "";
    const styleMatch = /\bstyle\s*=\s*("([^"]*)"|'([^']*)')/i.exec(attrs);
    if (styleMatch) {
      const styleVal = (styleMatch[2] ?? styleMatch[3] ?? "").trim();
      if (estiloInlinePermitido(styleVal)) {
        styleAttr = ` style="${escaparTexto(styleVal)}"`;
      }
    }
    if (tag === "br") {
      partes.push("<br>");
    } else {
      partes.push(`<${tag}${styleAttr}>`);
    }
  }
  return partes.join("");
}

export function htmlParaTextoPlano(html: string): string {
  const limpo = html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<\/h[1-3]>/gi, "\n\n")
    .replace(/<li>/gi, "• ")
    .replace(/<\/li>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"');
  return limpo
    .split("\n")
    .map((linha) => linha.trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
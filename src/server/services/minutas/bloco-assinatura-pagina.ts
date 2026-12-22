function textoVisivelParagrafoAssinatura(paragrafoXml: string): string {
  return paragrafoXml
    .replace(/<[^>]+>/g, " ")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function paragrafoEhAssinaturaPartes(texto: string): boolean {
  return /COND[ÔO]MIN[AO]\s+DEVEDOR/i.test(texto) && /COND[ÔO]M[IÍ]NIO\s+CREDOR/i.test(texto);
}

function paragrafoEhAssinaturaTestemunhas(texto: string): boolean {
  const n = texto.toUpperCase();
  return n.includes("TESTEMUNHA 01") && n.includes("TESTEMUNHA 02");
}

function paragrafoEhEncerramentoMinuta(texto: string): boolean {
  return /justas e contratadas/i.test(texto) || /testemunhas abaixo/i.test(texto);
}

function paragrafoEhDataMinuta(texto: string): boolean {
  if (/\[DATA_ATUAL\]/i.test(texto)) return true;
  if (/\d{1,2}\s+de\s+[A-Za-zÀ-ú]+(?:\s+de)?\s+\d{4}/.test(texto)) return true;
  return /^\d{1,2}\/\d{2}\/\d{4}\.?$/.test(texto);
}

function paragrafoEhVazioAssinatura(texto: string): boolean {
  return texto.length === 0;
}

function definirFlagParagrafo(
  paragrafo: string,
  nome: "keepNext" | "keepLines" | "pageBreakBefore",
  ligado: boolean,
): string {
  const val = ligado ? "1" : "0";
  const re = new RegExp(`<w:${nome}\\b[^/]*/>`);
  if (re.test(paragrafo)) return paragrafo.replace(re, `<w:${nome} w:val="${val}"/>`);
  if (/<w:pPr>/.test(paragrafo)) {
    return paragrafo.replace(/<w:pPr>/, `<w:pPr><w:${nome} w:val="${val}"/>`);
  }
  return paragrafo.replace(/<w:p\b[^>]*>/, (abre) => `${abre}<w:pPr><w:${nome} w:val="${val}"/></w:pPr>`);
}

function removerQuebraDePaginaDoParagrafo(paragrafo: string): string {
  return paragrafo
    .replace(/<w:r\b[^>]*>\s*<w:br\b[^>]*w:type="page"[^/]*\/>\s*<\/w:r>/g, "")
    .replace(/<w:br\b[^>]*w:type="page"[^/]*\/>/g, "");
}

function indiceBlocoAssinatura(
  textos: string[],
): { inicio: number; fim: number } | null {
  let idxTestemunhas = -1;
  let idxPartes = -1;
  for (let i = textos.length - 1; i >= 0; i--) {
    if (idxTestemunhas < 0 && paragrafoEhAssinaturaTestemunhas(textos[i] ?? "")) {
      idxTestemunhas = i;
    }
    if (idxPartes < 0 && paragrafoEhAssinaturaPartes(textos[i] ?? "")) {
      idxPartes = i;
    }
    if (idxTestemunhas >= 0 && idxPartes >= 0) break;
  }
  if (idxPartes < 0 || idxTestemunhas < 0 || idxPartes > idxTestemunhas) return null;
  if (idxTestemunhas - idxPartes > 12) return null;

  let inicio = idxPartes;
  if (inicio > 0 && paragrafoEhDataMinuta(textos[inicio - 1] ?? "")) inicio -= 1;
  while (inicio > 0 && paragrafoEhVazioAssinatura(textos[inicio - 1] ?? "")) inicio -= 1;
  if (inicio > 0 && paragrafoEhEncerramentoMinuta(textos[inicio - 1] ?? "")) inicio -= 1;
  return { inicio, fim: idxTestemunhas };
}

/**
 * Mantém as 4 assinaturas (partes + testemunhas) juntas: keepNext/keepLines.
 * Não força quebra de página — só vai para a próxima se o bloco inteiro não couber.
 */
export function manterBlocoAssinaturaNaMesmaPaginaXml(xml: string): string {
  const regexPara = /<w:p\b[\s\S]*?<\/w:p>/g;
  const paras = xml.match(regexPara);
  if (!paras?.length) return xml;

  const textos = paras.map(textoVisivelParagrafoAssinatura);
  const bloco = indiceBlocoAssinatura(textos);
  if (!bloco) return xml;

  const novos = paras.map((paragrafo, i) => {
    if (i < bloco.inicio || i > bloco.fim) return paragrafo;
    let atual = i === bloco.inicio ? removerQuebraDePaginaDoParagrafo(paragrafo) : paragrafo;
    atual = definirFlagParagrafo(atual, "keepLines", true);
    atual = definirFlagParagrafo(atual, "keepNext", i < bloco.fim);
    atual = definirFlagParagrafo(atual, "pageBreakBefore", false);
    return atual;
  });

  let indice = 0;
  return xml.replace(regexPara, () => novos[indice++] ?? "");
}

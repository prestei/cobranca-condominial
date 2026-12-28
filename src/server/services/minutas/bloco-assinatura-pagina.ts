import {
  normalizarTermosNeutrosMinutaNoXml,
  RE_ROTULO_ASSINATURA_DEVEDOR,
  ROTULO_ASSINATURA_DEVEDOR_NEUTRO,
} from "@/lib/minutas/termos-neutros-minuta";

function textoVisivelParagrafoAssinatura(paragrafoXml: string): string {
  return paragrafoXml
    .replace(/<[^>]+>/g, " ")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function paragrafoEhAssinaturaPartes(texto: string): boolean {
  return RE_ROTULO_ASSINATURA_DEVEDOR.test(texto) && /COND[ÔO]M[IÍ]NIO\s+CREDOR/i.test(texto);
}

function paragrafoEhAssinaturaTestemunhas(texto: string): boolean {
  const n = texto.toUpperCase();
  return n.includes("TESTEMUNHA 01") && n.includes("TESTEMUNHA 02");
}

function paragrafoEhEncerramentoMinuta(texto: string): boolean {
  return /justas e contratadas/i.test(texto) || /testemunhas abaixo/i.test(texto);
}

function paragrafoEhTituloClausula(texto: string): boolean {
  return /CL[ÁA]USULA\s*\d+/i.test(texto);
}

function paragrafoTemAssinaturaTestemunha(texto: string): boolean {
  return /TESTEMUNHA\s*0?1/i.test(texto);
}

function indiceUltimaClausula(textos: string[], limite: number): number {
  for (let i = Math.min(limite, textos.length) - 1; i >= 0; i--) {
    if (paragrafoEhTituloClausula(textos[i] ?? "")) return i;
  }
  return -1;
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
 * Mantém as 4 assinaturas juntas e, com elas, pelo menos a última cláusula.
 * Não força quebra de página — só vai para a próxima se o bloco inteiro não couber.
 */
export function manterBlocoAssinaturaNaMesmaPaginaXml(xml: string): string {
  const regexPara = /<w:p\b[\s\S]*?<\/w:p>/g;
  const paras = xml.match(regexPara);
  if (!paras?.length) return xml;

  const textos = paras.map(textoVisivelParagrafoAssinatura);
  const bloco = indiceBlocoAssinatura(textos);
  const temAssinatura = Boolean(bloco) || textos.some(paragrafoTemAssinaturaTestemunha);
  if (!temAssinatura) return xml;

  let fim = bloco?.fim ?? textos.length - 1;
  while (fim > 0 && paragrafoEhVazioAssinatura(textos[fim] ?? "")) fim -= 1;

  let inicio = bloco?.inicio ?? fim;
  if (!bloco) {
    while (inicio > 0 && paragrafoEhVazioAssinatura(textos[inicio - 1] ?? "")) inicio -= 1;
    if (inicio > 0 && paragrafoEhDataMinuta(textos[inicio - 1] ?? "")) inicio -= 1;
    while (inicio > 0 && paragrafoEhVazioAssinatura(textos[inicio - 1] ?? "")) inicio -= 1;
    if (inicio > 0 && paragrafoEhEncerramentoMinuta(textos[inicio - 1] ?? "")) inicio -= 1;
    while (inicio > 0 && paragrafoEhVazioAssinatura(textos[inicio - 1] ?? "")) inicio -= 1;
  }
  const idxClausula = indiceUltimaClausula(textos, inicio);
  if (idxClausula >= 0) inicio = idxClausula;
  if (inicio > fim) return xml;

  const novos = paras.map((paragrafo, i) => {
    if (i < inicio || i > fim) return paragrafo;
    let atual = removerQuebraDePaginaDoParagrafo(paragrafo);
    atual = definirFlagParagrafo(atual, "keepLines", true);
    atual = definirFlagParagrafo(atual, "keepNext", i < fim);
    atual = definirFlagParagrafo(atual, "pageBreakBefore", false);
    return atual;
  });

  let indice = 0;
  return xml.replace(regexPara, () => novos[indice++] ?? "");
}

const LARGURA_TABELA_ASSINATURA_DXA = 9360;
const LARGURA_COLUNA_ASSINATURA_DXA = 4200;
const LARGURA_MEIO_ASSINATURA_DXA = 960;
const RPR_ASSINATURA_PADRAO = "<w:rPr><w:sz w:val=\"22\"/><w:szCs w:val=\"22\"/></w:rPr>";

function bordasNulasCelulaAssinatura(): string {
  return `<w:tcBorders>
      <w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      <w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      <w:bottom w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      <w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>
    </w:tcBorders>`;
}

function escaparTextoAssinaturaPdf(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function primeiroRPrDeParagrafo(paragrafoXml: string): string {
  return paragrafoXml.match(/<w:rPr\b[\s\S]*?<\/w:rPr>/)?.[0] ?? "";
}

function rPrAssinaturaSemNegrito(rPr: string): string {
  const base = (rPr || RPR_ASSINATURA_PADRAO)
    .replace(/<w:bCs\b[^/]*\/>/gi, "")
    .replace(/<w:b\b[^/]*\/>/gi, "")
    .replace(/<w:bCs\b[^>]*>[\s\S]*?<\/w:bCs>/gi, "")
    .replace(/<w:b\b[^>]*>[\s\S]*?<\/w:b>/gi, "");
  return /<w:sz\b/i.test(base) ? base : base.replace(/<w:rPr\b([^>]*)>/i, '<w:rPr$1><w:sz w:val="22"/><w:szCs w:val="22"/>');
}

function rPrAssinaturaComNegrito(rPr: string): string {
  const base = rPrAssinaturaSemNegrito(rPr);
  return base.replace(/<w:rPr\b([^>]*)>/i, "<w:rPr$1><w:b/>");
}

function sublinhadoDoParagrafoAssinatura(paragrafoXml: string): string {
  const visivel = paragrafoXml.replace(/<[^>]+>/g, "");
  return visivel.match(/_{12,}/)?.[0] ?? "________________________________";
}

function runTextoAssinaturaPdf(texto: string, rPr: string): string {
  if (!texto) return "";
  return `<w:r>${rPr}<w:t xml:space="preserve">${escaparTextoAssinaturaPdf(texto)}</w:t></w:r>`;
}

function celulaTextoAssinaturaPdf(
  texto: string,
  rPr: string,
  opcoes?: { before?: number; after?: number },
): string {
  const before = opcoes?.before ?? 0;
  const after = opcoes?.after ?? 0;
  return `<w:tc>
  <w:tcPr>
    <w:tcW w:w="${LARGURA_COLUNA_ASSINATURA_DXA}" w:type="dxa"/>
    ${bordasNulasCelulaAssinatura()}
    <w:tcMar>
      <w:top w:w="0" w:type="dxa"/><w:left w:w="0" w:type="dxa"/>
      <w:bottom w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/>
    </w:tcMar>
  </w:tcPr>
  <w:p>
    <w:pPr>
      <w:keepNext w:val="1"/><w:keepLines w:val="1"/>
      <w:jc w:val="left"/>
      <w:spacing w:after="${after}" w:before="${before}" w:line="240" w:lineRule="auto"/>
      ${rPr}
    </w:pPr>
    ${runTextoAssinaturaPdf(texto, rPr)}
  </w:p>
</w:tc>`;
}

function celulaMeioAssinaturaPdf(): string {
  return `<w:tc>
  <w:tcPr>
    <w:tcW w:w="${LARGURA_MEIO_ASSINATURA_DXA}" w:type="dxa"/>
    ${bordasNulasCelulaAssinatura()}
  </w:tcPr>
  <w:p><w:pPr><w:spacing w:after="0" w:before="0"/></w:pPr></w:p>
</w:tc>`;
}

function linhaAssinaturaPdf(esquerda: string, direita: string, rPr: string, before = 0, after = 0): string {
  return `<w:tr><w:trPr><w:cantSplit/></w:trPr>${celulaTextoAssinaturaPdf(esquerda, rPr, { before, after })}${celulaMeioAssinaturaPdf()}${celulaTextoAssinaturaPdf(direita, rPr, { before, after })}</w:tr>`;
}

function rotuloDevedorDoTexto(_texto: string): string {
  return ROTULO_ASSINATURA_DEVEDOR_NEUTRO;
}

function paragrafoEhNomeDevedorAssinatura(texto: string): boolean {
  if (!texto || texto.length > 120) return false;
  const n = texto.toLocaleUpperCase("pt-BR");
  if (/TESTEMUNHA|CONDOM|CREDOR|CLÁUSULA|^_+$/.test(n)) return false;
  if (/^\[.+\]$/.test(texto)) return true;
  return /^[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ\s.'’-]+$/.test(texto);
}

function paragrafoEhSoCpfAssinatura(texto: string): boolean {
  const n = texto.replace(/\s+/g, " ").trim().toUpperCase();
  return /^CPF:\s*(CPF:)?$/.test(n);
}

function montarTabelaAssinaturaMinutaPdf(opcoes: {
  rotuloDevedor: string;
  nomeDevedor: string;
  rPr: string;
  sublinhado: string;
}): string {
  const rPr = rPrAssinaturaSemNegrito(opcoes.rPr);
  const rPrNome = rPrAssinaturaComNegrito(opcoes.rPr);
  const linha = opcoes.sublinhado;
  const linhas = [
    linhaAssinaturaPdf(linha, linha, rPr, 200, 80),
    linhaAssinaturaPdf(opcoes.rotuloDevedor, "CONDOMÍNIO CREDOR", rPr, 0, 0),
    opcoes.nomeDevedor ? linhaAssinaturaPdf(opcoes.nomeDevedor, "", rPrNome, 0, 0) : "",
    linhaAssinaturaPdf(linha, linha, rPr, 280, 80),
    linhaAssinaturaPdf("TESTEMUNHA 01:", "TESTEMUNHA 02:", rPr, 0, 0),
    linhaAssinaturaPdf("CPF:", "CPF:", rPr, 0, 0),
  ].join("");
  return `<w:tbl>
  <w:tblPr>
    <w:tblW w:w="${LARGURA_TABELA_ASSINATURA_DXA}" w:type="dxa"/>
    <w:tblLayout w:type="fixed"/>
    <w:tblLook w:firstRow="0" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="1" w:noVBand="1"/>
    <w:tblBorders>
      <w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      <w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      <w:bottom w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      <w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      <w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      <w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/>
    </w:tblBorders>
    <w:tblCellMar>
      <w:top w:w="0" w:type="dxa"/><w:left w:w="0" w:type="dxa"/>
      <w:bottom w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/>
    </w:tblCellMar>
  </w:tblPr>
  <w:tblGrid>
    <w:gridCol w:w="${LARGURA_COLUNA_ASSINATURA_DXA}"/>
    <w:gridCol w:w="${LARGURA_MEIO_ASSINATURA_DXA}"/>
    <w:gridCol w:w="${LARGURA_COLUNA_ASSINATURA_DXA}"/>
  </w:tblGrid>
  ${linhas}
</w:tbl>`;
}

/**
 * Google Docs (PDF) ignora tabulação do modelo e desalinha as duas colunas.
 * Só na conversão para PDF: vira tabela fixa sem bordas.
 */
export function normalizarBlocoAssinaturaDuasColunasParaPdfXml(xml: string): string {
  const regexPara = /<w:p\b[\s\S]*?<\/w:p>/g;
  const paras = xml.match(regexPara);
  if (!paras?.length) return xml;

  const textos = paras.map(textoVisivelParagrafoAssinatura);
  let idxPartes = -1;
  let idxTestemunhas = -1;
  for (let i = 0; i < textos.length; i++) {
    if (paragrafoEhAssinaturaPartes(textos[i] ?? "")) idxPartes = i;
    if (paragrafoEhAssinaturaTestemunhas(textos[i] ?? "")) idxTestemunhas = i;
  }
  if (idxPartes < 0 || idxTestemunhas < 0 || idxTestemunhas <= idxPartes) return xml;

  let nomeDevedor = "";
  for (let i = idxPartes + 1; i < idxTestemunhas; i++) {
    if (paragrafoEhNomeDevedorAssinatura(textos[i] ?? "")) {
      nomeDevedor = textos[i] ?? "";
      break;
    }
  }

  let fim = idxTestemunhas;
  if (fim + 1 < textos.length && paragrafoEhSoCpfAssinatura(textos[fim + 1] ?? "")) {
    fim += 1;
  }

  const tabela = montarTabelaAssinaturaMinutaPdf({
    rotuloDevedor: rotuloDevedorDoTexto(textos[idxPartes] ?? ""),
    nomeDevedor,
    rPr: primeiroRPrDeParagrafo(paras[idxPartes] ?? ""),
    sublinhado: sublinhadoDoParagrafoAssinatura(paras[idxPartes] ?? ""),
  });
  const inicioXml = xml.indexOf(paras[idxPartes] ?? "");
  const ultimo = paras[fim] ?? "";
  const fimXml = xml.indexOf(ultimo, inicioXml) + ultimo.length;
  if (inicioXml < 0 || fimXml <= inicioXml) return xml;
  const espacoAposData =
    '<w:p><w:pPr><w:spacing w:before="0" w:after="240" w:line="240" w:lineRule="auto"/></w:pPr></w:p>';
  return `${xml.slice(0, inicioXml)}${espacoAposData}${tabela}${xml.slice(fimXml)}`;
}

import Docxtemplater from "docxtemplater";
import JSZip from "jszip";
import PizZip from "pizzip";
import {
  PESOS_LARGURA_COLUNAS_ANEXO,
  type AnexoComposicaoDebitos,
} from "@/lib/minutas/composicao-anexo-debitos";
import {
  ADVOGADO_IDENTIFICACAO_MINUTA,
  baixarGoogleDocumentoComoDocx,
  type MinutaDownloadFormato,
} from "@/lib/minutas/modelo";
import { colapsarCifroesDuplicados, formatarMoedaMinuta } from "@/lib/minutas/variaveis";


const PARTES_DOCX_PARA_CONVERSAO_PDF = /^word\/(document|header\d*|footer\d*)\.xml$/i;

/**
 * Tags `<a:ln/>` vazias em imagens do cabeçalho viram moldura no PDF (reamkit).
 * Remove só contornos sem preenchimento — linhas com `<a:solidFill>` permanecem.
 */
export function removerContornoVazioImagensWordXml(xml: string): string {
  const semAutoFechado = xml.replace(/<a:ln\s*\/>/g, "");
  return semAutoFechado.replace(/<a:ln>\s*<\/a:ln>/g, "");
}

const LARGURA_TABELA_ASSINATURA_DXA = 9360;
const LARGURA_COLUNA_ASSINATURA_DXA = LARGURA_TABELA_ASSINATURA_DXA / 2;
const FONTE_BLOCO_ASSINATURA = "Bookman Old Style";

function textoVisivelParagrafoComTabEEQuebra(paragrafoXml: string): string {
  return paragrafoXml
    .replace(/<w:tab\s*\/>/g, "\t")
    .replace(/<w:br[^>]*\/>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/\u00a0/g, " ");
}

function normalizarEspacosAssinatura(texto: string): string {
  return texto.replace(/\s+/g, " ").trim();
}

function dividirLinhaDuasColunasAssinatura(linha: string): { esquerda: string; direita: string } {
  const bruta = linha.replace(/\u00a0/g, " ");
  if (bruta.includes("\t")) {
    const partes = bruta.split("\t").map((p) => p.trim());
    return {
      esquerda: normalizarEspacosAssinatura(partes[0] ?? ""),
      direita: normalizarEspacosAssinatura(partes.slice(1).join(" ")),
    };
  }
  const sublinhados = bruta.match(/^(_{5,})\s+(_{5,})$/);
  if (sublinhados) {
    return { esquerda: sublinhados[1], direita: sublinhados[2] };
  }
  const meio = bruta.match(/^(.+?)\s{2,}(.+)$/);
  if (meio) {
    return {
      esquerda: normalizarEspacosAssinatura(meio[1]),
      direita: normalizarEspacosAssinatura(meio[2]),
    };
  }
  return { esquerda: normalizarEspacosAssinatura(bruta), direita: "" };
}

function linhasDuasColunasDeParagrafoAssinatura(paragrafoXml: string): { esquerda: string; direita: string }[] {
  const visivel = textoVisivelParagrafoComTabEEQuebra(paragrafoXml);
  return visivel
    .split("\n")
    .map((linha) => dividirLinhaDuasColunasAssinatura(linha))
    .filter((l) => l.esquerda || l.direita);
}

function paragrafoEhBlocoAssinaturaPartes(paragrafoXml: string): boolean {
  const maiusculo = textoVisivelParagrafoWordXml(paragrafoXml).toLocaleUpperCase("pt-BR");
  return (
    (maiusculo.includes("CONDÔMINA") || maiusculo.includes("CONDOMINA") || maiusculo.includes("CONDÔMINO")) &&
    maiusculo.includes("CREDOR") &&
    /_{3,}/.test(paragrafoXml)
  );
}

function paragrafoEhBlocoTestemunhas(paragrafoXml: string): boolean {
  return /TESTEMUNHA\s*0?1/i.test(textoVisivelParagrafoWordXml(paragrafoXml));
}

function paragrafoEhNomeDevedorAbaixoAssinatura(paragrafoXml: string): boolean {
  const texto = normalizarEspacosAssinatura(textoVisivelParagrafoWordXml(paragrafoXml));
  if (!texto || texto.length > 120) return false;
  const maiusculo = texto.toLocaleUpperCase("pt-BR");
  if (/TESTEMUNHA|CONDOM|CREDOR|CLÁUSULA|_{3,}/.test(maiusculo)) return false;
  if (/^\[.+\]$/.test(texto)) return true;
  return /^[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ\s.'-]+$/.test(texto);
}

function runTextoAssinaturaPdfOoxml(texto: string, negrito = false): string {
  const conteudo = texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
  const negritoTag = negrito ? "<w:b/><w:bCs/>" : "";
  return `<w:r><w:rPr><w:rFonts w:ascii="${FONTE_BLOCO_ASSINATURA}" w:hAnsi="${FONTE_BLOCO_ASSINATURA}" w:cs="${FONTE_BLOCO_ASSINATURA}"/>${negritoTag}<w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr><w:t xml:space="preserve">${conteudo}</w:t></w:r>`;
}

function celulaAssinaturaPdfOoxml(texto: string, negrito = false): string {
  const alinhamento =
    /^_{3,}$/.test(texto.trim()) || /^CPF:/i.test(texto.trim()) ? "center" : "left";
  const run = texto ? runTextoAssinaturaPdfOoxml(texto, negrito) : "";
  return `<w:tc>
  <w:tcPr>
    <w:tcW w:w="${LARGURA_COLUNA_ASSINATURA_DXA}" w:type="dxa"/>
    <w:tcBorders>
      <w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/>
    </w:tcBorders>
    <w:tcMar>
      <w:top w:w="40" w:type="dxa"/><w:left w:w="60" w:type="dxa"/>
      <w:bottom w:w="40" w:type="dxa"/><w:right w:w="60" w:type="dxa"/>
    </w:tcMar>
  </w:tcPr>
  <w:p><w:pPr><w:jc w:val="${alinhamento}"/><w:spacing w:after="0" w:before="0"/></w:pPr>${run}</w:p>
</w:tc>`;
}

function tabelaAssinaturaDuasColunasPdfOoxml(
  linhas: { esquerda: string; direita: string }[],
): string {
  const linhasTbl = linhas
    .map((linha) => {
      const negritoNome = (texto: string) =>
        texto.length > 2 && !/[:_]/.test(texto) && /^[A-ZÀ-Ú]/.test(texto.trim());
      const negritoEsquerda =
        /DEVEDOR|CREDOR|TESTEMUNHA/i.test(linha.esquerda) || negritoNome(linha.esquerda);
      const negritoDireita =
        /DEVEDOR|CREDOR|TESTEMUNHA/i.test(linha.direita) || negritoNome(linha.direita);
      return `<w:tr>${celulaAssinaturaPdfOoxml(linha.esquerda, negritoEsquerda)}${celulaAssinaturaPdfOoxml(linha.direita, negritoDireita)}</w:tr>`;
    })
    .join("");
  return `<w:tbl>
  <w:tblPr>
    <w:tblW w:w="${LARGURA_TABELA_ASSINATURA_DXA}" w:type="dxa"/>
    <w:tblLayout w:type="fixed"/>
    <w:tblBorders>
      <w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/>
      <w:insideH w:val="nil"/><w:insideV w:val="nil"/>
    </w:tblBorders>
  </w:tblPr>
  <w:tblGrid>
    <w:gridCol w:w="${LARGURA_COLUNA_ASSINATURA_DXA}"/>
    <w:gridCol w:w="${LARGURA_COLUNA_ASSINATURA_DXA}"/>
  </w:tblGrid>
  ${linhasTbl}
</w:tbl>`;
}

/** Modelo minuta-oficial: assinaturas em parágrafos com tabulação — reamkit desalinha; vira tabela 2 colunas. */
export function normalizarBlocoAssinaturaDuasColunasParaPdfXml(xml: string): string {
  const reParagrafo = /<w:p\b[\s\S]*?<\/w:p>/g;
  const paragrafos = [...xml.matchAll(reParagrafo)].map((m) => m[0]);
  if (!paragrafos.length) return xml;

  let indicePartes = -1;
  let indiceTestemunhas = -1;
  for (let i = 0; i < paragrafos.length; i++) {
    if (paragrafoEhBlocoTestemunhas(paragrafos[i])) indiceTestemunhas = i;
    if (paragrafoEhBlocoAssinaturaPartes(paragrafos[i])) indicePartes = i;
  }
  if (indicePartes < 0 || indiceTestemunhas < 0 || indiceTestemunhas <= indicePartes) return xml;

  let indiceNome = -1;
  if (
    indiceTestemunhas - indicePartes === 2 &&
    paragrafoEhNomeDevedorAbaixoAssinatura(paragrafos[indicePartes + 1])
  ) {
    indiceNome = indicePartes + 1;
  }

  const linhas = [
    ...linhasDuasColunasDeParagrafoAssinatura(paragrafos[indicePartes]),
    ...(indiceNome >= 0
      ? [{ esquerda: normalizarEspacosAssinatura(textoVisivelParagrafoWordXml(paragrafos[indiceNome])), direita: "" }]
      : []),
    ...linhasDuasColunasDeParagrafoAssinatura(paragrafos[indiceTestemunhas]),
  ];
  if (!linhas.length) return xml;

  const tabela = tabelaAssinaturaDuasColunasPdfOoxml(linhas);
  const inicio = xml.indexOf(paragrafos[indicePartes]);
  const fim = xml.indexOf(paragrafos[indiceTestemunhas]) + paragrafos[indiceTestemunhas].length;
  if (inicio < 0 || fim <= inicio) return xml;
  return `${xml.slice(0, inicio)}${tabela}${xml.slice(fim)}`;
}

async function prepararDocxParaConversaoPdf(docx: ArrayBuffer): Promise<ArrayBuffer> {
  const zip = await JSZip.loadAsync(docx);
  let alterou = false;
  for (const nome of listarPartesWordXmlNoZip(zip.files as Record<string, unknown>)) {
    if (!PARTES_DOCX_PARA_CONVERSAO_PDF.test(nome)) continue;
    const entry = zip.file(nome);
    if (!entry) continue;
    const xml = await entry.async("string");
    let normalizado = removerContornoVazioImagensWordXml(xml);
    if (/^word\/document\.xml$/i.test(nome)) {
      normalizado = normalizarBlocoAssinaturaDuasColunasParaPdfXml(normalizado);
    }
    if (normalizado !== xml) {
      zip.file(nome, normalizado);
      alterou = true;
    }
  }
  if (!alterou) return docx;
  return zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" });
}

/** Converte DOCX em PDF no servidor (biblioteca pura, sem binários externos). */
export async function converterDocxParaPdfLocal(docx: ArrayBuffer): Promise<ArrayBuffer> {
  if (docx.byteLength < 100) {
    throw new Error("DOCX inválido para conversão.");
  }
  const docxPronto = await prepararDocxParaConversaoPdf(docx);
  const { Ream } = await import("reamkit");
  const pdf = await Ream.parse(new Uint8Array(docxPronto)).convert("pdf");
  if (pdf.byteLength < 100) {
    throw new Error("PDF gerado está vazio.");
  }
  return pdf.buffer.slice(pdf.byteOffset, pdf.byteOffset + pdf.byteLength);
}

// --- docx-normalizar-moeda.ts ---
/** Chaves de cláusula com valor monetário formatado (não inclui *_EXTENSO). */
export const CHAVES_MOEDA_MARCADOR_MINUTA = [
  "VALOR_DIVIDA_ORIGINAL",
  "VALOR_NEGOCIADO",
  "VALOR_ENTRADA",
  "VALOR_PARCELA",
] as const;

export function parteNumericaMoedaMinuta(valor: string): string {
  const t = valor.trim();
  if (!t || t === "—") return t;
  return t.replace(/^R\$[\s\u00a0]*/, "");
}

/** Remove «R$» / «R$$» fixos antes do marcador (modelos legados). */
export function preprocessRemoverSimboloRealAntesMarcadoresMoeda(xml: string): string {
  let t = xml;
  for (const chave of CHAVES_MOEDA_MARCADOR_MINUTA) {
    const esc = chave.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    t = t.replace(new RegExp(`R\\$+[\\s\u00a0]*\\[${esc}\\]`, "gi"), `[${chave}]`);
  }
  return t;
}

/**
 * Raiz: em todo o XML, $$ → $ (R$$112,59 → R$112,59), inclusive $ extra no run seguinte.
 */
export function colapsarCifroesDuplicadosNoXml(xml: string): string {
  const comUmCifrao = xml.replace(/\$+/g, "$");
  let anteriorTerminouComCifrao = false;
  return comUmCifrao.replace(/(<w:t[^>]*>)([^<]*)(<\/w:t>)/g, (_, abre, texto: string, fecha) => {
    let t = texto.replace(/\$+/g, "$");
    if (anteriorTerminouComCifrao && t.startsWith("$")) t = t.slice(1);
    anteriorTerminouComCifrao = t.replace(/\s+$/g, "").endsWith("$");
    return abre + t + fecha;
  });
}

export function normalizarMoedaDuplicadaNoXml(xml: string): string {
  return colapsarCifroesDuplicadosNoXml(xml);
}

const PADRAO_MOEDA_NO_TEXTO =
  /R\$+[\s\u00a0]*(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}/g;

function escaparTextoWt(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function atributosPreservacaoWt(texto: string): string {
  return /^\s|\s$/.test(texto) ? ' xml:space="preserve"' : "";
}

function adicionarNegritoAoRPr(rPr: string): string {
  if (!rPr) return "<w:rPr><w:b/></w:rPr>";
  if (/<w:b\b/i.test(rPr)) return rPr;
  if (/<w:rPr\b/i.test(rPr)) {
    return rPr.replace(/<w:rPr\b([^>]*)>/i, "<w:rPr$1><w:b/>");
  }
  return `<w:rPr><w:b/></w:rPr>${rPr}`;
}

function extrairRPrDeInteriorRun(interior: string): string {
  const m = interior.match(/<w:rPr\b[\s\S]*?<\/w:rPr>/);
  return m?.[0] ?? "";
}

function textoDeInteriorRun(interior: string): string {
  return [...interior.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("");
}

function runSomenteTexto(interior: string): boolean {
  const stripped = interior.replace(/<w:rPr\b[\s\S]*?<\/w:rPr>/g, "").trim();
  return /^<w:t\b[\s\S]*<\/w:t>$/i.test(stripped);
}

function montarRunTexto(attrs: string, rPr: string, texto: string, negrito: boolean): string {
  if (!texto) return "";
  const pr = negrito ? adicionarNegritoAoRPr(rPr) : rPr;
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
  return partes;
}

function contemMoedaClausula(texto: string): boolean {
  return /R\$+[\s\u00a0]*(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}/.test(texto);
}

function processarRunMoedaNegrito(attrs: string, interior: string): string {
  const texto = textoDeInteriorRun(interior);
  if (!contemMoedaClausula(texto)) return `<w:r${attrs}>${interior}</w:r>`;
  const rPr = extrairRPrDeInteriorRun(interior);
  const segmentos = segmentosComMoedaNegrito(texto);
  if (segmentos.length <= 1 && !segmentos[0]?.negrito) {
    return `<w:r${attrs}>${interior}</w:r>`;
  }
  return segmentos
    .filter((s) => s.texto.length > 0)
    .map((s) => montarRunTexto(attrs, rPr, s.texto, s.negrito))
    .join("");
}

function processarInteriorParagrafoMoeda(interior: string): string {
  const runRe = /<w:r\b([^>]*)>([\s\S]*?)<\/w:r>/g;
  const runs = [...interior.matchAll(runRe)];
  if (!runs.length) return interior;

  const textoParagrafo = runs.map((r) => textoDeInteriorRun(r[2])).join("");
  if (!contemMoedaClausula(textoParagrafo)) return interior;

  if (runs.every((r) => runSomenteTexto(r[2]))) {
    const rPr = extrairRPrDeInteriorRun(runs[0]![2]);
    const attrs = runs[0]![1] ?? "";
    const segmentos = segmentosComMoedaNegrito(textoParagrafo);
    if (!segmentos.some((s) => s.negrito)) return interior;
    const novosRuns = segmentos
      .filter((s) => s.texto.length > 0)
      .map((s) => montarRunTexto(attrs, rPr, s.texto, s.negrito))
      .join("");
    const primeiro = runs[0]!;
    const ultimo = runs[runs.length - 1]!;
    return `${interior.slice(0, primeiro.index)}${novosRuns}${interior.slice(ultimo.index! + ultimo[0].length)}`;
  }

  let saida = interior;
  for (let i = runs.length - 1; i >= 0; i--) {
    const run = runs[i]!;
    const novo = processarRunMoedaNegrito(run[1] ?? "", run[2]);
    if (novo === run[0]) continue;
    const inicio = run.index ?? 0;
    saida = `${saida.slice(0, inicio)}${novo}${saida.slice(inicio + run[0].length)}`;
  }
  return saida;
}

/** Negrito nos valores «R$…» das cláusulas (entrada, parcelas, etc.), mesmo no meio do parágrafo. */
export function negritarValoresReaisNoXml(xml: string): string {
  return xml.replace(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g, (paragrafo) => {
    const abre = paragrafo.match(/^<w:p\b[^>]*>/)?.[0] ?? "<w:p>";
    const interior = paragrafo.slice(abre.length, paragrafo.length - "</w:p>".length);
    const processado = processarInteriorParagrafoMoeda(interior);
    if (processado === interior) return paragrafo;
    return `${abre}${processado}</w:p>`;
  });
}

export function canonizarVariaveisMoedaParaDocx(variaveis: Record<string, string>): Record<string, string> {
  const dados = { ...variaveis };
  for (const chave of CHAVES_MOEDA_MARCADOR_MINUTA) {
    const valor = dados[chave];
    if (!valor?.trim() || valor === "—") continue;
    dados[chave] = colapsarCifroesDuplicados(formatarMoedaMinuta(valor));
  }
  return dados;
}

/** @deprecated use canonizarVariaveisMoedaParaDocx */
export function ajustarValoresMoedaParaModeloDocx(
  variaveis: Record<string, string>,
  _xmlConcatenadoModelo: string,
): Record<string, string> {
  return canonizarVariaveisMoedaParaDocx(variaveis);
}

export function listarPartesWordXmlNoZip(files: Record<string, unknown>): string[] {
  return Object.keys(files).filter((nome) => /^word\/.*\.xml$/i.test(nome));
}

function textoVisivelParagrafoWordXml(paragrafoXml: string): string {
  return paragrafoXml.replace(/<[^>]+>/g, "").trim();
}

function paragrafoTemImagemCabecalhoMinuta(paragrafoXml: string): boolean {
  return /<w:drawing/.test(paragrafoXml);
}

function paragrafoSoComBordaInferiorSemConteudo(paragrafoXml: string): boolean {
  if (!/<w:bottom[^>]*w:val="single"/.test(paragrafoXml)) return false;
  if (paragrafoTemImagemCabecalhoMinuta(paragrafoXml)) return false;
  return textoVisivelParagrafoWordXml(paragrafoXml).length === 0;
}

function removerBordaInferiorParagrafoWordXml(paragrafoXml: string): string {
  if (!/<w:pBdr[\s\S]*?<w:bottom[^>]*w:val="single"/.test(paragrafoXml)) return paragrafoXml;
  return paragrafoXml.replace(
    /<w:bottom[^>]*w:val="single"[^/]*\/>/,
    '<w:bottom w:space="0" w:sz="0" w:val="nil"/>',
  );
}

/** Cabeçalho minuta-oficial: logo + linha gráfica + parágrafo vazio com borda → uma linha só. */
export function normalizarCabecalhoDuplaLinhaMinutaXml(xml: string): string {
  const normalizado = xml.replace(/<w:p\b[\s\S]*?<\/w:p>/g, (paragrafo) => {
    if (paragrafoSoComBordaInferiorSemConteudo(paragrafo)) return "";
    if (paragrafoTemImagemCabecalhoMinuta(paragrafo)) {
      return removerBordaInferiorParagrafoWordXml(paragrafo);
    }
    return paragrafo;
  });
  return normalizado === xml ? xml : normalizado;
}

// --- docx-clausula-honorarios.ts ---
export function fraseVencimentoBoletoHonorarios(dataDdMmYyyy: string): string {
  const d = dataDdMmYyyy.trim();
  if (!d || d === "—") return "";
  if (/^com\s+vencimento\s+para\s+o\s+dia\s+/i.test(d)) return d;
  return `com vencimento para o dia ${d}`;
}

function textoVisivelXml(xml: string): string {
  return xml.replace(/<[^>]+>/g, "");
}

/** Modelo legado com «com $[VENCIMENTO_BOLETO_HONORARIOS]» ou «com […]». */
export function modeloUsaPrefixoComVencimentoHonorarios(xmlModelo: string): boolean {
  const visivel = textoVisivelXml(xmlModelo);
  return (
    /com\s*\$+\s*\[VENCIMENTO_BOLETO_HONORARIOS\]/i.test(visivel) ||
    /com\s+\[VENCIMENTO_BOLETO_HONORARIOS\]/i.test(visivel) ||
    /com\s+vencimento\s+para\s+o\s+dia\s*\[VENCIMENTO_BOLETO_HONORARIOS\]/i.test(visivel)
  );
}

/** Modelo com nome/CPF fixo antes de `[ADVOGADO_CPF]`. */
export function modeloTemTextoAdvogadoAntesMarcador(xmlModelo: string): boolean {
  const token = "[ADVOGADO_CPF]";
  let idx = xmlModelo.indexOf(token);
  while (idx >= 0) {
    const trecho = textoVisivelXml(xmlModelo.slice(Math.max(0, idx - 900), idx));
    if (/DANIEL\s+CÂMERA|OAB|CPF\s*:/i.test(trecho)) return true;
    idx = xmlModelo.indexOf(token, idx + token.length);
  }
  return false;
}

/** Remove prefixos de exemplo no XML para o marcador receber o texto completo do sistema. */
export function preprocessarXmlModeloLegadoMinuta(xml: string): string {
  let t = xml;
  t = t.replace(
    /com\s*vencimento\s+para\s+o\s+dia\s*(\[VENCIMENTO_BOLETO_HONORARIOS\])/gi,
    "$1",
  );
  t = t.replace(/com\s*\$+\s*(\[VENCIMENTO_BOLETO_HONORARIOS\])/gi, "$1");
  t = t.replace(/com\s+(\[VENCIMENTO_BOLETO_HONORARIOS\])/gi, "$1");

  t = t.replace(
    /DANIEL CÂMERA JORGE\s*\(OAB\/BA 23\.242\)\s*-\s*CPF:\s*/gi,
    "",
  );
  return t;
}

export function ajustarVariaveisHonorariosAdvogadoDocx(
  variaveis: Record<string, string>,
  _xmlModelo: string,
): Record<string, string> {
  const dados = { ...variaveis };
  const venc = dados.VENCIMENTO_BOLETO_HONORARIOS?.trim() ?? "";
  if (venc && venc !== "—") {
    const soData = venc.replace(/^com\s+vencimento\s+para\s+o\s+dia\s+/i, "").trim();
    dados.VENCIMENTO_BOLETO_HONORARIOS = fraseVencimentoBoletoHonorarios(soData);
  }
  dados.ADVOGADO_CPF = ADVOGADO_IDENTIFICACAO_MINUTA;
  return dados;
}

/** Corrige «com $28/12/…» e frases incompletas após o preenchimento (modelos legados). */
export function normalizarVencimentoHonorariosNoXml(xml: string, dataDdMmYyyy: string): string {
  const data = dataDdMmYyyy.trim();
  if (!data || data === "—") return xml;
  const frase = fraseVencimentoBoletoHonorarios(
    data.replace(/^com\s+vencimento\s+para\s+o\s+dia\s+/i, ""),
  );
  if (!frase) return xml;

  let t = xml;
  t = t.replace(/com\s*\$1\d{2}\/\d{2}\/\d{4}/gi, frase);
  t = t.replace(/com\s*\$\d{1,2}\/\d{2}\/\d{4}/gi, frase);
  t = t.replace(/com\s*\$(?=\d{2}\/\d{2}\/\d{4})/gi, "com vencimento para o dia ");
  t = t.replace(
    /(boleto bancário,\s*)com\s*(?:vencimento\s+para\s+o\s+dia\s*)?\$?\d{1,2}\/\d{2}\/\d{4}/gi,
    (_todo, prefixo: string) => `${prefixo}${frase}`,
  );
  t = t.replace(
    /(boleto bancário,\s*)(?!(?:com\s+vencimento))(\d{1,2}\/\d{2}\/\d{4})/gi,
    (_todo, prefixo: string) => `${prefixo}${frase}`,
  );
  return t;
}

export function extrairDataVencimentoHonorarios(variaveis: Record<string, string>): string {
  const bruto = variaveis.VENCIMENTO_BOLETO_HONORARIOS?.trim() ?? "";
  if (!bruto || bruto === "—") return "";
  return bruto.replace(/^com\s+vencimento\s+para\s+o\s+dia\s+/i, "").trim();
}

// --- docx-preencher-variaveis.ts ---
/** Marcadores substituídos depois (tabela no Anexo I). */
const MARCADORES_DEPOIS_NO_DOCX = new Set(["ANEXO_COMPOSICAO_DEBITOS"]);

export function prepararDadosMarcadoresDocx(variaveis: Record<string, string>): Record<string, string> {
  const dados: Record<string, string> = { ...variaveis };
  for (const chave of MARCADORES_DEPOIS_NO_DOCX) {
    if (!(chave in dados)) dados[chave] = "";
  }
  return dados;
}

function mensagemErroPreenchimentoDocx(error: unknown): string {
  const base = "Não foi possível preencher os marcadores no modelo DOCX.";
  if (error && typeof error === "object" && "properties" in error) {
    const props = (error as { properties?: { errors?: Array<{ properties?: { explanation?: string } }> } })
      .properties;
    const erros = props?.errors ?? [];
    const detalhes = erros
      .map((item) => item.properties?.explanation?.trim())
      .filter(Boolean)
      .slice(0, 3)
      .join(" ");
    if (detalhes) {
      return `${base} Verifique no Google Docs se cada [MARCADOR] está em texto contínuo (sem quebra de formatação). ${detalhes}`;
    }
  }
  if (error instanceof Error && error.message.trim()) {
    return `${base} ${error.message.trim()}`;
  }
  return base;
}

function xmlModeloWordDoZip(zip: PizZip): string {
  const partes = listarPartesWordXmlNoZip(zip.files);
  const trechos: string[] = [];
  for (const nome of partes) {
    const entry = zip.file(nome);
    if (entry) trechos.push(entry.asText());
  }
  return trechos.join("\n");
}

function aplicarNormalizacoesPosPreenchimentoNasPartesWord(
  zip: PizZip,
  variaveis: Record<string, string>,
): void {
  const dataVenc = extrairDataVencimentoHonorarios(variaveis);
  for (const nome of listarPartesWordXmlNoZip(zip.files)) {
    const entry = zip.file(nome);
    if (!entry) continue;
    let xml = entry.asText();
    xml = colapsarCifroesDuplicadosNoXml(xml);
    if (dataVenc) xml = normalizarVencimentoHonorariosNoXml(xml, dataVenc);
    xml = negritarValoresReaisNoXml(xml);
    if (/^word\/header\d*\.xml$/i.test(nome)) {
      xml = normalizarCabecalhoDuplaLinhaMinutaXml(xml);
    }
    zip.file(nome, xml);
  }
}

function preprocessarPartesWordNoZip(zip: PizZip): void {
  for (const nome of listarPartesWordXmlNoZip(zip.files)) {
    const entry = zip.file(nome);
    if (!entry) continue;
    const xml = entry.asText();
    let preprocessado = preprocessRemoverSimboloRealAntesMarcadoresMoeda(xml);
    preprocessado = preprocessarXmlModeloLegadoMinuta(preprocessado);
    if (preprocessado !== xml) zip.file(nome, preprocessado);
  }
}

/** Substitui [CHAVE] no DOCX exportado do modelo (mesmos marcadores do cadastro de minutas). */
export async function preencherMarcadoresNoDocx(
  docxBytes: ArrayBuffer,
  variaveis: Record<string, string>,
): Promise<ArrayBuffer> {
  const zip = new PizZip(Buffer.from(docxBytes));
  preprocessarPartesWordNoZip(zip);
  const xmlModelo = xmlModeloWordDoZip(zip);
  const dados = prepararDadosMarcadoresDocx(
    ajustarVariaveisHonorariosAdvogadoDocx(
      canonizarVariaveisMoedaParaDocx(ajustarValoresMoedaParaModeloDocx(variaveis, xmlModelo)),
      xmlModelo,
    ),
  );

  const doc = new Docxtemplater(zip, {
    delimiters: { start: "[", end: "]" },
    paragraphLoop: true,
    linebreaks: true,
    nullGetter: () => "",
  });
  try {
    doc.render(dados);
  } catch (error) {
    throw new Error(mensagemErroPreenchimentoDocx(error));
  }
  const zipSaida = doc.getZip();
  aplicarNormalizacoesPosPreenchimentoNasPartesWord(zipSaida, dados);
  return zipSaida.generate({ type: "arraybuffer", compression: "DEFLATE" });
}

// --- docx-anexo-injetar.ts ---
/** Espelha google-apps-script/termo-acordo-confissao-divida/Code.gs (Anexo I). */
const FONTE_TABELA_ANEXO = "Arial";
const TAMANHO_FONTE_TABELA_PT = 5;
const COR_FAIXA_TITULO_UNIDADE = "E4E8EB";
const COR_LINHA_ZEBRA = "EDF1F4";
const COR_FUNDO_CLARO = "FFFFFF";
const COR_BORDA_LINHA = "E4E6E8";
const COR_TEXTO_CABECALHO = "5F6368";
const INDICE_COLUNAS_MOEDA = 4;
const NUM_COLUNAS = 10;
const LARGURAS_COLUNAS_PESO = [...PESOS_LARGURA_COLUNAS_ANEXO];
const LARGURAS_COLUNAS_DXA = (() => {
  const soma = LARGURAS_COLUNAS_PESO.reduce((acc, n) => acc + n, 0);
  const util = 9360;
  let usado = 0;
  return LARGURAS_COLUNAS_PESO.map((peso, indice) => {
    if (indice === NUM_COLUNAS - 1) {
      return Math.max(560, util - usado);
    }
    const largura = Math.max(560, Math.round((util * peso) / soma));
    usado += largura;
    return largura;
  });
})();

const JC_LEFT = "left";
const JC_RIGHT = "right";
const JC_CENTER = "center";

function escaparXml(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function bordaSomenteHorizontalInferiorOoxml(): string {
  return `<w:top w:val="nil"/><w:left w:val="nil"/><w:right w:val="nil"/><w:bottom w:val="single" w:sz="6" w:space="0" w:color="${COR_BORDA_LINHA}"/>`;
}

function larguraCelulaAnexoDxa(indiceColuna: number, gridSpan = 1): number {
  let total = 0;
  for (let i = 0; i < gridSpan; i++) {
    total += LARGURAS_COLUNAS_DXA[indiceColuna + i] ?? 560;
  }
  return total;
}

function propriedadesRunOoxml(opcoes: { negrito?: boolean; cor?: string }): string {
  const partes = [
    `<w:rFonts w:ascii="${FONTE_TABELA_ANEXO}" w:hAnsi="${FONTE_TABELA_ANEXO}"/>`,
    `<w:sz w:val="${TAMANHO_FONTE_TABELA_PT * 2}"/>`,
    `<w:szCs w:val="${TAMANHO_FONTE_TABELA_PT * 2}"/>`,
  ];
  if (opcoes.negrito) partes.push("<w:b/>");
  if (opcoes.cor) partes.push(`<w:color w:val="${opcoes.cor}"/>`);
  return `<w:rPr>${partes.join("")}</w:rPr>`;
}

type OpcoesCelulaAnexo = {
  texto: string;
  negrito?: boolean;
  alinhamento?: string;
  fundo?: string;
  gridSpan?: number;
  indiceColuna?: number;
  corTexto?: string;
};

function celulaAnexoOoxml(opcoes: OpcoesCelulaAnexo): string {
  const alinh = opcoes.alinhamento ?? JC_LEFT;
  const fundo = opcoes.fundo ?? COR_FUNDO_CLARO;
  const gridSpan = opcoes.gridSpan ?? 1;
  const span = gridSpan > 1 ? `<w:gridSpan w:val="${gridSpan}"/>` : "";
  const indice = opcoes.indiceColuna ?? 0;
  const largura =
    gridSpan >= NUM_COLUNAS
      ? LARGURAS_COLUNAS_DXA.reduce((acc, n) => acc + n, 0)
      : larguraCelulaAnexoDxa(indice, gridSpan);
  const t = escaparXml(opcoes.texto ?? "");
  const run = `<w:r>${propriedadesRunOoxml({
    negrito: opcoes.negrito,
    cor: opcoes.corTexto,
  })}<w:t xml:space="preserve">${t}</w:t></w:r>`;
  return `<w:tc>
  <w:tcPr>
    ${span}
    <w:tcW w:w="${largura}" w:type="dxa"/>
    <w:shd w:val="clear" w:color="auto" w:fill="${fundo}"/>
    <w:tcMar>
      <w:top w:w="20" w:type="dxa"/>
      <w:left w:w="28" w:type="dxa"/>
      <w:bottom w:w="20" w:type="dxa"/>
      <w:right w:w="28" w:type="dxa"/>
    </w:tcMar>
    <w:tcBorders>${bordaSomenteHorizontalInferiorOoxml()}</w:tcBorders>
    <w:vAlign w:val="center"/>
  </w:tcPr>
  <w:p>
    <w:pPr><w:jc w:val="${alinh}"/></w:pPr>
    ${run}
  </w:p>
</w:tc>`;
}

function linhaDadosComFaixa(indiceLinhaDado: number): boolean {
  return indiceLinhaDado % 2 === 0;
}

function linhaTituloUnidadeOoxml(titulo: string): string {
  return `<w:tr>${celulaAnexoOoxml({
    texto: titulo,
    alinhamento: JC_CENTER,
    fundo: COR_FAIXA_TITULO_UNIDADE,
    gridSpan: NUM_COLUNAS,
    indiceColuna: 0,
  })}</w:tr>`;
}

function linhaCabecalhoColunasOoxml(): string {
  const colunas = ["Venc.", "Comp.", "Cód.", "Descrição", "Valor", "Juros", "Multa", "Atualiz.", "Honor.", "Total"];
  const celulas = colunas.map((texto, indice) =>
    celulaAnexoOoxml({
      texto,
      negrito: true,
      corTexto: COR_TEXTO_CABECALHO,
      alinhamento: indice >= INDICE_COLUNAS_MOEDA ? JC_RIGHT : JC_LEFT,
      fundo: COR_FUNDO_CLARO,
      indiceColuna: indice,
    }),
  );
  return `<w:tr>${celulas.join("")}</w:tr>`;
}

function linhaDebitoOoxml(valores: string[], indiceLinhaDado: number): string {
  const zebra = linhaDadosComFaixa(indiceLinhaDado);
  const fundo = zebra ? COR_LINHA_ZEBRA : COR_FUNDO_CLARO;
  const celulas = valores.map((texto, indice) =>
    celulaAnexoOoxml({
      texto,
      alinhamento: indice >= INDICE_COLUNAS_MOEDA ? JC_RIGHT : JC_LEFT,
      fundo,
      indiceColuna: indice,
    }),
  );
  return `<w:tr>${celulas.join("")}</w:tr>`;
}

function linhaTotalOoxml(totais: string[]): string {
  const celulas = [
    celulaAnexoOoxml({
      texto: "Total",
      negrito: true,
      gridSpan: 4,
      indiceColuna: 0,
      alinhamento: JC_LEFT,
      fundo: COR_FUNDO_CLARO,
    }),
    ...totais.slice(INDICE_COLUNAS_MOEDA).map((texto, offset) =>
      celulaAnexoOoxml({
        texto,
        negrito: true,
        alinhamento: JC_RIGHT,
        fundo: COR_FUNDO_CLARO,
        indiceColuna: INDICE_COLUNAS_MOEDA + offset,
      }),
    ),
  ];
  return `<w:tr>${celulas.join("")}</w:tr>`;
}

/** Mesma matriz lógica do Apps Script — título, cabeçalho, dados, total. */
export function matrizAnexoParaDocx(anexo: AnexoComposicaoDebitos): string[][] {
  const matriz: string[][] = [];
  const titulo = anexo.tituloUnidade?.trim();
  if (titulo) {
    matriz.push([titulo, ...Array(9).fill("")]);
  }
  matriz.push([
    "Venc.",
    "Comp.",
    "Cód.",
    "Descrição",
    "Valor",
    "Juros",
    "Multa",
    "Atualiz.",
    "Honor.",
    "Total",
  ]);
  for (const linha of anexo.linhas) {
    matriz.push([
      linha.vencimento,
      linha.comp,
      linha.cod,
      linha.descricao,
      linha.valor,
      linha.juros,
      linha.multa,
      linha.atualiz,
      linha.honor,
      linha.total,
    ]);
  }
  const totais = anexo.totais;
  matriz.push([
    "Total",
    "",
    "",
    "",
    totais.valor,
    totais.juros,
    totais.multa,
    totais.atualiz,
    totais.honor,
    totais.total,
  ]);
  return matriz;
}

export function gerarOoxmlTabelaAnexo(anexo: AnexoComposicaoDebitos): string {
  const linhasXml: string[] = [];
  const titulo = anexo.tituloUnidade?.trim();
  if (titulo) {
    linhasXml.push(linhaTituloUnidadeOoxml(titulo));
  }
  linhasXml.push(linhaCabecalhoColunasOoxml());
  anexo.linhas.forEach((linha, indice) => {
    linhasXml.push(
      linhaDebitoOoxml(
        [
          linha.vencimento,
          linha.comp,
          linha.cod,
          linha.descricao,
          linha.valor,
          linha.juros,
          linha.multa,
          linha.atualiz,
          linha.honor,
          linha.total,
        ],
        indice,
      ),
    );
  });
  const t = anexo.totais;
  linhasXml.push(
    linhaTotalOoxml([
      "Total",
      "",
      "",
      "",
      t.valor,
      t.juros,
      t.multa,
      t.atualiz,
      t.honor,
      t.total,
    ]),
  );

  const gridCols = LARGURAS_COLUNAS_DXA.map((largura) => `<w:gridCol w:w="${largura}"/>`).join("");
  return `<w:tbl>
  <w:tblPr>
    <w:tblW w:w="5000" w:type="pct"/>
    <w:tblLayout w:type="fixed"/>
    <w:tblBorders>
      <w:top w:val="nil"/>
      <w:left w:val="nil"/>
      <w:bottom w:val="nil"/>
      <w:right w:val="nil"/>
      <w:insideH w:val="nil"/>
      <w:insideV w:val="nil"/>
    </w:tblBorders>
    <w:tblCellMar>
      <w:top w:w="0" w:type="dxa"/>
      <w:left w:w="0" w:type="dxa"/>
      <w:bottom w:w="0" w:type="dxa"/>
      <w:right w:w="0" w:type="dxa"/>
    </w:tblCellMar>
  </w:tblPr>
  <w:tblGrid>${gridCols}</w:tblGrid>
  ${linhasXml.join("\n  ")}
</w:tbl>`;
}

const REGEX_TABELA_ANEXO = /<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/g;

function tabelaXmlPareceAnexo(tabelaXml: string): boolean {
  const texto = tabelaXml.replace(/<[^>]+>/g, "");
  return texto.includes("Venc.") && texto.includes("Total");
}

const MARCADORES_ANEXO_DOCX = ["[ANEXO_COMPOSICAO_DEBITOS]", "[ANEXO COMPOSICAO DEBITOS]"];

function removerMarcadoresAnexoDoXml(xml: string): string {
  let atualizado = xml;
  for (const marcador of MARCADORES_ANEXO_DOCX) {
    atualizado = atualizado.replaceAll(marcador, "");
  }
  return atualizado;
}

/** Título do Anexo I no modelo exportado do Google Docs (texto pode estar partido em vários w:t). */
const REGEX_TITULO_ANEXO_I_XML =
  /Anexo\s+I\s*(?:[–—\-]|\s)*\s*Composi[cç][aã]o\s+do\s+d[eé]bito/i;

function indiceAposFechamentoParagrafoDoAnexo(xml: string, indiceAposTitulo: number): number {
  const fechaParagrafo = xml.indexOf("</w:p>", indiceAposTitulo);
  if (fechaParagrafo < 0) return indiceAposTitulo;
  return fechaParagrafo + "</w:p>".length;
}

/** Substitui a tabela do Anexo I no document.xml (ou insere após o título do anexo). */
export function substituirTabelaAnexoNoDocumentXml(xml: string, anexo: AnexoComposicaoDebitos): string {
  const novaTabela = gerarOoxmlTabelaAnexo(anexo);
  const matchAnexo = REGEX_TITULO_ANEXO_I_XML.exec(xml);

  if (matchAnexo) {
    const fimTitulo = matchAnexo.index + matchAnexo[0].length;
    const inicioBusca = indiceAposFechamentoParagrafoDoAnexo(xml, fimTitulo);
    const trecho = xml.slice(inicioBusca);
    const idxTbl = trecho.search(/<w:tbl\b/);
    if (idxTbl >= 0) {
      const globalIdx = inicioBusca + idxTbl;
      const restante = xml.slice(globalIdx);
      const fechamento = restante.match(/^<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/);
      if (fechamento) {
        return removerMarcadoresAnexoDoXml(
          xml.slice(0, globalIdx) + novaTabela + xml.slice(globalIdx + fechamento[0].length),
        );
      }
    }
    return removerMarcadoresAnexoDoXml(`${xml.slice(0, inicioBusca)}${novaTabela}${xml.slice(inicioBusca)}`);
  }

  xml = removerMarcadoresAnexoDoXml(xml);

  let substituiu = false;
  const atualizado = xml.replace(REGEX_TABELA_ANEXO, (trecho) => {
    if (substituiu || !tabelaXmlPareceAnexo(trecho)) return trecho;
    substituiu = true;
    return novaTabela;
  });
  if (substituiu) return atualizado;

  throw new Error("Não foi possível localizar a tabela do Anexo I no DOCX.");
}

export async function aplicarAnexoComposicaoNoDocx(
  docxBytes: ArrayBuffer,
  anexo: AnexoComposicaoDebitos,
): Promise<ArrayBuffer> {
  if (!anexo.linhas.length) return docxBytes;
  const zip = await JSZip.loadAsync(docxBytes);
  const entry = zip.file("word/document.xml");
  if (!entry) {
    throw new Error("DOCX inválido: falta word/document.xml.");
  }
  const xmlOriginal = await entry.async("string");
  const xmlNovo = substituirTabelaAnexoNoDocumentXml(xmlOriginal, anexo);
  zip.file("word/document.xml", xmlNovo);
  return zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" });
}

// --- gerar-minuta-local.ts ---
function reaplicarNormalizacaoMoedaDocx(docx: ArrayBuffer): ArrayBuffer {
  const zip = new PizZip(Buffer.from(docx));
  for (const nome of listarPartesWordXmlNoZip(zip.files as Record<string, unknown>)) {
    const entry = zip.file(nome);
    if (!entry) continue;
    const xml = entry.asText();
    let normalizado = colapsarCifroesDuplicadosNoXml(xml);
    normalizado = negritarValoresReaisNoXml(normalizado);
    if (/^word\/header\d*\.xml$/i.test(nome)) {
      normalizado = normalizarCabecalhoDuplaLinhaMinutaXml(normalizado);
    }
    if (normalizado !== xml) zip.file(nome, normalizado);
  }
  return zip.generate({ type: "arraybuffer", compression: "DEFLATE" });
}

const MIME_MINUTA = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pdf: "application/pdf",
} as const;

/**
 * Geração do termo em um único pipeline no servidor:
 * modelo no Drive (cadastro em Minutas) → marcadores → Anexo I → DOCX ou PDF.
 */
export async function gerarMinutaArquivoLocal(input: {
  googleDocumentId: string;
  variaveis: Record<string, string>;
  anexo: AnexoComposicaoDebitos;
  formato: MinutaDownloadFormato;
  nomeArquivo: string;
}): Promise<{ bytes: ArrayBuffer; nomeArquivo: string; contentType: string }> {
  const modelo = await baixarGoogleDocumentoComoDocx(input.googleDocumentId);
  let docx = await preencherMarcadoresNoDocx(modelo, input.variaveis);
  docx = await aplicarAnexoComposicaoNoDocx(docx, input.anexo);
  docx = reaplicarNormalizacaoMoedaDocx(docx);

  if (input.formato === "docx") {
    return {
      bytes: docx,
      nomeArquivo: input.nomeArquivo,
      contentType: MIME_MINUTA.docx,
    };
  }

  const nomePdf = input.nomeArquivo.replace(/\.docx$/i, ".pdf");
  try {
    const pdf = await converterDocxParaPdfLocal(docx);
    return {
      bytes: pdf,
      nomeArquivo: nomePdf,
      contentType: MIME_MINUTA.pdf,
    };
  } catch {
    throw new Error("Não foi possível gerar o PDF. Baixe em DOCX e tente novamente.");
  }
}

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
import { lancarErroPdfMinutaUsuario } from "@/lib/minutas/erro-pdf";
import {
  colapsarCifroesDuplicados,
  colapsarSimboloRealRepetidoNoTexto,
  formatarMoedaMinuta,
} from "@/lib/minutas/variaveis";
import {
  manterBlocoAssinaturaNaMesmaPaginaXml,
  normalizarBlocoAssinaturaDuasColunasParaPdfXml,
} from "@/lib/minutas/bloco-assinatura-pagina";
import { normalizarClausulaPagamentoAvistaNoXml } from "@/lib/minutas/clausula-pagamento-avista";
import {
  normalizarTermosNeutrosMinutaNoXml,
  normalizarTermosNeutrosMinutaParagrafosParaPdfNoXml,
  RE_TITULO_CLAUSULA_1,
} from "@/lib/minutas/termos-neutros-minuta";


/** Converte o mesmo DOCX já preenchido no servidor em PDF (sem repreencher o modelo no Google Docs). */
export type ExportarMinutaPdf = (docx: ArrayBuffer) => Promise<ArrayBuffer>;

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
  let t = comUmCifrao.replace(/(<w:t[^>]*>)([^<]*)(<\/w:t>)/g, (_, abre, texto: string, fecha) => {
    let trecho = texto.replace(/\$+/g, "$");
    if (anteriorTerminouComCifrao && trecho.startsWith("$")) trecho = trecho.slice(1);
    anteriorTerminouComCifrao = trecho.replace(/\s+$/g, "").endsWith("$");
    return abre + trecho + fecha;
  });
  return t;
}

function textoConcatenadoWtParagrafoWordXml(paragrafoXml: string): string {
  const interior = paragrafoXml.replace(/^<w:p\b[^>]*>/, "").replace(/<\/w:p>$/, "");
  return [...interior.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("");
}

function interiorSomenteRunsTextoWord(interior: string): boolean {
  const runs = [...interior.matchAll(/<w:r\b([^>]*)>([\s\S]*?)<\/w:r>/g)];
  if (!runs.length) return false;
  return runs.every((r) => {
    const stripped = r[2].replace(/<w:rPr\b[\s\S]*?<\/w:rPr>/g, "").trim();
    return /^<w:t\b[\s\S]*<\/w:t>$/i.test(stripped);
  });
}

function substituirParagrafoWordTextoVisivel(paragrafoXml: string, textoNovo: string): string {
  const abre = paragrafoXml.match(/^<w:p\b[^>]*>/)?.[0] ?? "<w:p>";
  const interior = paragrafoXml.slice(abre.length, paragrafoXml.length - "</w:p>".length);
  if (!interiorSomenteRunsTextoWord(interior)) return paragrafoXml;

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

/** Recolhe R$ repetido quando o cifrão cai em runs adjacentes (ex.: «…R$» + «R$675,60»). */
export function colapsarSimboloRealRepetidoParagrafosTextoNoXml(xml: string): string {
  return xml.replace(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g, (paragrafo) => {
    const visivel = textoConcatenadoWtParagrafoWordXml(paragrafo);
    const canon = colapsarSimboloRealRepetidoNoTexto(visivel);
    if (canon === visivel) return paragrafo;
    return substituirParagrafoWordTextoVisivel(paragrafo, canon);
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

function removerNegritoDoRPr(rPr: string): string {
  if (!rPr) return "";
  return rPr
    .replace(/<w:bCs\b[^/]*\/>/gi, "")
    .replace(/<w:b\b[^/]*\/>/gi, "")
    .replace(/<w:bCs\b[^>]*>[\s\S]*?<\/w:bCs>/gi, "")
    .replace(/<w:b\b[^>]*>[\s\S]*?<\/w:b>/gi, "");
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

function montarRunTextoNegritoExato(attrs: string, rPr: string, texto: string, negrito: boolean): string {
  const base = removerNegritoDoRPr(rPr);
  return montarRunTexto(attrs, base, texto, negrito);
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

function textoEhClausula1(texto: string): boolean {
  return /CLÁUSULA\s*1ª/i.test(texto);
}

function segmentosNegritoClausula1(texto: string): Array<{ texto: string; negrito: boolean }> {
  const faixas: Array<{ inicio: number; fim: number }> = [];
  const titulo = texto.match(RE_TITULO_CLAUSULA_1);
  if (titulo && titulo.index != null) {
    faixas.push({ inicio: titulo.index, fim: titulo.index + titulo[0].length });
  }
  const aposTitulo = faixas[0]?.fim ?? 0;
  const reMoeda = new RegExp(PADRAO_MOEDA_NO_TEXTO.source, "g");
  reMoeda.lastIndex = aposTitulo;
  const moeda = reMoeda.exec(texto);
  if (moeda && moeda.index != null) {
    faixas.push({ inicio: moeda.index, fim: moeda.index + moeda[0].length });
  }
  faixas.sort((a, b) => a.inicio - b.inicio);

  const partes: Array<{ texto: string; negrito: boolean }> = [];
  let ultimo = 0;
  for (const faixa of faixas) {
    if (faixa.inicio > ultimo) {
      partes.push({ texto: texto.slice(ultimo, faixa.inicio), negrito: false });
    }
    partes.push({ texto: texto.slice(faixa.inicio, faixa.fim), negrito: true });
    ultimo = faixa.fim;
  }
  if (ultimo < texto.length) {
    partes.push({ texto: texto.slice(ultimo), negrito: false });
  }
  return partes;
}

function removerNegritoDePPrNoInterior(interior: string): string {
  return interior.replace(/<w:pPr\b[\s\S]*?<\/w:pPr>/i, (pPr) =>
    pPr
      .replace(/<w:bCs\b[^/]*\/>/gi, "")
      .replace(/<w:b\b[^/]*\/>/gi, "")
      .replace(/<w:bCs\b[^>]*>[\s\S]*?<\/w:bCs>/gi, "")
      .replace(/<w:b\b[^>]*>[\s\S]*?<\/w:b>/gi, ""),
  );
}

function processarInteriorParagrafoClausula1(interior: string): string {
  const runRe = /<w:r\b([^>]*)>([\s\S]*?)<\/w:r>/g;
  const runs = [...interior.matchAll(runRe)];
  if (!runs.length) return removerNegritoDePPrNoInterior(interior);

  const textoParagrafo = runs.map((r) => textoDeInteriorRun(r[2])).join("");
  if (!textoEhClausula1(textoParagrafo)) return interior;

  const segmentos = segmentosNegritoClausula1(textoParagrafo);
  const rPr = extrairRPrDeInteriorRun(runs[0]![2]);
  const attrs = runs[0]![1] ?? "";
  const novosRuns = segmentos
    .filter((s) => s.texto.length > 0)
    .map((s) => montarRunTextoNegritoExato(attrs, rPr, s.texto, s.negrito))
    .join("");
  const primeiro = runs[0]!;
  const ultimo = runs[runs.length - 1]!;
  const reconstruido = `${interior.slice(0, primeiro.index)}${novosRuns}${interior.slice(ultimo.index! + ultimo[0].length)}`;
  return removerNegritoDePPrNoInterior(reconstruido);
}

/** Na cláusula 1ª, negrito só no título (O(A) CONDÔMINO(A) DEVEDOR(A)) e no valor em R$. */
export function limitarNegritoClausula1NoXml(xml: string): string {
  return xml.replace(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g, (paragrafo) => {
    const abre = paragrafo.match(/^<w:p\b[^>]*>/)?.[0] ?? "<w:p>";
    const interior = paragrafo.slice(abre.length, paragrafo.length - "</w:p>".length);
    const processado = processarInteriorParagrafoClausula1(interior);
    if (processado === interior) return paragrafo;
    return `${abre}${processado}</w:p>`;
  });
}

function processarInteriorParagrafoTrechoParcelasAcordo(interior: string, trecho: string): string {
  const marcador = trecho.trim();
  if (!marcador) return interior;

  const runRe = /<w:r\b([^>]*)>([\s\S]*?)<\/w:r>/g;
  const runs = [...interior.matchAll(runRe)];
  if (!runs.length) return interior;

  const textoParagrafo = runs.map((r) => textoDeInteriorRun(r[2])).join("");
  if (!/CLÁUSULA\s*1ª/i.test(textoParagrafo)) return interior;
  if (/parcelas de acordo inadimplidas/i.test(textoParagrafo)) return interior;

  const novoTexto = textoParagrafo.replace(
    /(referente às taxas condominiais(?:\s+referentes)? aos meses de[^,]+)(,\s*acrescidas)/i,
    `$1${marcador}$2`,
  );
  if (novoTexto === textoParagrafo) return interior;

  const rPr = extrairRPrDeInteriorRun(runs[0]![2]);
  const attrs = runs[0]![1] ?? "";
  const segmentos = segmentosNegritoClausula1(novoTexto);
  const novosRuns = segmentos
    .filter((s) => s.texto.length > 0)
    .map((s) => montarRunTextoNegritoExato(attrs, rPr, s.texto, s.negrito))
    .join("");
  const primeiro = runs[0]!;
  const ultimo = runs[runs.length - 1]!;
  const reconstruido = `${interior.slice(0, primeiro.index)}${novosRuns}${interior.slice(ultimo.index! + ultimo[0].length)}`;
  return removerNegritoDePPrNoInterior(reconstruido);
}

/** Modelos sem [TRECHO_PARCELAS_ACORDO_INADIMPLIDAS]: injeta o trecho antes de «, acrescidas». */
export function completarClausula1ParcelasAcordoInadimplidasNoXml(xml: string, trecho: string): string {
  if (!trecho.trim()) return xml;
  return xml.replace(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g, (paragrafo) => {
    const abre = paragrafo.match(/^<w:p\b[^>]*>/)?.[0] ?? "<w:p>";
    const interior = paragrafo.slice(abre.length, paragrafo.length - "</w:p>".length);
    const processado = processarInteriorParagrafoTrechoParcelasAcordo(interior, trecho);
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

/** Substitui comarca de exemplo no modelo (texto fixo antes de templateizar no Docs). */
export function substituirComarcaExemploLegadoMinutaNoXml(
  xml: string,
  comarcaForo: string | undefined,
): string {
  const comarca = comarcaForo?.trim() ?? "";
  if (!comarca) return xml;
  return xml.replace(/Feira de Santana-\s*BA/gi, comarca);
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
  t = t.replace(
    /DANIEL CÂMERA JORGE\s+OAB-BA 23-242,\s+brasileiro,\s+inscrito no CPF sob o n[°ºo]\s*/gi,
    "",
  );
  return t;
}

/** Word esconde `w:del`; o Google Docs mostra exclusão e inserção — texto duplicado no PDF. */
export function removerMarcasDeRevisaoWordXml(xml: string): string {
  let t = xml.replace(/<w:del\b[^>]*>[\s\S]*?<\/w:del>/g, "");
  t = t.replace(/<w:delText\b[^>]*>[\s\S]*?<\/w:delText>/g, "");
  t = t.replace(/<\/?w:ins\b[^>]*>/g, "");
  t = t.replace(/<w:moveFrom\b[^>]*>[\s\S]*?<\/w:moveFrom>/g, "");
  t = t.replace(/<\/?w:moveTo\b[^>]*>/g, "");
  t = t.replace(/<w:rPrChange\b[^>]*>[\s\S]*?<\/w:rPrChange>/g, "");
  t = t.replace(/<w:pPrChange\b[^>]*>[\s\S]*?<\/w:pPrChange>/g, "");
  return t;
}

/** Google Docs importa Choice e Fallback e duplica o parágrafo. */
export function achatarAlternateContentWordXml(xml: string): string {
  return xml.replace(/<mc:AlternateContent\b[^>]*>[\s\S]*?<\/mc:AlternateContent>/g, (bloco) => {
    const choice = bloco.match(/<mc:Choice\b[^>]*>([\s\S]*?)<\/mc:Choice>/);
    if (choice?.[1]) return choice[1];
    const fallback = bloco.match(/<mc:Fallback\b[^>]*>([\s\S]*?)<\/mc:Fallback>/);
    return fallback?.[1] ?? "";
  });
}

const FRASE_ADVOGADO_HONORARIOS =
  "DANIEL CÂMERA JORGE OAB-BA 23-242, brasileiro, inscrito no CPF sob o n°";

/** Colapsa «DANIEL… n°» repetido no mesmo parágrafo (mesmo com runs quebrados). */
export function colapsarIdentificacaoAdvogadoRepetidaNoXml(xml: string): string {
  const repeticao = new RegExp(
    `(?:${FRASE_ADVOGADO_HONORARIOS.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*){2,}`,
    "gi",
  );
  return xml.replace(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g, (paragrafo) => {
    const visivel = textoVisivelXml(paragrafo).replace(/\s+/g, " ");
    repeticao.lastIndex = 0;
    if (!repeticao.test(visivel)) return paragrafo;
    repeticao.lastIndex = 0;
    return paragrafo.replace(repeticao, `${FRASE_ADVOGADO_HONORARIOS} `);
  });
}

/**
 * Drive `getAs(PDF)` duplica o ASCII `$` (R$675 → R$$675), inclusive com U+2060 depois do cifrão.
 * U+FF04 (＄) tem a mesma aparência e o conversor do Google não trata como escape.
 */
export const CIFRAO_FULLWIDTH_GOOGLE = "\uFF04";

export function substituirCifraoAsciiPorFullwidthNoXml(xml: string): string {
  return xml.replace(/(<w:t[^>]*>)([^<]*)(<\/w:t>)/g, (_, abre: string, texto: string, fecha: string) => {
    return abre + texto.replace(/\$/g, CIFRAO_FULLWIDTH_GOOGLE) + fecha;
  });
}

/** @deprecated Drive duplica `$` mesmo com U+2060; use {@link substituirCifraoAsciiPorFullwidthNoXml}. */
export function protegerSimboloRealContraEquacaoGoogleXml(xml: string): string {
  return substituirCifraoAsciiPorFullwidthNoXml(xml);
}

export function aplicarCifraoFullwidthNoDocx(docx: ArrayBuffer): ArrayBuffer {
  const zip = new PizZip(Buffer.from(docx));
  for (const nome of listarPartesWordXmlNoZip(zip.files as Record<string, unknown>)) {
    const entry = zip.file(nome);
    if (!entry) continue;
    const xml = entry.asText();
    const novo = substituirCifraoAsciiPorFullwidthNoXml(xml);
    if (novo !== xml) zip.file(nome, novo);
  }
  return zip.generate({ type: "arraybuffer", compression: "DEFLATE" });
}

export function sanitizarXmlWordParaPdf(xml: string): string {
  let t = removerMarcasDeRevisaoWordXml(xml);
  t = achatarAlternateContentWordXml(t);
  t = colapsarIdentificacaoAdvogadoRepetidaNoXml(t);
  t = colapsarCifroesDuplicadosNoXml(t);
  t = colapsarSimboloRealRepetidoParagrafosTextoNoXml(t);
  t = normalizarTermosNeutrosMinutaNoXml(t);
  t = normalizarTermosNeutrosMinutaParagrafosParaPdfNoXml(t);
  t = normalizarBlocoAssinaturaDuasColunasParaPdfXml(t);
  t = manterBlocoAssinaturaNaMesmaPaginaXml(t);
  return t;
}

export function ajustarVariaveisHonorariosAdvogadoDocx(
  variaveis: Record<string, string>,
  xmlModelo: string,
): Record<string, string> {
  const dados = { ...variaveis };
  const venc = dados.VENCIMENTO_BOLETO_HONORARIOS?.trim() ?? "";
  if (venc && venc !== "—") {
    const soData = venc.replace(/^com\s+vencimento\s+para\s+o\s+dia\s+/i, "").trim();
    dados.VENCIMENTO_BOLETO_HONORARIOS = fraseVencimentoBoletoHonorarios(soData);
  }
  dados.ADVOGADO_CPF = modeloTemTextoAdvogadoAntesMarcador(xmlModelo)
    ? "005.625.515-22"
    : ADVOGADO_IDENTIFICACAO_MINUTA;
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
    xml = removerMarcasDeRevisaoWordXml(xml);
    xml = achatarAlternateContentWordXml(xml);
    xml = colapsarCifroesDuplicadosNoXml(xml);
    xml = colapsarIdentificacaoAdvogadoRepetidaNoXml(xml);
    if (dataVenc) xml = normalizarVencimentoHonorariosNoXml(xml, dataVenc);
    xml = normalizarTermosNeutrosMinutaNoXml(xml);
    xml = normalizarClausulaPagamentoAvistaNoXml(xml, variaveis);
    xml = negritarValoresReaisNoXml(xml);
    xml = completarClausula1ParcelasAcordoInadimplidasNoXml(
      xml,
      variaveis.TRECHO_PARCELAS_ACORDO_INADIMPLIDAS ?? "",
    );
    xml = limitarNegritoClausula1NoXml(xml);
    xml = substituirComarcaExemploLegadoMinutaNoXml(xml, variaveis.COMARCA_FORO);
    if (/^word\/header\d*\.xml$/i.test(nome)) {
      xml = normalizarCabecalhoDuplaLinhaMinutaXml(xml);
    }
    if (/^word\/document\.xml$/i.test(nome)) {
      xml = colapsarEspacoParagrafoUnicoAnexoINoXml(xml);
      xml = manterBlocoAssinaturaNaMesmaPaginaXml(xml);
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
    preprocessado = normalizarTermosNeutrosMinutaNoXml(preprocessado);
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
/** DOCX baixado pelo usuário; PDF usa {@link TAMANHO_FONTE_TABELA_ANEXO_PDF_PT}. */
export const TAMANHO_FONTE_TABELA_ANEXO_DOCX_PT = 5;
export const TAMANHO_FONTE_TABELA_ANEXO_PDF_PT = 5;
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

function halfPointsFonteOoxml(tamanhoPt: number): number {
  return Math.round(tamanhoPt * 2);
}

function propriedadesRunOoxml(opcoes: { negrito?: boolean; cor?: string; tamanhoFontePt?: number }): string {
  const half = halfPointsFonteOoxml(opcoes.tamanhoFontePt ?? TAMANHO_FONTE_TABELA_ANEXO_DOCX_PT);
  const partes = [
    `<w:rFonts w:ascii="${FONTE_TABELA_ANEXO}" w:hAnsi="${FONTE_TABELA_ANEXO}" w:cs="${FONTE_TABELA_ANEXO}"/>`,
    `<w:sz w:val="${half}"/>`,
    `<w:szCs w:val="${half}"/>`,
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
  tamanhoFontePt?: number;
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
  const rPr = propriedadesRunOoxml({
    negrito: opcoes.negrito,
    cor: opcoes.corTexto,
    tamanhoFontePt: opcoes.tamanhoFontePt,
  });
  const run = `<w:r>${rPr}<w:t xml:space="preserve">${t}</w:t></w:r>`;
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
    <w:pPr>
      <w:spacing w:before="0" w:after="0"/>
      <w:jc w:val="${alinh}"/>
      ${rPr}
    </w:pPr>
    ${run}
  </w:p>
</w:tc>`;
}

function linhaDadosComFaixa(indiceLinhaDado: number): boolean {
  return indiceLinhaDado % 2 === 0;
}

function linhaTituloUnidadeOoxml(titulo: string, tamanhoFontePt: number): string {
  return `<w:tr>${celulaAnexoOoxml({
    texto: titulo,
    alinhamento: JC_CENTER,
    fundo: COR_FAIXA_TITULO_UNIDADE,
    gridSpan: NUM_COLUNAS,
    indiceColuna: 0,
    tamanhoFontePt,
  })}</w:tr>`;
}

function linhaCabecalhoColunasOoxml(tamanhoFontePt: number): string {
  const colunas = ["Venc.", "Comp.", "Cód.", "Descrição", "Valor", "Juros", "Multa", "Atualiz.", "Honor.", "Total"];
  const celulas = colunas.map((texto, indice) =>
    celulaAnexoOoxml({
      texto,
      negrito: true,
      corTexto: COR_TEXTO_CABECALHO,
      alinhamento: indice >= INDICE_COLUNAS_MOEDA ? JC_RIGHT : JC_LEFT,
      fundo: COR_FUNDO_CLARO,
      indiceColuna: indice,
      tamanhoFontePt,
    }),
  );
  return `<w:tr>${celulas.join("")}</w:tr>`;
}

function linhaDebitoOoxml(valores: string[], indiceLinhaDado: number, tamanhoFontePt: number): string {
  const zebra = linhaDadosComFaixa(indiceLinhaDado);
  const fundo = zebra ? COR_LINHA_ZEBRA : COR_FUNDO_CLARO;
  const celulas = valores.map((texto, indice) =>
    celulaAnexoOoxml({
      texto,
      alinhamento: indice >= INDICE_COLUNAS_MOEDA ? JC_RIGHT : JC_LEFT,
      fundo,
      indiceColuna: indice,
      tamanhoFontePt,
    }),
  );
  return `<w:tr>${celulas.join("")}</w:tr>`;
}

function linhaTotalOoxml(totais: string[], tamanhoFontePt: number): string {
  const celulas = [
    celulaAnexoOoxml({
      texto: "Total",
      negrito: true,
      gridSpan: 4,
      indiceColuna: 0,
      alinhamento: JC_LEFT,
      fundo: COR_FUNDO_CLARO,
      tamanhoFontePt,
    }),
    ...totais.slice(INDICE_COLUNAS_MOEDA).map((texto, offset) =>
      celulaAnexoOoxml({
        texto,
        negrito: true,
        alinhamento: JC_RIGHT,
        fundo: COR_FUNDO_CLARO,
        indiceColuna: INDICE_COLUNAS_MOEDA + offset,
        tamanhoFontePt,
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

export type OpcoesOoxmlTabelaAnexo = {
  tamanhoFontePt?: number;
};

export function gerarOoxmlTabelaAnexo(
  anexo: AnexoComposicaoDebitos,
  opcoes?: OpcoesOoxmlTabelaAnexo,
): string {
  const tamanhoFontePt = opcoes?.tamanhoFontePt ?? TAMANHO_FONTE_TABELA_ANEXO_DOCX_PT;
  const linhasXml: string[] = [];
  const titulo = anexo.tituloUnidade?.trim();
  if (titulo) {
    linhasXml.push(linhaTituloUnidadeOoxml(titulo, tamanhoFontePt));
  }
  linhasXml.push(linhaCabecalhoColunasOoxml(tamanhoFontePt));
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
        tamanhoFontePt,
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
    ], tamanhoFontePt),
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

const REGEX_BLOCO_P_OU_TBL = /<w:p\b[\s\S]*?<\/w:p>|<w:tbl\b[\s\S]*?<\/w:tbl>/g;
const REGEX_TABELA_ANEXO = /<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/g;

function blocoWordXmlSemTextoVisivel(bloco: string): boolean {
  if (/<w:drawing\b/.test(bloco)) return false;
  return bloco.replace(/<[^>]+>/g, "").replace(/\s+/g, "").length === 0;
}

function zerarEspacoAntesDepoisNoParagrafoWordXml(paragrafo: string): string {
  let p = paragrafo.replace(/<w:spacing\b[^/]*\/>/gi, (tag) => {
    const resto = tag
      .replace(/^<w:spacing\b/i, "")
      .replace(/\s*\/>$/, "")
      .replace(/\sw:before="[^"]*"/gi, "")
      .replace(/\sw:after="[^"]*"/gi, "")
      .replace(/\sw:beforeAutospacing="[^"]*"/gi, "")
      .replace(/\sw:afterAutospacing="[^"]*"/gi, "");
    return `<w:spacing w:before="0" w:after="0"${resto}/>`;
  });
  if (!/<w:spacing\b/i.test(p)) {
    if (/<w:pPr\b[^>]*>/i.test(p)) {
      p = p.replace(/<w:pPr\b([^>]*)>/i, '<w:pPr$1><w:spacing w:before="0" w:after="0"/>');
    } else {
      p = p.replace(/<w:p\b([^>]*)>/i, '<w:p$1><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr>');
    }
  }
  return p;
}

/**
 * Entre o Parágrafo Único e o título do Anexo I: só uma quebra de linha
 * (remove parágrafos/tabelas vazios e zera espaço antes/depois).
 */
export function colapsarEspacoParagrafoUnicoAnexoINoXml(xml: string): string {
  const blocos = [...xml.matchAll(new RegExp(REGEX_BLOCO_P_OU_TBL.source, "g"))];
  if (!blocos.length) return xml;

  let iUnico = -1;
  let iAnexo = -1;
  for (let i = 0; i < blocos.length; i++) {
    const texto = textoVisivelParagrafoWordXml(blocos[i]![0]);
    if (iUnico < 0 && /Par[aá]grafo\s+[ÚUu]nico/i.test(texto)) iUnico = i;
    if (iUnico >= 0 && REGEX_TITULO_ANEXO_I_XML.test(texto)) {
      iAnexo = i;
      break;
    }
  }
  if (iUnico < 0 || iAnexo < 0 || iAnexo <= iUnico) return xml;

  const manter = blocos.map(() => true);
  for (let i = iUnico + 1; i < iAnexo; i++) {
    if (blocoWordXmlSemTextoVisivel(blocos[i]![0])) manter[i] = false;
  }

  const novoUnico = zerarEspacoAntesDepoisNoParagrafoWordXml(blocos[iUnico]![0]);
  const novoAnexo = zerarEspacoAntesDepoisNoParagrafoWordXml(blocos[iAnexo]![0]);
  const removeuVazio = manter.some((ok, i) => !ok);
  if (!removeuVazio && novoUnico === blocos[iUnico]![0] && novoAnexo === blocos[iAnexo]![0]) {
    return xml;
  }

  let saida = "";
  let cursor = 0;
  for (let i = 0; i < blocos.length; i++) {
    const match = blocos[i]!;
    const inicio = match.index ?? 0;
    saida += xml.slice(cursor, inicio);
    if (manter[i]) {
      let bloco = match[0];
      if (i === iUnico) bloco = novoUnico;
      if (i === iAnexo) bloco = novoAnexo;
      saida += bloco;
    }
    cursor = inicio + match[0].length;
  }
  return saida + xml.slice(cursor);
}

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
export function substituirTabelaAnexoNoDocumentXml(
  xml: string,
  anexo: AnexoComposicaoDebitos,
  opcoes?: OpcoesOoxmlTabelaAnexo,
): string {
  const novaTabela = gerarOoxmlTabelaAnexo(anexo, opcoes);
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
        return colapsarEspacoParagrafoUnicoAnexoINoXml(
          removerMarcadoresAnexoDoXml(
            xml.slice(0, globalIdx) + novaTabela + xml.slice(globalIdx + fechamento[0].length),
          ),
        );
      }
    }
    return colapsarEspacoParagrafoUnicoAnexoINoXml(
      removerMarcadoresAnexoDoXml(`${xml.slice(0, inicioBusca)}${novaTabela}${xml.slice(inicioBusca)}`),
    );
  }

  xml = removerMarcadoresAnexoDoXml(xml);

  let substituiu = false;
  const atualizado = xml.replace(REGEX_TABELA_ANEXO, (trecho) => {
    if (substituiu || !tabelaXmlPareceAnexo(trecho)) return trecho;
    substituiu = true;
    return novaTabela;
  });
  if (substituiu) return colapsarEspacoParagrafoUnicoAnexoINoXml(atualizado);

  throw new Error("Não foi possível localizar a tabela do Anexo I no DOCX.");
}

export async function aplicarAnexoComposicaoNoDocx(
  docxBytes: ArrayBuffer,
  anexo: AnexoComposicaoDebitos,
  opcoes?: OpcoesOoxmlTabelaAnexo,
): Promise<ArrayBuffer> {
  if (!anexo.linhas.length) return docxBytes;
  const zip = await JSZip.loadAsync(docxBytes);
  const entry = zip.file("word/document.xml");
  if (!entry) {
    throw new Error("DOCX inválido: falta word/document.xml.");
  }
  const xmlOriginal = await entry.async("string");
  const xmlNovo = substituirTabelaAnexoNoDocumentXml(xmlOriginal, anexo, opcoes);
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
    let normalizado = removerMarcasDeRevisaoWordXml(xml);
    normalizado = achatarAlternateContentWordXml(normalizado);
    normalizado = colapsarCifroesDuplicadosNoXml(normalizado);
    normalizado = colapsarIdentificacaoAdvogadoRepetidaNoXml(normalizado);
    normalizado = negritarValoresReaisNoXml(normalizado);
    normalizado = limitarNegritoClausula1NoXml(normalizado);
    if (/^word\/header\d*\.xml$/i.test(nome)) {
      normalizado = normalizarCabecalhoDuplaLinhaMinutaXml(normalizado);
    }
    if (/^word\/document\.xml$/i.test(nome)) {
      normalizado = colapsarEspacoParagrafoUnicoAnexoINoXml(normalizado);
      normalizado = manterBlocoAssinaturaNaMesmaPaginaXml(normalizado);
    }
    if (normalizado !== xml) zip.file(nome, normalizado);
  }
  return zip.generate({ type: "arraybuffer", compression: "DEFLATE" });
}

function relsCaminhoParaParteWord(parteXmlPath: string): string {
  const base = parteXmlPath.replace(/^word\//, "");
  return `word/_rels/${base}.rels`;
}

function targetMidiaDeRels(relsXml: string, rId: string): string | null {
  const re = new RegExp(`<Relationship\\b[^>]*\\bId="${rId}"[^>]*\\bTarget="([^"]+)"`, "i");
  const alvo = relsXml.match(re)?.[1];
  if (!alvo) return null;
  const relativo = alvo.replace(/^\.\.\//, "");
  return relativo.startsWith("word/") ? relativo : `word/${relativo}`;
}

/** Imagens embutidas nos cabeçalhos (logos do timbrado). */
export function caminhosMidiaCabecalhoNoZip(zip: PizZip): string[] {
  const caminhos = new Set<string>();
  const arquivos = zip.files as Record<string, unknown>;
  for (const nome of Object.keys(arquivos)) {
    if (!/^word\/header\d+\.xml$/i.test(nome)) continue;
    const hdr = zip.file(nome)?.asText() ?? "";
    const rels = zip.file(relsCaminhoParaParteWord(nome))?.asText() ?? "";
    for (const attr of hdr.match(/r:embed="(rId\d+)"/g) ?? []) {
      const rId = attr.match(/rId\d+/)?.[0];
      if (!rId) continue;
      const caminho = targetMidiaDeRels(rels, rId);
      if (caminho?.startsWith("word/media/")) caminhos.add(caminho);
    }
  }
  return [...caminhos];
}

async function achatarTransparenciaPngEmBranco(bytes: Buffer): Promise<Buffer | null> {
  if (bytes.length < 8 || bytes[0] !== 0x89) return null;
  try {
    const sharp = (await import("sharp")).default;
    const meta = await sharp(bytes).metadata();
    if (meta.hasAlpha !== true) return null;
    return sharp(bytes).flatten({ background: { r: 255, g: 255, b: 255 } }).png().toBuffer();
  } catch {
    return null;
  }
}

/**
 * Ajustes só na cópia enviada ao conversor de PDF.
 * Reaplica o Anexo I com {@link TAMANHO_FONTE_TABELA_ANEXO_PDF_PT} — o DOCX entregue ao usuário não é alterado.
 */
export async function prepararDocxParaConversaoPdf(
  docx: ArrayBuffer,
  anexo?: AnexoComposicaoDebitos,
): Promise<ArrayBuffer> {
  let bytes = docx;
  if (anexo?.linhas.length) {
    bytes = await aplicarAnexoComposicaoNoDocx(bytes, anexo, {
      tamanhoFontePt: TAMANHO_FONTE_TABELA_ANEXO_PDF_PT,
    });
  }
  const zip = new PizZip(Buffer.from(bytes));
  for (const nome of listarPartesWordXmlNoZip(zip.files as Record<string, unknown>)) {
    const entry = zip.file(nome);
    if (!entry) continue;
    let preparado = sanitizarXmlWordParaPdf(entry.asText());
    if (/^word\/header\d*\.xml$/i.test(nome)) {
      preparado = normalizarCabecalhoDuplaLinhaMinutaXml(preparado);
    }
    if (preparado !== entry.asText()) zip.file(nome, preparado);
  }
  for (const midia of caminhosMidiaCabecalhoNoZip(zip)) {
    const entry = zip.file(midia);
    if (!entry) continue;
    const original = Buffer.from(entry.asBinary(), "binary");
    const achatado = await achatarTransparenciaPngEmBranco(original);
    if (achatado) zip.file(midia, achatado);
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
  exportarPdf?: ExportarMinutaPdf;
}): Promise<{ bytes: ArrayBuffer; nomeArquivo: string; contentType: string }> {
  const modelo = await baixarGoogleDocumentoComoDocx(input.googleDocumentId);
  let docx = await preencherMarcadoresNoDocx(modelo, input.variaveis);
  docx = await aplicarAnexoComposicaoNoDocx(docx, input.anexo, {
    tamanhoFontePt: TAMANHO_FONTE_TABELA_ANEXO_DOCX_PT,
  });
  docx = reaplicarNormalizacaoMoedaDocx(docx);

  if (input.formato === "docx") {
    return {
      bytes: docx,
      nomeArquivo: input.nomeArquivo,
      contentType: MIME_MINUTA.docx,
    };
  }

  if (!input.exportarPdf) {
    lancarErroPdfMinutaUsuario("gerarMinutaArquivoLocal: exportarPdf não configurado para formato PDF.");
  }
  const nomePdf = input.nomeArquivo.replace(/\.docx$/i, ".pdf");
  const pdf = await input.exportarPdf(await prepararDocxParaConversaoPdf(docx, input.anexo));
  return {
    bytes: pdf,
    nomeArquivo: nomePdf,
    contentType: MIME_MINUTA.pdf,
  };
}

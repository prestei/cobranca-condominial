import JSZip from "jszip";
import type { AnexoComposicaoDebitos } from "@/lib/minutas/composicao-anexo-debitos";

function escaparXml(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function celulaOoxml(texto: string, negrito = false): string {
  const t = escaparXml(texto ?? "");
  const run = negrito
    ? `<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">${t}</w:t></w:r>`
    : `<w:r><w:t xml:space="preserve">${t}</w:t></w:r>`;
  return `<w:tc><w:p>${run}</w:p></w:tc>`;
}

function linhaOoxml(celulas: string[], negrito = false): string {
  return `<w:tr>${celulas.map((c) => celulaOoxml(c, negrito)).join("")}</w:tr>`;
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
  const matriz = matrizAnexoParaDocx(anexo);
  const linhasXml = matriz.map((linha, indice) => {
    const ehTotal = indice === matriz.length - 1;
    const ehCabecalho = linha[0] === "Venc.";
    return linhaOoxml(linha, ehTotal || ehCabecalho);
  });
  return `<w:tbl>
  <w:tblPr><w:tblW w:w="0" w:type="auto"/></w:tblPr>
  ${linhasXml.join("")}
</w:tbl>`;
}

const REGEX_TABELA_ANEXO = /<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/g;

function tabelaXmlPareceAnexo(tabelaXml: string): boolean {
  const texto = tabelaXml.replace(/<[^>]+>/g, "");
  return texto.includes("Venc.") && texto.includes("Total");
}

/** Substitui a tabela do Anexo I no document.xml (ou insere após o título do anexo). */
export function substituirTabelaAnexoNoDocumentXml(xml: string, anexo: AnexoComposicaoDebitos): string {
  const novaTabela = gerarOoxmlTabelaAnexo(anexo);
  const marcadorAnexo = /Anexo\s+I[\s\S]{0,400}?Composi[cç][aã]o\s+do\s+d[eé]bito/i;
  const matchAnexo = marcadorAnexo.exec(xml);

  if (matchAnexo) {
    const inicioBusca = matchAnexo.index + matchAnexo[0].length;
    const trecho = xml.slice(inicioBusca);
    const idxTbl = trecho.search(/<w:tbl\b/);
    if (idxTbl >= 0) {
      const globalIdx = inicioBusca + idxTbl;
      const restante = xml.slice(globalIdx);
      const fechamento = restante.match(/^<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/);
      if (fechamento) {
        return xml.slice(0, globalIdx) + novaTabela + xml.slice(globalIdx + fechamento[0].length);
      }
    }
    return `${xml.slice(0, inicioBusca)}${novaTabela}${xml.slice(inicioBusca)}`;
  }

  const marcadorToken = "[ANEXO_COMPOSICAO_DEBITOS]";
  if (xml.includes(marcadorToken)) {
    xml = xml.replaceAll(marcadorToken, "");
  }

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
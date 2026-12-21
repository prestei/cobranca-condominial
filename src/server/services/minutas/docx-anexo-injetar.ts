import JSZip from "jszip";
import type { AnexoComposicaoDebitos } from "@/lib/minutas/composicao-anexo-debitos";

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
const LARGURAS_COLUNAS_PESO = [44, 42, 36, 72, 48, 44, 44, 48, 48, 52];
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

function bordaHorizontalInferiorOoxml(): string {
  return `<w:top w:val="nil"/><w:left w:val="nil"/><w:right w:val="nil"/><w:bottom w:val="single" w:sz="6" w:space="0" w:color="${COR_BORDA_LINHA}"/>`;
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
  corTexto?: string;
};

function celulaAnexoOoxml(opcoes: OpcoesCelulaAnexo): string {
  const alinh = opcoes.alinhamento ?? JC_LEFT;
  const fundo = opcoes.fundo ?? COR_FUNDO_CLARO;
  const span =
    opcoes.gridSpan && opcoes.gridSpan > 1
      ? `<w:gridSpan w:val="${opcoes.gridSpan}"/>`
      : "";
  const t = escaparXml(opcoes.texto ?? "");
  const run = `<w:r>${propriedadesRunOoxml({
    negrito: opcoes.negrito,
    cor: opcoes.corTexto,
  })}<w:t xml:space="preserve">${t}</w:t></w:r>`;
  return `<w:tc>
  <w:tcPr>
    ${span}
    <w:shd w:val="clear" w:color="auto" w:fill="${fundo}"/>
    <w:tcMar>
      <w:top w:w="20" w:type="dxa"/>
      <w:left w:w="40" w:type="dxa"/>
      <w:bottom w:w="20" w:type="dxa"/>
      <w:right w:w="40" w:type="dxa"/>
    </w:tcMar>
    <w:tcBorders>${bordaHorizontalInferiorOoxml()}</w:tcBorders>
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
      alinhamento: JC_LEFT,
      fundo: COR_FUNDO_CLARO,
    }),
    ...totais.slice(INDICE_COLUNAS_MOEDA).map((texto) =>
      celulaAnexoOoxml({
        texto,
        negrito: true,
        alinhamento: JC_RIGHT,
        fundo: COR_FUNDO_CLARO,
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
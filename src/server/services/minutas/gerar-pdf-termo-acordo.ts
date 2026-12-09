import { readFileSync } from "node:fs";
import path from "node:path";
import PdfPrinter from "pdfmake";
import type { Content, TDocumentDefinitions } from "pdfmake/interfaces";
// @ts-expect-error — vfs sem tipos
import pdfFonts from "pdfmake/build/vfs_fonts";
import { htmlMinutaParaConteudoPdfmake } from "@/lib/minutas/html-para-pdfmake";
import { MARCADOR_TABELA_COMPOSICAO, removerCabecalhoDuplicadoDoHtml } from "@/lib/minutas/template-termo-padrao-html";
import { substituirMarcadoresMinuta } from "@/lib/minutas/preencher-variaveis";
import { type ContextoPdfTermoAcordo } from "@/lib/minutas/contexto-pdf-termo";

const vfsFontes = pdfFonts as Record<string, string>;

const fonts = {
  Roboto: {
    normal: Buffer.from(vfsFontes["Roboto-Regular.ttf"] ?? "", "base64"),
    bold: Buffer.from(vfsFontes["Roboto-Medium.ttf"] ?? "", "base64"),
    italics: Buffer.from(vfsFontes["Roboto-Italic.ttf"] ?? "", "base64"),
    bolditalics: Buffer.from(vfsFontes["Roboto-MediumItalic.ttf"] ?? "", "base64"),
  },
};

const CABECALHO_REF_PATH = path.join(process.cwd(), "data/minutas/cabecalho-termo-acordo-referencia.png");

/** Largura útil A4 com margens laterais de 57pt (pdfmake). */
const LARGURA_CONTEUDO_PT = 481;

let cabecalhoReferenciaCache: string | null = null;

function cabecalhoReferenciaBase64(): string {
  if (cabecalhoReferenciaCache) return cabecalhoReferenciaCache;
  cabecalhoReferenciaCache = readFileSync(CABECALHO_REF_PATH).toString("base64");
  return cabecalhoReferenciaCache;
}

/** Logo + linha + título iguais ao PDF modelo do escritório (recorte do termo de referência). */
export function blocoCabecalhoMinutaPdf(): Content[] {
  return [
    {
      image: `data:image/png;base64,${cabecalhoReferenciaBase64()}`,
      width: LARGURA_CONTEUDO_PT,
      alignment: "center",
      margin: [0, 0, 0, 12],
    },
  ];
}

const RODAPE_LINHAS = [
  "● SALVADOR/BA - Rua Itatuba, n.º 201, Ed. Cosmopolitan Mix, Sala 1.306, Lot. Parque Bela Vista Brotas, Salvador, Bahia, CEP: 40.279-700.",
  "Tel.: 71 3452-0047 / Fax: 71 3452-0053 / e-mail: gomezejorge@gmail.com",
  "● FEIRA DE SANTANA/BA – Rua Estados Unidos, S/N, Bairro Kalilândia, Feira de Santana– Bahia – CEP 44001-328",
  "Tel.: 71 9 8774-0047 / Tel: 75 3491-5373 / e-mail: dcjorgeadv@gmail.com",
];

export function blocoRodape(numeroPagina: number): Content {
  return {
    margin: [0, 14, 0, 0],
    stack: [
      ...RODAPE_LINHAS.map((texto) => ({ text: texto, fontSize: 8, alignment: "justify" as const })),
      { text: String(numeroPagina), fontSize: 8, alignment: "center" as const, margin: [0, 4, 0, 0] },
    ],
  };
}

export function tabelaComposicao(ctx: ContextoPdfTermoAcordo): Content {
  const cabecalho = ["Venc.", "Comp.", "Cód.", "Descrição", "Valor", "Juros", "Multa", "Atualiz.", "Honor.", "Total"];
  const corpo = ctx.linhasComposicao.length > 0 ? ctx.linhasComposicao : [["—", "—", "—", "—", "—", "—", "—", "—", "—", "—"]];
  const linhas = [cabecalho, ...corpo, ctx.totaisComposicao];
  return {
    margin: [0, 6, 0, 10],
    table: {
      widths: [32, 32, 28, "*", 38, 34, 34, 38, 38, 42],
      body: linhas.map((linha, indice) => {
        const ehCabecalho = indice === 0;
        const ehTotal = indice === linhas.length - 1;
        return linha.map((celula, col) => ({
          text: celula,
          fontSize: 7.5,
          bold: ehCabecalho || ehTotal,
          fillColor: ehCabecalho ? "#d9d9d9" : undefined,
          alignment: col >= 4 ? "right" : col === 3 ? "left" : "center",
          margin: [2, 2, 2, 2],
        }));
      }),
    },
    layout: {
      hLineWidth: () => 0.5,
      vLineWidth: () => 0.5,
      hLineColor: () => "#000000",
      vLineColor: () => "#000000",
    },
  };
}

function montarDocumento(ctx: ContextoPdfTermoAcordo): TDocumentDefinitions {
  const v = ctx.variaveis;
  const textoCorpo: Content[] = [
    ...blocoCabecalhoMinutaPdf(),
    {
      text: [
        { text: "CREDOR: ", bold: true },
        `${v.CREDOR_NOME}, pessoa jurídica de direito privado, inscrito no CNPJ sob o n.º ${v.CREDOR_CNPJ}, com sede à ${v.CREDOR_ENDERECO}.`,
      ],
      style: "paragrafo",
    },
    {
      text: [
        { text: "CONDÔMINO(A) DEVEDOR(A): ", bold: true },
        `${v.DEVEDOR_NOME}, inscrito(a) no CPF/CNPJ sob o n° ${v.DEVEDOR_DOCUMENTO}, residente e domiciliado(a) em ${v.DEVEDOR_ENDERECO}.`,
      ],
      style: "paragrafo",
    },
    {
      text: `UNIDADE ${v.UNIDADE} - ${v.CREDOR_NOME}`,
      style: "unidade",
    },
    {
      text:
        "As partes acima identificadas ajustam livre e consensualmente entre si e na melhor forma de direito, transação extrajudicial, regida pelas cláusulas abaixo consignadas, mediante o presente TERMO DE ACORDO EXTRAJUDICIAL E CONFISSÃO DE DÍVIDA, os quais fazem na forma abaixo:",
      style: "paragrafo",
    },
    {
      text: [
        { text: "CLÁUSULA 1ª", bold: true },
        ` – O(A) CONDÔMINO(A) DEVEDOR(A) reconhece a dívida no valor de ${v.VALOR_NEGOCIADO} (${v.VALOR_NEGOCIADO_EXTENSO}) referente as taxas condominiais atrasadas ordinárias/extraordinárias ${ctx.periodoDebitos}, acrescidos de juros, multa, atualização monetária e honorários de cobrança, nos termos da Convenção, Regimento do condomínio e instrumento contratual.`,
      ],
      style: "paragrafo",
    },
    {
      text: [
        { text: "Parágrafo Único. ", bold: true },
        "O(A) CONDÔMINO(A) DEVEDOR(A), em decorrência da dívida ora confessada, promete e se obriga a pagar o débito:",
      ],
      style: "paragrafo",
    },
    { text: "Anexo I–Composição do débito:", bold: true, margin: [0, 4, 0, 6] },
    tabelaComposicao(ctx),
    {
      text: [
        { text: "a)\t", bold: true },
        `A importância de ${v.VALOR_ENTRADA} (${v.VALOR_ENTRADA_EXTENSO}) como entrada, a título de honorários advocatícios, para o advogado DANIEL CÂMERA JORGE OAB-BA 23-242, brasileiro, inscrito no CPF sob o n° 005.625.515-22, a ser recebido por meio de boleto bancário, com vencimento para o dia ${v.PRIMEIRO_VENCIMENTO}.`,
      ],
      style: "paragrafo",
      margin: [24, 0, 0, 6],
    },
    {
      text: [
        { text: "b)\t", bold: true },
        `Mais ${v.QTD_PARCELAS} (${v.QTD_PARCELAS_EXTENSO}) parcelas de ${v.VALOR_PARCELA} (${v.VALOR_PARCELA_EXTENSO}) cada, para o CONDOMÍNIO CREDOR, a ser recebida por meio de boletos bancários, com vencimento para todo o dia 20 dos meses subsequentes.`,
      ],
      style: "paragrafo",
      margin: [24, 0, 0, 0],
    },
    blocoRodape(1),
    { text: "", pageBreak: "before" },
    {
      text: [
        { text: "CLÁUSULA 2ª", bold: true },
        " - A plena, geral e irrevogável QUITAÇÃO da dívida só ocorrerá quando da compensação dos boletos emitidos para o pagamento da dívida e/ou efetiva compensação do (a) depósito / transferência bancário (a) realizado. Não poderá qualquer tolerância do CONDOMÍNIO CREDOR, ser jamais considerada novação ou modificação de qualquer cláusula deste acordo.",
      ],
      style: "paragrafo",
    },
    {
      text: [
        { text: "CLÁUSULA 3ª", bold: true },
        " - O não pagamento de qualquer parcela ora assumida, ensejará além de multa de 30% (trinta por cento) do valor do débito remanescente, o vencimento antecipado de toda a dívida e o pagamento de 20% (vinte por cento) à título de honorários advocatícios, podendo o CONDOMÍNIO CREDOR promover medida judicial, independentemente de nova notificação contra o(a) devedor(a).",
      ],
      style: "paragrafo",
    },
    {
      text: [
        { text: "CLÁUSULA 4ª", bold: true },
        " - Nenhuma das obrigações assumidas pelo(a) CONDÔMINO(A) DEVEDOR(A), no presente instrumento poderão ser cedidas ou transferidas a terceiros, a que título for, parcial ou integral sem a prévia anuência, por escrito, do CONDOMÍNIO CREDOR, ficando, no entanto, este desde já autorizado por todas as partes a ceder os direitos e obrigações contidas no presente contrato particular a qualquer empresa coligada, controladora/controlada, sem necessidade de comunicar essa intenção à Executada.",
      ],
      style: "paragrafo",
    },
    {
      text: [
        { text: "CLÁUSULA 5ª", bold: true },
        " - O direito ao uso das áreas comuns, que dependam da adimplência do(a) CONDÔMINO(A) DEVEDOR(A), deverá ser observado apenas quando do cumprimento integral do presente acordo, salvo opção facultativa do CONDOMÍNIO CREDOR.",
      ],
      style: "paragrafo",
    },
    {
      text: [
        { text: "CLÁUSULA 6ª", bold: true },
        " - Presumem-se válidas as intimações / citações / notificações dirigidas ao endereço do(a) CONDÔMINO(A) DEVEDOR(A) constante no cadastro da administração do condomínio, ainda que não recebidas pessoalmente pelo interessado, se a modificação temporária ou definitiva não tiver sido devidamente comunicada ao CONDOMÍNIO CREDOR, nos termos do art. 274, parágrafo único do CPC.",
      ],
      style: "paragrafo",
    },
    {
      text: [
        { text: "CLÁUSULA 7ª", bold: true },
        " - As partes elegem o foro da comarca de Feira de Santana- BA para dirimir quaisquer dúvidas oriundas do presente instrumento, facultando ao CONDOMÍNIO CREDOR o direito de optar pelo foro do domicílio do(a) CONDÔMINO(A) DEVEDOR(A).",
      ],
      style: "paragrafo",
    },
    {
      text: [
        { text: "CLÁUSULA 8ª", bold: true },
        " – Em caso de haver ações judiciais, somente será requerida a homologação/desistência do processo após o envio do Termo de Acordo devidamente assinado e/ou quitação total do débito.",
      ],
      style: "paragrafo",
    },
    {
      text:
        "E por assim estarem justas e contratadas, declaram-se cientes e esclarecidas quanto aos termos das cláusulas deste instrumento, firmando-o em duas vias de igual teor e forma, na presença das testemunhas abaixo, para que produzam os devidos e legais efeitos.",
      style: "paragrafo",
    },
    { text: `${v.DATA_ATUAL}.`, alignment: "center", margin: [0, 12, 0, 18] },
    {
      columns: [
        {
          width: "*",
          stack: [
            { text: "___________________________________________", alignment: "center" },
            { text: "CONDÔMINO(A) DEVEDOR(A)", alignment: "center", bold: true, margin: [0, 4, 0, 2] },
            { text: v.DEVEDOR_NOME, alignment: "center" },
          ],
        },
        {
          width: "*",
          stack: [
            { text: "___________________________________________", alignment: "center" },
            { text: "CONDOMÍNIO CREDOR", alignment: "center", bold: true, margin: [0, 4, 0, 2] },
            { text: " ", alignment: "center" },
          ],
        },
      ],
      margin: [0, 8, 0, 16],
    },
    {
      columns: [
        {
          width: "*",
          stack: [
            { text: "___________________________________________", alignment: "center" },
            { text: "TESTEMUNHA 01:", alignment: "center", bold: true, margin: [0, 4, 0, 2] },
            { text: "CPF:", alignment: "center" },
          ],
        },
        {
          width: "*",
          stack: [
            { text: "___________________________________________", alignment: "center" },
            { text: "TESTEMUNHA 02:", alignment: "center", bold: true, margin: [0, 4, 0, 2] },
            { text: "CPF:", alignment: "center" },
          ],
        },
      ],
    },
    blocoRodape(2),
  ];

  return {
    pageSize: "A4",
    pageMargins: [57, 48, 57, 48],
    defaultStyle: { font: "Roboto", fontSize: 11, lineHeight: 1.15 },
    styles: {
      paragrafo: { alignment: "justify", margin: [0, 0, 0, 8] },
      unidade: { alignment: "center", bold: true, margin: [0, 10, 0, 10] },
    },
    content: textoCorpo,
  };
}

function pdfBuffer(printer: PdfPrinter, doc: TDocumentDefinitions): Promise<Buffer> {
  const pdfDoc = printer.createPdfKitDocument(doc);
  const chunks: Buffer[] = [];
  return new Promise((resolve, reject) => {
    pdfDoc.on("data", (chunk: Buffer) => chunks.push(chunk));
    pdfDoc.on("end", () => resolve(Buffer.concat(chunks)));
    pdfDoc.on("error", reject);
    pdfDoc.end();
  });
}

export async function gerarPdfTermoAcordo(ctx: ContextoPdfTermoAcordo): Promise<Buffer> {
  const printer = new PdfPrinter(fonts);
  const doc = montarDocumento(ctx);
  return pdfBuffer(printer, doc);
}

export async function gerarPdfMinutaHtml(conteudoHtml: string, ctx: ContextoPdfTermoAcordo): Promise<Buffer> {
  const html = substituirMarcadoresMinuta(conteudoHtml, ctx.variaveis);
  const partes = html.split(MARCADOR_TABELA_COMPOSICAO);
  const antes = removerCabecalhoDuplicadoDoHtml(partes[0] ?? "");
  const depois = partes[1] ?? "";
  const conteudo: Content[] = [
    ...blocoCabecalhoMinutaPdf(),
    ...htmlMinutaParaConteudoPdfmake(antes),
    tabelaComposicao(ctx),
    ...htmlMinutaParaConteudoPdfmake(depois),
  ];
  const printer = new PdfPrinter(fonts);
  const doc: TDocumentDefinitions = {
    pageSize: "A4",
    pageMargins: [57, 48, 57, 80],
    defaultStyle: { font: "Roboto", fontSize: 11, lineHeight: 1.15 },
    content: conteudo,
    footer: (currentPage) => blocoRodape(currentPage),
  };
  return pdfBuffer(printer, doc);
}

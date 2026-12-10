/**
 * Termo de acordo e confissão da dívida
 * Projeto vinculado ao Google Docs do escritório.
 *
 * Configuração (Propriedades do script):
 * - COBRANCA_API_URL — base do sistema (ex.: https://danieljorgeadv.com)
 * - COBRANCA_MINUTA_TOKEN — mesmo valor de MINUTA_GOOGLE_SCRIPT_TOKEN no servidor
 *
 * No editor: Serviços > Google Docs API (ativar).
 * Para «Gerar e baixar» no sistema: implantar como aplicativo da Web (doPost) e informar a URL em
 * MINUTA_GOOGLE_SCRIPT_WEB_APP_URL no servidor.
 */

var MENU_TITULO_ = "Termo de acordo e confissão da dívida";
/** Identificador da lógica do anexo (mesclagem DocumentApp, sem batchUpdate de borda). */
var SCRIPT_BUILD_MINUTA_ = "anexo-inadimplencia-v6-2026-12-09";
var DOC_MODELO_MINUTA_ID_ = "1gG6O_Z1FVy4hoC50hVZneqGBCpBSJ5OLZ11LOI1vMWo";

function onOpen() {
  DocumentApp.getUi()
    .createMenu(MENU_TITULO_)
    .addItem("Preencher com dados da proposta", "preencherComDadosDaProposta")
    .addSeparator()
    .addItem("Configurar conexão com o sistema…", "configurarConexao")
    .addToUi();
}

function configurarConexao() {
  var ui = DocumentApp.getUi();
  var props = PropertiesService.getScriptProperties();

  var urlAtual = props.getProperty("COBRANCA_API_URL") || "";
  var urlResp = ui.prompt("URL do sistema", "Ex.: https://seu-dominio.exemplo", ui.ButtonSet.OK_CANCEL);
  if (urlResp.getSelectedButton() !== ui.Button.OK) return;
  var url = urlResp.getResponseText().trim().replace(/\/+$/, "");
  if (!url) {
    ui.alert("Informe a URL do sistema.");
    return;
  }

  var tokenResp = ui.prompt(
    "Token de integração",
    "Peça ao administrador o token do Apps Script (MINUTA_GOOGLE_SCRIPT_TOKEN).",
    ui.ButtonSet.OK_CANCEL,
  );
  if (tokenResp.getSelectedButton() !== ui.Button.OK) return;
  var token = tokenResp.getResponseText().trim();
  if (!token) {
    ui.alert("Informe o token.");
    return;
  }

  props.setProperties({
    COBRANCA_API_URL: url,
    COBRANCA_MINUTA_TOKEN: token,
  });
  ui.alert("Conexão salva. Use o menu para preencher o termo.");
}

function preencherComDadosDaProposta() {
  var ui = DocumentApp.getUi();
  var idResp = ui.prompt(
    "ID da proposta",
    "Cole o ID da proposta (visível na negociação, aba Minuta):",
    ui.ButtonSet.OK_CANCEL,
  );
  if (idResp.getSelectedButton() !== ui.Button.OK) return;
  var propostaId = idResp.getResponseText().trim();
  if (!propostaId) {
    ui.alert("Informe o ID da proposta.");
    return;
  }

  var vencResp = ui.prompt(
    "Primeiro vencimento (opcional)",
    "AAAA-MM-DD — deixe em branco se não usar [PRIMEIRO_VENCIMENTO].",
    ui.ButtonSet.OK_CANCEL,
  );
  if (vencResp.getSelectedButton() !== ui.Button.OK) return;
  var primeiroVencimento = vencResp.getResponseText().trim();

  try {
    var payload = buscarVariaveisNoSistema_(propostaId, primeiroVencimento);
    var preenchido = preencherDocumentoComPayload_(DocumentApp.getActiveDocument().getId(), payload);
    var trocas = preenchido.substituicoes;
    var anexoInserido = preenchido.anexoInserido;
    ui.alert(
      "Termo preenchido",
      "Modelo: " +
        (payload.tituloModelo || "—") +
        "\nSubstituições: " +
        trocas +
        (anexoInserido ? "\nAnexo I (tabela): inserido." : "\nAnexo I: marcador [ANEXO_COMPOSICAO_DEBITOS] não encontrado.") +
        "\nBuild script: " +
        SCRIPT_BUILD_MINUTA_ +
        "\n\nConfira o texto antes de enviar ao devedor.",
      ui.ButtonSet.OK,
    );
  } catch (err) {
    var msg = err && err.message ? err.message : String(err);
    ui.alert("Não foi possível preencher", msg, ui.ButtonSet.OK);
  }
}

function buscarVariaveisNoSistema_(propostaId, primeiroVencimento) {
  var props = PropertiesService.getScriptProperties();
  var base = (props.getProperty("COBRANCA_API_URL") || "").replace(/\/+$/, "");
  var token = props.getProperty("COBRANCA_MINUTA_TOKEN") || "";
  if (!base || !token) {
    throw new Error("Configure a conexão no menu «Configurar conexão com o sistema…».");
  }

  var url =
    base +
    "/api/propostas/" +
    encodeURIComponent(propostaId) +
    "/minuta/variaveis";
  if (primeiroVencimento) {
    url += "?primeiroVencimento=" + encodeURIComponent(primeiroVencimento);
  }

  var response = UrlFetchApp.fetch(url, {
    method: "get",
    headers: {
      Authorization: "Bearer " + token,
      Accept: "application/json",
    },
    muteHttpExceptions: true,
  });

  var status = response.getResponseCode();
  var body = response.getContentText();
  var json;
  try {
    json = JSON.parse(body);
  } catch (e) {
  }
  if (status < 200 || status >= 300) {
    var erro = json && json.error ? json.error : "Resposta " + status;
    throw new Error(erro);
  }
  if (!json || !json.variaveis) {
    throw new Error("Resposta inválida do sistema.");
  }
  return json;
}

function tokenValido_(token) {
  var esperado = PropertiesService.getScriptProperties().getProperty("COBRANCA_MINUTA_TOKEN") || "";
  return Boolean(esperado && token && token === esperado);
}

/**
 * Aplicativo da Web — gera PDF do termo (cópia do modelo + variáveis + anexo).
 * Corpo JSON: { token, propostaId, googleDocumentId, variaveis, anexoComposicaoDebitos, tituloModelo? }
 */
function doPost(e) {
  try {
  var corpo = e && e.postData && e.postData.contents ? JSON.parse(e.postData.contents) : null;
  if (!corpo || !tokenValido_(corpo.token)) {
    return ContentService.createTextOutput(JSON.stringify({ error: "Não autorizado." })).setMimeType(
      ContentService.MimeType.JSON,
    );
  }
  var propostaId = String(corpo.propostaId || "").trim();
  if (!propostaId) {
    return ContentService.createTextOutput(JSON.stringify({ error: "Informe o ID da proposta." })).setMimeType(
      ContentService.MimeType.JSON,
    );
  }
  var pdf = gerarPdfMinutaProposta_(propostaId, String(corpo.googleDocumentId || "").trim(), corpo);
  return ContentService.createTextOutput(
    JSON.stringify({
      ok: true,
      fileName: pdf.getName(),
      pdfBase64: Utilities.base64Encode(pdf.getBytes()),
    }),
  ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    var msg = err && err.message ? err.message : String(err);
    return ContentService.createTextOutput(
      JSON.stringify({ error: msg, build: SCRIPT_BUILD_MINUTA_ }),
    ).setMimeType(ContentService.MimeType.JSON);
  }
}

function montarPayloadPreenchimento_(corpo) {
  if (corpo && corpo.variaveis) {
    return {
      tituloModelo: corpo.tituloModelo || "",
      googleDocumentId: corpo.googleDocumentId || "",
      variaveis: corpo.variaveis,
      anexoComposicaoDebitos: corpo.anexoComposicaoDebitos || null,
    };
  }
  var propostaId = String(corpo.propostaId || "").trim();
  var primeiroVencimento = String(corpo.primeiroVencimento || "").trim();
  return buscarVariaveisNoSistema_(propostaId, primeiroVencimento);
}

function gerarPdfMinutaProposta_(propostaId, googleDocumentId, corpo) {
  var payload = montarPayloadPreenchimento_(corpo);
  var templateId = googleDocumentId || payload.googleDocumentId || "";
  if (!templateId) {
    throw new Error("Modelo sem documento Google vinculado.");
  }
  var tituloArquivo = "Termo acordo " + propostaId.substring(0, 8);
  var copia = DriveApp.getFileById(templateId).makeCopy(tituloArquivo);
  var docId = copia.getId();
  try {
    var preenchido = preencherDocumentoComPayload_(docId, payload);
    if (!preenchido.substituicoes) {
      throw new Error(
        "O modelo do Google Docs não tem marcadores para preenchimento (ex.: [CREDOR_NOME], [UNIDADE]). Substitua os dados fixos pelos marcadores listados no cadastro de Minutas.",
      );
    }
    return DriveApp.getFileById(docId)
      .getAs(MimeType.PDF)
      .setName(tituloArquivo + ".pdf");
  } finally {
    copia.setTrashed(true);
  }
}

function preencherDocumentoComPayload_(docId, payload) {
  var doc = DocumentApp.openById(docId);
  var substituicoes = aplicarSubstituicoesNoDocumento_(payload.variaveis, doc);
  var anexoInserido = false;
  if (payload.anexoComposicaoDebitos) {
    var anexo = inserirAnexoComposicaoDebitosNoDoc_(payload.anexoComposicaoDebitos, doc);
    doc = anexo.doc;
    anexoInserido = anexo.inserido;
  }
  doc.saveAndClose();
  return { substituicoes: substituicoes, anexoInserido: anexoInserido };
}

/**
 * Substitui [CHAVE] no corpo, cabeçalho e rodapé.
 * DocumentApp.replaceText lida melhor com marcadores no Google Docs do que Docs.Documents.batchUpdate.
 */
function aplicarSubstituicoesNoDocumento_(variaveis, doc) {
  if (!doc) {
    doc = DocumentApp.getActiveDocument();
  }
  var chaves = Object.keys(variaveis).sort();
  var total = 0;

  for (var i = 0; i < chaves.length; i++) {
    var chave = chaves[i];
    if (chave === "ANEXO_COMPOSICAO_DEBITOS") {
      continue;
    }
    var valor = escaparSubstituicaoReplaceText_(variaveis[chave] != null ? String(variaveis[chave]) : "");
    var pattern = "\\[" + escapeRegex_(chave) + "\\]";
    total += substituirMarcadorNoDocumento_(doc, pattern, valor);
  }
  return total;
}

function escaparSubstituicaoReplaceText_(texto) {
  return String(texto).replace(/\$/g, "$$$$");
}

function substituirMarcadorNoDocumento_(doc, pattern, replacement) {
  var antes = contarOcorrenciasMarcador_(doc, pattern);
  substituirMarcadorNaSecao_(doc.getBody(), pattern, replacement);
  var header = doc.getHeader();
  if (header) substituirMarcadorNaSecao_(header, pattern, replacement);
  var footer = doc.getFooter();
  if (footer) substituirMarcadorNaSecao_(footer, pattern, replacement);
  var depois = contarOcorrenciasMarcador_(doc, pattern);
  return Math.max(0, antes - depois);
}

function substituirMarcadorNaSecao_(secao, pattern, replacement) {
  if (!secao || typeof secao.replaceText !== "function") {
    return;
  }
  secao.replaceText(pattern, replacement);
}

function contarOcorrenciasMarcador_(doc, pattern) {
  var total = 0;
  total += contarMarcadorNaSecao_(doc.getBody(), pattern);
  var header = doc.getHeader();
  if (header) total += contarMarcadorNaSecao_(header, pattern);
  var footer = doc.getFooter();
  if (footer) total += contarMarcadorNaSecao_(footer, pattern);
  return total;
}

function contarMarcadorNaSecao_(secao, pattern) {
  if (!secao || typeof secao.findText !== "function") {
    return 0;
  }
  var n = 0;
  var found = secao.findText(pattern);
  while (found) {
    n++;
    found = secao.findText(pattern, found);
  }
  return n;
}

var MARCADOR_ANEXO_COMPOSICAO_ = "[ANEXO_COMPOSICAO_DEBITOS]";
var COLUNAS_ANEXO_ = [
  "Lançamento",
  "Mês ref.",
  "Venc.",
  "Valor",
  "Juros",
  "Multa",
  "Correção",
  "Proc. / rec.",
  "Dias",
];
var COR_CABECALHO_TABELA_ = "#ffffff";
var COR_LINHA_ZEBRA_ANEXO_ = "#ffffff";
var COR_RODAPE_TOTAL_ANEXO_ = "#ffffff";
var COR_BORDA_LINHA_ANEXO_ = "#e4e6e8";
var FONTE_TABELA_ANEXO_ = "Arial";
var TAMANHO_FONTE_TABELA_ANEXO_PT_ = 7.5;
var LARGURA_BORDA_HORIZONTAL_ANEXO_PT_ = 0.5;
/** Modelo do escritório: sem grade; só o traço horizontal entre as linhas. */
var LARGURA_BORDA_TABELA_ANEXO_PT_ = 0;
/** Lançamento mais largo; números e dias mais estreitos. */
var LARGURAS_COLUNAS_ANEXO_ = [78, 42, 52, 58, 50, 46, 50, 64, 36];
var INDICE_COLUNAS_MOEDA_ANEXO_ = 3;
/** Coluna Proc. / rec. em negrito, como no relatório. */
var INDICE_COLUNA_DESTAQUE_ANEXO_ = 7;

function inserirAnexoComposicaoDebitos_(anexo, docOuId) {
  if (!anexo) return false;
  var doc;
  if (docOuId && typeof docOuId.getBody === "function") {
    doc = docOuId;
  } else if (docOuId) {
    doc = DocumentApp.openById(String(docOuId));
  } else {
    doc = DocumentApp.getActiveDocument();
  }
  var resultado = inserirAnexoComposicaoDebitosNoDoc_(anexo, doc);
  resultado.doc.saveAndClose();
  return resultado.inserido;
}

/** Insere a tabela do Anexo I; mescla rótulo Total via Docs API (somente mergeTableCells). */
function inserirAnexoComposicaoDebitosNoDoc_(anexo, doc) {
  if (!anexo) return { doc: doc, inserido: false };
  var body = doc.getBody();
  var ponto = localizarParagrafoInsercaoAnexo_(body);
  if (!ponto) return { doc: doc, inserido: false };

  if (ponto.marcador) {
    var element = ponto.marcador.getElement();
    var texto = element.editAsText();
    var inicio = ponto.marcador.getStartOffset();
    var fim = inicio + MARCADOR_ANEXO_COMPOSICAO_.length - 1;
    texto.deleteText(inicio, fim);
  }

  var indice = ponto.indiceParagrafo;
  indice = removerTabelasAnexoAposParagrafo_(body, indice);
  var linhasTabela = montarMatrizAnexoComposicao_(anexo);
  body.insertTable(indice + 1, linhasTabela);

  var docId = doc.getId();
  var numLinhas = linhasTabela.length;
  var numColunas = COLUNAS_ANEXO_.length;
  doc.saveAndClose();
  aplicarMesclagemAnexoComposicaoViaApi_(docId, numLinhas, numColunas);
  doc = DocumentApp.openById(docId);
  var tabela = encontrarUltimaTabelaNoCorpo_(doc.getBody());
  if (tabela) formatarTabelaAnexoComposicao_(tabela);
  doc.saveAndClose();
  aplicarEstiloVisualAnexoViaApi_(docId);
  doc = DocumentApp.openById(docId);
  return { doc: doc, inserido: true };
}

function textoCampoAnexo_(obj, chaves) {
  if (!obj) return "";
  for (var i = 0; i < chaves.length; i++) {
    var v = obj[chaves[i]];
    if (v != null && String(v).trim() !== "") return String(v);
  }
  return "";
}

function montarMatrizAnexoComposicao_(anexo) {
  var linhas = anexo.linhas || [];
  var totais = anexo.totais || {};
  var matriz = [];
  matriz.push(COLUNAS_ANEXO_.slice());
  for (var i = 0; i < linhas.length; i++) {
    var l = linhas[i];
    matriz.push([
      textoCampoAnexo_(l, ["lancamento", "descricao"]),
      textoCampoAnexo_(l, ["mesRef", "comp", "competencia"]),
      textoCampoAnexo_(l, ["vencimento", "venc"]),
      textoCampoAnexo_(l, ["valor"]),
      textoCampoAnexo_(l, ["juros"]),
      textoCampoAnexo_(l, ["multa"]),
      textoCampoAnexo_(l, ["correcao", "atualiz", "atualizacao"]),
      textoCampoAnexo_(l, ["procRec", "total", "honor", "honorarios"]),
      textoCampoAnexo_(l, ["dias", "diasAtraso"]),
    ]);
  }
  matriz.push([
    "Total",
    "",
    "",
    textoCampoAnexo_(totais, ["valor"]),
    textoCampoAnexo_(totais, ["juros"]),
    textoCampoAnexo_(totais, ["multa"]),
    textoCampoAnexo_(totais, ["correcao", "atualiz"]),
    textoCampoAnexo_(totais, ["procRec", "total", "honor"]),
    textoCampoAnexo_(totais, ["dias"]) || "—",
  ]);
  return matriz;
}

function localizarParagrafoInsercaoAnexo_(body) {
  var found = body.findText(escapeRegex_(MARCADOR_ANEXO_COMPOSICAO_));
  if (found) {
    var parMarcador = found.getElement().getParent();
    if (parMarcador.getType() === DocumentApp.ElementType.PARAGRAPH) {
      return {
        marcador: found,
        indiceParagrafo: body.getChildIndex(parMarcador.asParagraph()),
      };
    }
  }
  var titulo = body.findText("Anexo I.{0,5}Composi.{0,3}o do d.{0,3}bito");
  if (titulo) {
    var parTitulo = titulo.getElement().getParent();
    if (parTitulo.getType() === DocumentApp.ElementType.PARAGRAPH) {
      return {
        marcador: null,
        indiceParagrafo: body.getChildIndex(parTitulo.asParagraph()),
      };
    }
  }
  return null;
}

/** Remove tabelas de exemplo entre o Anexo I e a CLÁUSULA 2ª, inclusive a que está logo acima do título. */
function removerTabelasAnexoAposParagrafo_(body, indiceParagrafo) {
  var inicio = indiceParagrafo;
  var fim = body.getNumChildren();
  for (var i = indiceParagrafo; i < body.getNumChildren(); i++) {
    var child = body.getChild(i);
    if (child.getType() !== DocumentApp.ElementType.PARAGRAPH) continue;
    var texto = child.asParagraph().getText().trim();
    if (/^CLÁUSULA\s+2/i.test(texto) || /^E,\s+por estarem/i.test(texto)) {
      fim = i;
      break;
    }
  }
  if (inicio > 0 && body.getChild(inicio - 1).getType() === DocumentApp.ElementType.TABLE) {
    inicio = inicio - 1;
  }
  var removidasAntes = 0;
  if (inicio < indiceParagrafo) removidasAntes = 1;
  for (var j = fim - 1; j >= inicio; j--) {
    if (body.getChild(j).getType() === DocumentApp.ElementType.TABLE) {
      body.getChild(j).removeFromParent();
    }
  }
  return indiceParagrafo - removidasAntes;
}

function encontrarUltimaTabelaNoCorpo_(body) {
  for (var i = body.getNumChildren() - 1; i >= 0; i--) {
    var filho = body.getChild(i);
    if (filho.getType() === DocumentApp.ElementType.TABLE) {
      return filho.asTable();
    }
  }
  return null;
}

function obterIndiceUltimaTabelaNoCorpo_(docId) {
  var estrutura = Docs.Documents.get(docId);
  var blocos = (estrutura.body && estrutura.body.content) || [];
  var ultima = null;
  for (var i = 0; i < blocos.length; i++) {
    if (blocos[i].table && blocos[i].startIndex != null) {
      ultima = blocos[i].startIndex;
    }
  }
  return ultima;
}

function aplicarMesclagemAnexoComposicaoViaApi_(docId, numLinhas, numColunas) {
  var indiceTabela = obterIndiceUltimaTabelaNoCorpo_(docId);
  if (indiceTabela == null || numLinhas < 2) return;
  Docs.Documents.batchUpdate(
    {
      requests: [
        {
          mergeTableCells: {
            tableRange: {
              tableCellLocation: {
                tableStartLocation: { index: indiceTabela },
                rowIndex: numLinhas - 1,
                columnIndex: 0,
              },
              rowSpan: 1,
              columnSpan: 3,
            },
          },
        },
      ],
    },
    docId,
  );
}

function formatarTabelaAnexoComposicao_(tabela) {
  var numColunas = COLUNAS_ANEXO_.length;
  var numLinhas = tabela.getNumRows();
  if (numLinhas < 2) return;

  var corpo = tabela.getParent();
  var util =
    corpo.getPageWidth() - corpo.getMarginLeft() - corpo.getMarginRight();
  var somaPesos = 0;
  for (var p = 0; p < numColunas; p++) somaPesos += LARGURAS_COLUNAS_ANEXO_[p] || 42;
  var usado = 0;
  for (var w = 0; w < numColunas; w++) {
    var largura =
      w === numColunas - 1
        ? Math.max(28, Math.round(util - usado))
        : Math.max(28, Math.round((util * (LARGURAS_COLUNAS_ANEXO_[w] || 42)) / somaPesos));
    usado += largura;
    tabela.setColumnWidth(w, largura);
  }

  var linhaCabecalho = tabela.getRow(0);
  for (var c = 0; c < numColunas; c++) {
    var cab = linhaCabecalho.getCell(c);
    cab.setBackgroundColor(COR_CABECALHO_TABELA_);
    negritoCelula_(cab, true);
    estiloFonteCelula_(cab);
    var alinhCab =
      c >= INDICE_COLUNAS_MOEDA_ANEXO_
        ? DocumentApp.HorizontalAlignment.RIGHT
        : DocumentApp.HorizontalAlignment.LEFT;
    alinharParagrafoCelula_(cab, alinhCab);
  }

  for (var r = 1; r < numLinhas - 1; r++) {
    var linha = tabela.getRow(r);
    var zebra = (r - 1) % 2 === 1;
    for (var c2 = 0; c2 < numColunas; c2++) {
      var celulaDados = linha.getCell(c2);
      celulaDados.setBackgroundColor(zebra ? COR_LINHA_ZEBRA_ANEXO_ : "#ffffff");
      negritoCelula_(celulaDados, c2 === INDICE_COLUNA_DESTAQUE_ANEXO_);
      estiloFonteCelula_(celulaDados);
      var alinhLinha =
        c2 >= INDICE_COLUNAS_MOEDA_ANEXO_
          ? DocumentApp.HorizontalAlignment.RIGHT
          : DocumentApp.HorizontalAlignment.LEFT;
      alinharParagrafoCelula_(celulaDados, alinhLinha);
    }
  }

  var linhaTotal = tabela.getRow(numLinhas - 1);
  var celulasTotal = linhaTotal.getNumCells();
  for (var c3 = 0; c3 < celulasTotal; c3++) {
    var cel = linhaTotal.getCell(c3);
    cel.setBackgroundColor(COR_RODAPE_TOTAL_ANEXO_);
    negritoCelula_(cel, true);
    estiloFonteCelula_(cel);
    var alinhTotal =
      c3 === 0 ? DocumentApp.HorizontalAlignment.LEFT : DocumentApp.HorizontalAlignment.RIGHT;
    alinharParagrafoCelula_(cel, alinhTotal);
  }

  tabela.setBorderWidth(LARGURA_BORDA_TABELA_ANEXO_PT_);
}

function bordaAnexo_(larguraPt, cinza) {
  var tom = cinza ? 0.75 : 1;
  return {
    color: { color: { rgbColor: { red: tom, green: tom, blue: tom } } },
    width: { magnitude: larguraPt, unit: "PT" },
    dashStyle: "SOLID",
  };
}

function rgbAnexo_(hex) {
  var n = parseInt(String(hex).replace("#", ""), 16);
  return {
    red: ((n >> 16) & 255) / 255,
    green: ((n >> 8) & 255) / 255,
    blue: (n & 255) / 255,
  };
}

/** Grade só horizontal, Arial 7,5 e faixas — igual ao relatório de composição. */
function aplicarEstiloVisualAnexoViaApi_(docId) {
  var estrutura = Docs.Documents.get(docId);
  var blocos = (estrutura.body && estrutura.body.content) || [];
  var tabela = null;
  for (var i = blocos.length - 1; i >= 0; i--) {
    if (blocos[i].table) {
      tabela = blocos[i];
      break;
    }
  }
  if (!tabela || tabela.startIndex == null) return;
  var inicio = tabela.startIndex;
  var linhas = (tabela.table && tabela.table.tableRows) || [];
  var pedidos = [];
  for (var r = 0; r < linhas.length; r++) {
    var cabecalho = r === 0;
    var total = r === linhas.length - 1;
    var zebra = !cabecalho && !total && r % 2 === 0;
    var fundo = cabecalho || total ? COR_CABECALHO_TABELA_ : zebra ? COR_LINHA_ZEBRA_ANEXO_ : "#ffffff";
    var celulas = linhas[r].tableCells || [];
    for (var c = 0; c < celulas.length; c++) {
      pedidos.push({
        updateTableCellStyle: {
          tableRange: {
            tableCellLocation: {
              tableStartLocation: { index: inicio },
              rowIndex: r,
              columnIndex: c,
            },
            rowSpan: 1,
            columnSpan: 1,
          },
          tableCellStyle: {
            backgroundColor: { color: { rgbColor: rgbAnexo_(fundo) } },
            borderTop: bordaAnexo_(0, false),
            borderLeft: bordaAnexo_(0, false),
            borderRight: bordaAnexo_(0, false),
            borderBottom: {
              color: { color: { rgbColor: rgbAnexo_(COR_BORDA_LINHA_ANEXO_) } },
              width: { magnitude: 1, unit: "PT" },
              dashStyle: "SOLID",
            },
            paddingTop: { magnitude: 1, unit: "PT" },
            paddingBottom: { magnitude: 1, unit: "PT" },
            paddingLeft: { magnitude: 2, unit: "PT" },
            paddingRight: { magnitude: 2, unit: "PT" },
            contentAlignment: "MIDDLE",
          },
          fields:
            "backgroundColor,borderTop,borderBottom,borderLeft,borderRight,paddingTop,paddingBottom,paddingLeft,paddingRight,contentAlignment",
        },
      });
      var conteudo = celulas[c].content || [];
      for (var p = 0; p < conteudo.length; p++) {
        var bloco = conteudo[p];
        if (!bloco.paragraph || bloco.startIndex == null || bloco.endIndex == null) continue;
        if (bloco.endIndex - bloco.startIndex <= 1) continue;
        pedidos.push({
          updateTextStyle: {
            range: { startIndex: bloco.startIndex, endIndex: bloco.endIndex - 1 },
            textStyle: {
              bold: cabecalho || total || c === INDICE_COLUNA_DESTAQUE_ANEXO_,
              fontSize: { magnitude: TAMANHO_FONTE_TABELA_ANEXO_PT_, unit: "PT" },
              weightedFontFamily: {
                fontFamily: FONTE_TABELA_ANEXO_,
                weight: cabecalho || total || c === INDICE_COLUNA_DESTAQUE_ANEXO_ ? 700 : 400,
              },
            },
            fields: "bold,fontSize,weightedFontFamily",
          },
        });
      }
    }
  }
  for (var ini = 0; ini < pedidos.length; ini += 80) {
    Docs.Documents.batchUpdate({ requests: pedidos.slice(ini, ini + 80) }, docId);
  }
}

/** Gera a tabela de exemplo no modelo para conferir o visual. Sem diálogo. */
function testarTabelaAnexoComposicao() {
  var anexo = {
    tituloUnidade: "Unidade",
    linhas: [
      { lancamento: "Cotas do Mês", mesRef: "07/2025", vencimento: "08/07/2025", valor: "R$ 265,00", juros: "R$ 46,44", multa: "R$ 5,48", correcao: "R$ 8,86", procRec: "R$ 1.500,00", dias: "519" },
      { lancamento: "Cotas do Mês", mesRef: "08/2025", vencimento: "09/08/2025", valor: "R$ 265,00", juros: "R$ 43,65", multa: "R$ 5,52", correcao: "R$ 10,99", procRec: "R$ 390,19", dias: "487" },
      { lancamento: "Cotas do Mês", mesRef: "09/2025", vencimento: "09/09/2025", valor: "R$ 265,00", juros: "R$ 40,86", multa: "R$ 5,50", correcao: "R$ 10,00", procRec: "R$ 385,63", dias: "456" },
      { lancamento: "Cotas do Mês", mesRef: "01/2026", vencimento: "09/01/2026", valor: "R$ 265,00", juros: "R$ 29,88", multa: "R$ 5,48", correcao: "R$ 9,15", procRec: "R$ 371,41", dias: "334" },
      { lancamento: "Cotas do Mês", mesRef: "02/2026", vencimento: "09/02/2026", valor: "R$ 265,00", juros: "R$ 27,09", multa: "R$ 5,46", correcao: "R$ 8,03", procRec: "R$ 366,70", dias: "303" },
      { lancamento: "Cotas do Mês", mesRef: "04/2026", vencimento: "09/04/2026", valor: "R$ 265,00", juros: "R$ 21,78", multa: "R$ 5,47", correcao: "R$ 8,62", procRec: "R$ 361,04", dias: "244" },
      { lancamento: "Cotas do Mês", mesRef: "05/2026", vencimento: "09/05/2026", valor: "R$ 265,00", juros: "R$ 19,08", multa: "R$ 5,33", correcao: "R$ 1,34", procRec: "R$ 348,90", dias: "214" },
      { lancamento: "Cotas do Mês", mesRef: "06/2026", vencimento: "09/06/2026", valor: "R$ 265,00", juros: "R$ 16,29", multa: "R$ 5,30", correcao: "R$ 0,00", procRec: "R$ 343,91", dias: "183" },
      { lancamento: "Cotas do Mês", mesRef: "07/2026", vencimento: "09/07/2026", valor: "R$ 265,00", juros: "R$ 13,59", multa: "R$ 5,31", correcao: "R$ 0,45", procRec: "R$ 341,22", dias: "153" },
      { lancamento: "Cotas do Mês", mesRef: "08/2026", vencimento: "09/08/2026", valor: "R$ 265,00", juros: "R$ 10,80", multa: "R$ 5,37", correcao: "R$ 3,57", procRec: "R$ 341,69", dias: "122" },
      { lancamento: "Cotas do Mês", mesRef: "09/2026", vencimento: "09/09/2026", valor: "R$ 265,00", juros: "R$ 8,01", multa: "R$ 5,38", correcao: "R$ 4,16", procRec: "R$ 339,06", dias: "91" },
      { lancamento: "Cotas do Mês", mesRef: "10/2026", vencimento: "09/10/2026", valor: "R$ 265,00", juros: "R$ 5,31", multa: "R$ 5,30", correcao: "R$ 0,00", procRec: "R$ 330,73", dias: "61" },
      { lancamento: "Cotas do Mês", mesRef: "11/2026", vencimento: "09/11/2026", valor: "R$ 265,00", juros: "R$ 2,52", multa: "R$ 5,30", correcao: "R$ 0,00", procRec: "R$ 327,38", dias: "30" },
    ],
    totais: { valor: "R$ 3.445,00", juros: "R$ 285,30", multa: "R$ 70,20", correcao: "R$ 65,17", procRec: "R$ 5.747,86", dias: "—" },
  };
  var doc = DocumentApp.openById(DOC_MODELO_MINUTA_ID_);
  var resultado = inserirAnexoComposicaoDebitosNoDoc_(anexo, doc);
  resultado.doc.saveAndClose();
  if (!resultado.inserido) {
    throw new Error("Marcador do Anexo I não encontrado no modelo.");
  }
  Logger.log("Tabela de teste inserida. Build " + SCRIPT_BUILD_MINUTA_);
}

function estiloFonteCelula_(celula) {
  var texto = celula.editAsText();
  if (texto.getText().length > 0) {
    texto.setFontFamily(FONTE_TABELA_ANEXO_);
    texto.setFontSize(0, texto.getText().length - 1, TAMANHO_FONTE_TABELA_ANEXO_PT_);
  }
}

function alinharParagrafoCelula_(celula, alinhamento) {
  var paragrafo = celula.getChild(0).asParagraph();
  paragrafo.setAlignment(alinhamento);
}

function negritoCelula_(celula, negrito) {
  var texto = celula.editAsText();
  if (texto.getText().length > 0) {
    texto.setBold(0, texto.getText().length - 1, negrito);
  }
}

function escapeRegex_(literal) {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Execute uma vez no editor do Apps Script (função selecionada → Executar). */
function configurarConexaoEscritorio() {
  var ui = DocumentApp.getUi();
  ui.alert(
    "Use o menu no documento «Configurar conexão com o sistema…» ou defina COBRANCA_API_URL e COBRANCA_MINUTA_TOKEN nas propriedades do script.",
  );
}

/** Defina o token nas propriedades do script (igual ao MINUTA_GOOGLE_SCRIPT_TOKEN do servidor). */
function sincronizarTokenServidor_(token) {
  if (!token) return;
  PropertiesService.getScriptProperties().setProperty("COBRANCA_MINUTA_TOKEN", String(token).trim());
}

/** Execute uma vez no editor (Executar) para conceder acesso ao Drive/Docs do modelo. */
function autorizarEscoposMinuta_() {
  var modeloId = "1gG6O_Z1FVy4hoC50hVZneqGBCpBSJ5OLZ11LOI1vMWo";
  var modelo = DriveApp.getFileById(modeloId);
  modelo.getName();
  var copia = modelo.makeCopy("Autorização escopo minuta");
  copia.setTrashed(true);
}

/** Wrapper para aparecer no menu Executar do editor (funções com `_` ficam ocultas). */
function autorizarEscoposMinuta() {
  autorizarEscoposMinuta_();
}

var MODELO_TERMO_DOC_ID_ = "1gG6O_Z1FVy4hoC50hVZneqGBCpBSJ5OLZ11LOI1vMWo";

/** Execute uma vez: troca dados de exemplo do modelo pelos marcadores do sistema. */
function templateizarModeloTermo() {
  var removidasApi = removerTabelasViaDocsApi_(MODELO_TERMO_DOC_ID_);
  Logger.log("Tabelas removidas via API: " + removidasApi);

  var doc = DocumentApp.openById(MODELO_TERMO_DOC_ID_);
  var body = doc.getBody();
  var header = doc.getHeader();
  var footer = doc.getFooter();
  var secoes = [body];
  if (header) secoes.push(header);
  if (footer) secoes.push(footer);

  var tabelasRemovidas = removerTodasTabelasDoCorpo_(body);
  Logger.log("Tabelas removidas: " + tabelasRemovidas);

  var pares = [
    ["UNIDADE 132 - CONDOMÍNIO RESERVA HUMAITÁ", "[UNIDADE_TITULO]"],
    ["TAINA BARBOSA DO NASCIMENTO", "[DEVEDOR_NOME]"],
    ["Tainá Barbosa do Nascimento", "[DEVEDOR_NOME]"],
    ["059.864.735-07", "[DEVEDOR_DOCUMENTO]"],
    ["CONDOMÍNIO RESERVA HUMAITÁ", "[CREDOR_NOME]"],
    ["64.591.904/0001-11", "[CREDOR_CNPJ]"],
    [
      "residente e domiciliada na Avenida Antônio Ribeiro Marques, n.º 1401, Condominio Reserva Humaitá, Unidade 132, Bairro Registro, Feira de Santana - Bahia - CEP 44.073-100",
      "residente e domiciliada na [DEVEDOR_ENDERECO]",
    ],
    [
      "residente e domiciliado na Avenida Antônio Ribeiro Marques, n.º 1401, Condominio Reserva Humaitá, Unidade 132, Bairro Registro, Feira de Santana - Bahia - CEP 44.073-100",
      "residente e domiciliado na [DEVEDOR_ENDERECO]",
    ],
    [
      "com endereço na Avenida Antônio Ribeiro Marques, n.º 1401, Condominio Reserva Humaitá, Unidade 132, Bairro Registro, Feira de Santana - Bahia - CEP 44.073-100",
      "com endereço na [DEVEDOR_ENDERECO]",
    ],
    [
      "Avenida Antônio Ribeiro Marques, n.º 1401, Condominio Reserva Humaitá, Unidade 132, Bairro Registro, Feira de Santana - Bahia - CEP 44.073-100",
      "[DEVEDOR_ENDERECO]",
    ],
    [
      "Avenida Antônio Ribeiro Marques, n.º 1401, Bairro Registro, Feira de Santana - Bahia - CEP 44.073-100",
      "[CREDOR_ENDERECO]",
    ],
    ["UNIDADE 132", "[UNIDADE]"],
    ["132 - Taina Barbosa do Nascimento", "[UNIDADE_TITULO]"],
    ["R$2.719,69", "[VALOR_NEGOCIADO]"],
    ["R$ 2.719,69", "[VALOR_NEGOCIADO]"],
    ["dois mil setecentos e dezenove reais e sessenta e nove centavos", "[VALOR_NEGOCIADO_EXTENSO]"],
    ["R$453,29", "[VALOR_ENTRADA]"],
    ["R$ 453,29", "[VALOR_ENTRADA]"],
    ["quatrocentos e cinquenta e três reais e vinte e nove centavos", "[VALOR_ENTRADA_EXTENSO]"],
    ["16 (dezesseis)", "[QTD_PARCELAS] ([QTD_PARCELAS_EXTENSO])"],
    ["R$141,65", "[VALOR_PARCELA]"],
    ["R$ 141,65", "[VALOR_PARCELA]"],
    ["cento e quarenta e um reais e sessenta e cinco centavos", "[VALOR_PARCELA_EXTENSO]"],
    ["Feira de Santana-BA, 7 de dezembro de 2026", "[DATA_ATUAL]"],
    ["junho de 2026 a setembro de 2026", "[PERIODO_DEBITOS]"],
    ["132 - Taina Barbosa do Nascimento", ""],
    ["Anexo I-Composição do débito", "Anexo I - Composição do débito"],
  ];

  var total = 0;
  for (var s = 0; s < secoes.length; s++) {
    for (var i = 0; i < pares.length; i++) {
      total += substituirTextoLiteralNaSecao_(secoes[s], pares[i][0], pares[i][1]);
    }
    total += substituirRegexNaSecao_(
      secoes[s],
      "residente e domiciliad[ao] na [\\s\\S]*?CEP 44\\.073-100",
      "residente e domiciliada na [DEVEDOR_ENDERECO]",
    );
  }

  inserirMarcadorAnexoSeFaltar_(body);
  limparBlocoAnexoExemplo_(body);
  doc.saveAndClose();
  Logger.log("Substituições: " + total);
}

function removerTabelasViaDocsApi_(docId) {
  var estrutura = Docs.Documents.get(docId);
  var blocos = (estrutura.body && estrutura.body.content) || [];
  var pedidos = [];
  for (var i = blocos.length - 1; i >= 0; i--) {
    var bloco = blocos[i];
    if (!bloco.table || bloco.startIndex == null || bloco.endIndex == null) continue;
    pedidos.push({
      deleteContentRange: {
        range: {
          startIndex: bloco.startIndex,
          endIndex: bloco.endIndex,
        },
      },
    });
  }
  if (pedidos.length === 0) return 0;
  Docs.Documents.batchUpdate({ requests: pedidos }, docId);
  return pedidos.length;
}

/** Remove tabela de exemplo ou linhas abaixo do marcador do Anexo I. */
function limparBlocoAnexoExemplo_(body) {
  var removidas = removerTodasTabelasDoCorpo_(body);
  Logger.log("Tabelas removidas (limpeza anexo): " + removidas);
  var marcador = body.findText(escapeRegex_(MARCADOR_ANEXO_COMPOSICAO_));
  if (!marcador) return;
  var parMarcador = marcador.getElement().getParent();
  if (parMarcador.getType() !== DocumentApp.ElementType.PARAGRAPH) return;
  var idxMarcador = body.getChildIndex(parMarcador.asParagraph());
  for (var i = body.getNumChildren() - 1; i > idxMarcador; i--) {
    if (body.getNumChildren() <= 1) break;
    var child = body.getChild(i);
    if (child.getType() === DocumentApp.ElementType.TABLE) {
      child.removeFromParent();
      continue;
    }
    if (child.getType() !== DocumentApp.ElementType.PARAGRAPH) continue;
    var texto = child.asParagraph().getText().trim();
    if (/^CLÁUSULA\s+2/i.test(texto) || /^E,\s+por estarem/i.test(texto) || /^CLÁUSULA\s+2ª/i.test(texto)) {
      break;
    }
    var linhaDeTabela =
      !texto ||
      /^Anexo I/i.test(texto) ||
      /^132\s-/.test(texto) ||
      /^Total\b/i.test(texto) ||
      /Cotas do Mês|Água/.test(texto) ||
      /^\d{2}\/\d{2}\/\d{2}/.test(texto) ||
      /^Venc\./i.test(texto);
    if (!linhaDeTabela) break;
    try {
      child.removeFromParent();
    } catch (err) {
      Logger.log("Parada na limpeza do anexo: " + (err && err.message ? err.message : err));
      break;
    }
  }
}

function removerTodasTabelasDoCorpo_(body) {
  var removidas = 0;
  for (var i = body.getNumChildren() - 1; i >= 0; i--) {
    var filho = body.getChild(i);
    if (filho.getType() === DocumentApp.ElementType.TABLE) {
      filho.removeFromParent();
      removidas++;
    }
  }
  return removidas;
}

function substituirRegexNaSecao_(secao, pattern, substituicao) {
  if (!secao || !pattern || typeof secao.replaceText !== "function") return 0;
  var antes = contarMarcadorNaSecao_(secao, pattern);
  secao.replaceText(pattern, substituicao);
  var depois = contarMarcadorNaSecao_(secao, pattern);
  return Math.max(0, antes - depois);
}

function substituirTextoLiteralNaSecao_(secao, busca, substituicao) {
  if (!secao || !busca) return 0;
  var pattern = escapeRegex_(busca);
  var antes = contarMarcadorNaSecao_(secao, pattern);
  if (typeof secao.replaceText === "function") {
    secao.replaceText(pattern, substituicao);
  }
  var depois = contarMarcadorNaSecao_(secao, pattern);
  return Math.max(0, antes - depois);
}

function inserirMarcadorAnexoSeFaltar_(body) {
  if (body.findText(escapeRegex_("[ANEXO_COMPOSICAO_DEBITOS]"))) {
    return;
  }
  var titulos = ["Anexo I - Composição do débito", "Anexo I – Composição do débito", "Anexo I"];
  for (var t = 0; t < titulos.length; t++) {
    var found = body.findText(escapeRegex_(titulos[t]));
    if (!found) continue;
    var par = found.getElement().getParent();
    if (par.getType() !== DocumentApp.ElementType.PARAGRAPH) return;
    var idx = body.getChildIndex(par.asParagraph());
    body.insertParagraph(idx + 1, MARCADOR_ANEXO_COMPOSICAO_);
    return;
  }
  body.appendParagraph(MARCADOR_ANEXO_COMPOSICAO_);
}

/** Diagnóstico: registra o texto atual do modelo (editor → Executar → Ver registros). */
function diagnosticarTextoModeloTermo() {
  var texto = DocumentApp.openById(MODELO_TERMO_DOC_ID_).getBody().getText();
  Logger.log(texto.substring(0, 15000));
}

/** Remove linhas/tabelas de exemplo entre o marcador do Anexo I e a CLÁUSULA 2ª. */
function limparAnexoModeloTermo() {
  var docId = MODELO_TERMO_DOC_ID_;
  var removidasApi = removerTabelasViaDocsApi_(docId);
  var estrutura = Docs.Documents.get(docId);
  var blocos = (estrutura.body && estrutura.body.content) || [];
  var fimMarcador = null;
  var inicioLimite = null;
  for (var i = 0; i < blocos.length; i++) {
    var bloco = blocos[i];
    var texto = extrairTextoBlocoDocs_(bloco);
    if (texto.indexOf(MARCADOR_ANEXO_COMPOSICAO_) >= 0 && bloco.endIndex != null) {
      fimMarcador = bloco.endIndex;
    }
    if (fimMarcador == null || inicioLimite != null) continue;
    if (/^CLÁUSULA\s+2/i.test(texto.trim()) || /^E,\s+por estarem/i.test(texto.trim())) {
      inicioLimite = bloco.startIndex;
    }
  }
  var removidoIntervalo = 0;
  if (fimMarcador != null && inicioLimite != null && inicioLimite > fimMarcador + 1) {
    Docs.Documents.batchUpdate(
      {
        requests: [
          {
            deleteContentRange: {
              range: {
                startIndex: fimMarcador,
                endIndex: inicioLimite - 1,
              },
            },
          },
        ],
      },
      docId,
    );
    removidoIntervalo = inicioLimite - fimMarcador;
  }
  var doc = DocumentApp.openById(docId);
  limparBlocoAnexoExemplo_(doc.getBody());
  doc.saveAndClose();
  Logger.log(
    "Tabelas API: " +
      removidasApi +
      " | Intervalo removido (chars API): " +
      removidoIntervalo,
  );
}

function extrairTextoBlocoDocs_(bloco) {
  if (!bloco || !bloco.paragraph || !bloco.paragraph.elements) return "";
  var partes = [];
  var els = bloco.paragraph.elements;
  for (var e = 0; e < els.length; e++) {
    if (els[e].textRun && els[e].textRun.content) partes.push(els[e].textRun.content);
  }
  return partes.join("");
}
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
    return ContentService.createTextOutput(JSON.stringify({ error: msg })).setMimeType(ContentService.MimeType.JSON);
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
  var anexoInserido = inserirAnexoComposicaoDebitos_(payload.anexoComposicaoDebitos, doc);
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
var COLUNAS_ANEXO_ = ["Venc.", "Comp.", "Cód.", "Descrição", "Valor", "Juros", "Multa", "Atualiz.", "Honor.", "Total"];
var COR_CABECALHO_TABELA_ = "#d9d9d9";

function inserirAnexoComposicaoDebitos_(anexo, docOuId) {
  if (!anexo) return false;
  var body;
  if (docOuId && typeof docOuId.getBody === "function") {
    body = docOuId.getBody();
  } else if (docOuId) {
    body = DocumentApp.openById(docOuId).getBody();
  } else {
    body = DocumentApp.getActiveDocument().getBody();
  }
  var found = body.findText(escapeRegex_(MARCADOR_ANEXO_COMPOSICAO_));
  if (!found) return false;

  var element = found.getElement();
  var texto = element.editAsText();
  var inicio = found.getStartOffset();
  var fim = inicio + MARCADOR_ANEXO_COMPOSICAO_.length - 1;
  texto.deleteText(inicio, fim);

  var paragrafo = element.getParent().asParagraph();
  var indice = body.getChildIndex(paragrafo);
  var linhasTabela = montarMatrizAnexoComposicao_(anexo);
  var tabela = body.insertTable(indice + 1, linhasTabela);
  formatarTabelaAnexoComposicao_(tabela);
  return true;
}

function montarMatrizAnexoComposicao_(anexo) {
  var linhas = anexo.linhas || [];
  var totais = anexo.totais || {};
  var titulo = anexo.tituloUnidade || "—";
  var matriz = [];
  var linhaTitulo = [titulo];
  for (var c = 1; c < COLUNAS_ANEXO_.length; c++) linhaTitulo.push("");
  matriz.push(linhaTitulo);
  matriz.push(COLUNAS_ANEXO_.slice());
  for (var i = 0; i < linhas.length; i++) {
    var l = linhas[i];
    matriz.push([
      l.vencimento || "",
      l.competencia || "",
      l.codigo || "",
      l.descricao || "",
      l.valor || "",
      l.juros || "",
      l.multa || "",
      l.atualizacao || "",
      l.honorarios || "",
      l.total || "",
    ]);
  }
  matriz.push([
    "Total",
    "",
    "",
    "",
    totais.valor || "",
    totais.juros || "",
    totais.multa || "",
    totais.atualizacao || "",
    totais.honorarios || "",
    totais.total || "",
  ]);
  return matriz;
}

function formatarTabelaAnexoComposicao_(tabela) {
  var numColunas = COLUNAS_ANEXO_.length;
  var numLinhas = tabela.getNumRows();
  if (numLinhas < 2) return;

  var linhaTitulo = tabela.getRow(0);
  linhaTitulo.getCell(0).merge(linhaTitulo.getCell(numColunas - 1));
  alinharParagrafoCelula_(linhaTitulo.getCell(0), DocumentApp.HorizontalAlignment.CENTER);
  negritoCelula_(linhaTitulo.getCell(0), true);

  var linhaCabecalho = tabela.getRow(1);
  for (var c = 0; c < numColunas; c++) {
    var cab = linhaCabecalho.getCell(c);
    cab.setBackgroundColor(COR_CABECALHO_TABELA_);
    negritoCelula_(cab, true);
    alinharParagrafoCelula_(cab, c >= 4 ? DocumentApp.HorizontalAlignment.RIGHT : DocumentApp.HorizontalAlignment.LEFT);
  }

  for (var r = 2; r < numLinhas - 1; r++) {
    var linha = tabela.getRow(r);
    for (var c2 = 0; c2 < numColunas; c2++) {
      alinharParagrafoCelula_(
        linha.getCell(c2),
        c2 >= 4 ? DocumentApp.HorizontalAlignment.RIGHT : DocumentApp.HorizontalAlignment.LEFT,
      );
    }
  }

  var linhaTotal = tabela.getRow(numLinhas - 1);
  for (var c3 = 0; c3 < numColunas; c3++) {
    var cel = linhaTotal.getCell(c3);
    negritoCelula_(cel, true);
    alinharParagrafoCelula_(cel, c3 >= 4 ? DocumentApp.HorizontalAlignment.RIGHT : DocumentApp.HorizontalAlignment.LEFT);
  }

  tabela.setBorderWidth(0.5);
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
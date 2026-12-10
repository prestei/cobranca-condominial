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
var SCRIPT_BUILD_MINUTA_ = "export-reuse-v19-anexo-vertical-zero-2026-12-10";
var DOC_MODELO_MINUTA_ID_ = "1gG6O_Z1FVy4hoC50hVZneqGBCpBSJ5OLZ11LOI1vMWo";

function onOpen() {
  DocumentApp.getUi()
    .createMenu(MENU_TITULO_)
    .addItem("Preencher com dados da proposta", "preencherComDadosDaProposta")
    .addSeparator()
    .addItem("Atualizar tabela Anexo I no modelo", "atualizarAnexoModeloDocs")
    .addItem("Colocar marcadores nos itens (a) e (b) — documento aberto", "colocarMarcadoresPagamentoNoDocumentoAtivo")
    .addItem("Templateizar modelo padrão no Drive (marcadores)", "templateizarModeloTermoComAlerta")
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

  var boletoHonResp = ui.prompt(
    "Vencimento boleto honorários (opcional)",
    "AAAA-MM-DD — item (a); deixe em branco se não usar [VENCIMENTO_BOLETO_HONORARIOS].",
    ui.ButtonSet.OK_CANCEL,
  );
  if (boletoHonResp.getSelectedButton() !== ui.Button.OK) return;
  var vencimentoBoletoHonorarios = boletoHonResp.getResponseText().trim();

  try {
    var payload = buscarVariaveisNoSistema_(propostaId, {
      primeiroVencimento: primeiroVencimento,
      vencimentoBoletoHonorarios: vencimentoBoletoHonorarios,
    });
    var preenchido = preencherDocumentoComPayload_(DocumentApp.getActiveDocument().getId(), payload);
    var trocas = preenchido.substituicoes;
    var anexoInserido = preenchido.anexoInserido;
    var v = payload.variaveis || {};
    ui.alert(
      "Termo preenchido",
      "Modelo: " +
        (payload.tituloModelo || "—") +
        "\nSubstituições: " +
        trocas +
        "\nEntrada: " +
        (v.VALOR_ENTRADA || "—") +
        " · Parcelas: " +
        (v.QTD_PARCELAS || "—") +
        " × " +
        (v.VALOR_PARCELA || "—") +
        "\nVenc. honorários: " +
        (v.VENCIMENTO_BOLETO_HONORARIOS || "—") +
        " · Dia parcelas: " +
        (v.DIA_VENCIMENTO_PARCELAS || "—") +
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

function buscarVariaveisNoSistema_(propostaId, opcoes) {
  opcoes = opcoes || {};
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
  var qs = [];
  if (opcoes.primeiroVencimento) {
    qs.push("primeiroVencimento=" + encodeURIComponent(opcoes.primeiroVencimento));
  }
  if (opcoes.vencimentoBoletoHonorarios) {
    qs.push("vencimentoBoletoHonorarios=" + encodeURIComponent(opcoes.vencimentoBoletoHonorarios));
  }
  if (qs.length > 0) {
    url += "?" + qs.join("&");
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
  if (corpo.acao === "ping") {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: true, acao: "ping", build: SCRIPT_BUILD_MINUTA_ }),
    ).setMimeType(ContentService.MimeType.JSON);
  }
  if (String(corpo.acao || "").trim()) {
    return ContentService.createTextOutput(JSON.stringify(processarAcaoRemotaMinuta_(corpo))).setMimeType(
      ContentService.MimeType.JSON,
    );
  }
  var propostaId = String(corpo.propostaId || "").trim();
  if (!propostaId) {
    return ContentService.createTextOutput(JSON.stringify({ error: "Informe o ID da proposta." })).setMimeType(
      ContentService.MimeType.JSON,
    );
  }
  var modo = String(corpo.modo || "exportar").trim().toLowerCase();
  var googleDocumentId = String(corpo.googleDocumentId || "").trim();
  if (modo === "exportar" || modo === "link") {
    var exportacao = prepararMinutaPropostaExport_(propostaId, googleDocumentId, corpo);
    return ContentService.createTextOutput(JSON.stringify(exportacao)).setMimeType(ContentService.MimeType.JSON);
  }
  var formato = String(corpo.formato || "docx").trim().toLowerCase();
  if (formato !== "pdf" && formato !== "docx") {
    formato = "docx";
  }
  var arquivo = gerarArquivoMinutaProposta_(propostaId, googleDocumentId, corpo, formato);
  var bytes = arquivo.getBytes();
  var base64 = Utilities.base64Encode(bytes);
  var resposta = {
    ok: true,
    fileName: arquivo.getName(),
    contentBase64: base64,
    mimeType: arquivo.getContentType(),
    formato: formato,
  };
  if (formato === "pdf") {
    resposta.pdfBase64 = base64;
  }
  return ContentService.createTextOutput(JSON.stringify(resposta)).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    var msg = err && err.message ? err.message : String(err);
    return ContentService.createTextOutput(
      JSON.stringify({ error: msg, build: SCRIPT_BUILD_MINUTA_ }),
    ).setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * GET opcional: ?token=…&acao=marcadoresPagamento|templateizarModelo&googleDocumentId=…
 */
function doGet(e) {
  try {
    var params = (e && e.parameter) || {};
    var corpo = {
      token: params.token,
      acao: params.acao,
      googleDocumentId: params.googleDocumentId,
    };
    if (!tokenValido_(corpo.token)) {
      return ContentService.createTextOutput(JSON.stringify({ error: "Não autorizado." })).setMimeType(
        ContentService.MimeType.JSON,
      );
    }
  if (!String(corpo.acao || "").trim()) {
    return ContentService.createTextOutput(
      JSON.stringify({
        ok: true,
        build: SCRIPT_BUILD_MINUTA_,
        acoes: ["marcadoresPagamento", "templateizarModelo"],
      }),
    ).setMimeType(ContentService.MimeType.JSON);
  }
    return ContentService.createTextOutput(JSON.stringify(processarAcaoRemotaMinuta_(corpo))).setMimeType(
      ContentService.MimeType.JSON,
    );
  } catch (err) {
    var msg = err && err.message ? err.message : String(err);
    return ContentService.createTextOutput(JSON.stringify({ error: msg, build: SCRIPT_BUILD_MINUTA_ })).setMimeType(
      ContentService.MimeType.JSON,
    );
  }
}

function processarAcaoRemotaMinuta_(corpo) {
  var acao = String(corpo.acao || "").trim();
  var docId = String(corpo.googleDocumentId || MODELO_TERMO_DOC_ID_ || DOC_MODELO_MINUTA_ID_).trim();
  if (!docId) {
    throw new Error("Informe googleDocumentId.");
  }
  DriveApp.getFileById(docId).getName();
  if (acao === "marcadoresPagamento") {
    return atualizarMarcadoresPagamentoRemoto_(docId);
  }
  if (acao === "templateizarModelo") {
    return templateizarModeloTermoPorId_(docId);
  }
  throw new Error("Ação desconhecida: " + acao);
}

function atualizarMarcadoresPagamentoRemoto_(docId) {
  var total = aplicarMarcadoresPagamentoViaDocsApi_(docId);
  var amostra = trechoModeloContemMarcador_(docId, "VALOR_ENTRADA");
  return {
    ok: true,
    acao: "marcadoresPagamento",
    docId: docId,
    substituicoes: total,
    trechoEntrada: amostra,
    build: SCRIPT_BUILD_MINUTA_,
  };
}

function trechoModeloContemMarcador_(docId, chave) {
  var texto = DocumentApp.openById(docId).getBody().getText();
  var token = "[" + chave + "]";
  var idx = texto.indexOf(token);
  if (idx < 0) return "";
  return texto.substring(Math.max(0, idx - 40), Math.min(texto.length, idx + token.length + 80));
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
  return buscarVariaveisNoSistema_(propostaId, {
    primeiroVencimento: String(corpo.primeiroVencimento || "").trim(),
    vencimentoBoletoHonorarios: String(corpo.vencimentoBoletoHonorarios || "").trim(),
  });
}

var MIME_DOCX_MINUTA_ = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function criarCopiaPreenchidaMinuta_(propostaId, googleDocumentId, corpo) {
  var payload = montarPayloadPreenchimento_(corpo);
  var templateId = googleDocumentId || payload.googleDocumentId || "";
  if (!templateId) {
    throw new Error("Modelo sem documento Google vinculado.");
  }
  var tituloArquivo = tituloArquivoMinuta_(propostaId);
  var copia = DriveApp.getFileById(templateId).makeCopy(tituloArquivo);
  var docId = copia.getId();
  var preenchido = preencherDocumentoComPayload_(docId, payload);
  if (!preenchido.substituicoes) {
    copia.setTrashed(true);
    throw new Error(
      "O modelo do Google Docs não tem marcadores para preenchimento (ex.: [CREDOR_NOME], [UNIDADE]). Substitua os dados fixos pelos marcadores listados no cadastro de Minutas.",
    );
  }
  return { copia: copia, docId: docId, tituloArquivo: tituloArquivo };
}

function urlsExportacaoDocumento_(docId, tituloArquivo) {
  var base = "https://docs.google.com/document/d/" + docId;
  return {
    documentId: docId,
    fileName: tituloArquivo,
    editUrl: base + "/edit",
    exportUrlDocx: base + "/export?format=docx",
    exportUrlPdf: base + "/export?format=pdf",
  };
}

function tituloArquivoMinuta_(propostaId) {
  return "Termo acordo " + propostaId.substring(0, 8);
}

function regenerarMinutaSolicitado_(corpo) {
  return corpo.regenerar === true || String(corpo.regenerar || "").toLowerCase() === "true";
}

function buscarCopiaMinutaExistente_(propostaId) {
  var titulo = tituloArquivoMinuta_(propostaId);
  var it = DriveApp.getFilesByName(titulo);
  var maisRecente = null;
  var atualizado = 0;
  while (it.hasNext()) {
    var f = it.next();
    if (f.isTrashed()) continue;
    if (f.getMimeType() !== MimeType.GOOGLE_DOCS) continue;
    var t = f.getLastUpdated().getTime();
    if (!maisRecente || t > atualizado) {
      maisRecente = f;
      atualizado = t;
    }
  }
  return maisRecente;
}

function respostaExportacaoMinuta_(docId, tituloArquivo, reutilizado) {
  var urls = urlsExportacaoDocumento_(docId, tituloArquivo);
  return {
    ok: true,
    build: SCRIPT_BUILD_MINUTA_,
    reutilizado: Boolean(reutilizado),
    documentId: urls.documentId,
    fileName: urls.fileName,
    editUrl: urls.editUrl,
    exportUrlDocx: urls.exportUrlDocx,
    exportUrlPdf: urls.exportUrlPdf,
  };
}

/** Preenche cópia do modelo e devolve links de exportação nativos do Google Docs (download no navegador). */
function prepararMinutaPropostaExport_(propostaId, googleDocumentId, corpo) {
  var tituloArquivo = tituloArquivoMinuta_(propostaId);
  if (!regenerarMinutaSolicitado_(corpo)) {
    var existente = buscarCopiaMinutaExistente_(propostaId);
    if (existente) {
      existente.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      return respostaExportacaoMinuta_(existente.getId(), tituloArquivo, true);
    }
  }
  var criado = criarCopiaPreenchidaMinuta_(propostaId, googleDocumentId, corpo);
  criado.copia.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return respostaExportacaoMinuta_(criado.docId, tituloArquivo, false);
}

function gerarArquivoMinutaProposta_(propostaId, googleDocumentId, corpo, formato) {
  var criado = criarCopiaPreenchidaMinuta_(propostaId, googleDocumentId, corpo);
  try {
    var arquivo = DriveApp.getFileById(criado.docId);
    if (formato === "pdf") {
      return arquivo.getAs(MimeType.PDF).setName(criado.tituloArquivo + ".pdf");
    }
    return arquivo.getAs(MIME_DOCX_MINUTA_).setName(criado.tituloArquivo + ".docx");
  } finally {
    criado.copia.setTrashed(true);
  }
}

/** @deprecated use gerarArquivoMinutaProposta_ */
function gerarPdfMinutaProposta_(propostaId, googleDocumentId, corpo) {
  return gerarArquivoMinutaProposta_(propostaId, googleDocumentId, corpo, "pdf");
}

function preencherDocumentoComPayload_(docId, payload) {
  var doc = DocumentApp.openById(docId);
  var substituicoes = aplicarSubstituicoesNoDocumento_(payload.variaveis, doc);
  doc.saveAndClose();
  substituicoes += aplicarSubstituicoesViaDocsApi_(docId, payload.variaveis);
  doc = DocumentApp.openById(docId);
  var anexoInserido = false;
  if (payload.anexoComposicaoDebitos) {
    var anexo = inserirAnexoComposicaoDebitosNoDoc_(payload.anexoComposicaoDebitos, doc);
    doc = anexo.doc;
    anexoInserido = anexo.inserido;
  }
  doc.saveAndClose();
  return { substituicoes: substituicoes, anexoInserido: anexoInserido };
}

/** Textos fixos de exemplo do modelo → marcadores (itens a/b e entrada). */
function paresExemploParaMarcadoresPagamento_() {
  return [
    ["005.625.515-22", "[ADVOGADO_CPF]"],
    ["07/12/2026", "[VENCIMENTO_BOLETO_HONORARIOS]"],
    ["16 (dezesseis)", "[QTD_PARCELAS] ([QTD_PARCELAS_EXTENSO])"],
    ["Mais 16 (dezesseis) parcelas", "Mais [QTD_PARCELAS] ([QTD_PARCELAS_EXTENSO]) parcelas"],
    ["R$141,65", "[VALOR_PARCELA]"],
    ["R$ 141,65", "[VALOR_PARCELA]"],
    ["cento e quarenta e um reais e sessenta e cinco centavos", "[VALOR_PARCELA_EXTENSO]"],
    ["R$453,29", "[VALOR_ENTRADA]"],
    ["R$ 453,29", "[VALOR_ENTRADA]"],
    ["quatrocentos e cinquenta e três reais e vinte e nove centavos", "[VALOR_ENTRADA_EXTENSO]"],
    ["dia 20", "dia [DIA_VENCIMENTO_PARCELAS]"],
    ["todo o dia 20", "todo o dia [DIA_VENCIMENTO_PARCELAS]"],
  ];
}

/** Variantes de busca (R$, espaço, nbsp) para o replaceAllText da Docs API. */
function buscasAlternativasTextoMoeda_(literal) {
  var lista = [literal];
  if (!literal || literal.indexOf("R$") !== 0) return lista;
  var resto = literal.replace(/^R\$[\s\u00a0]*/, "");
  if (resto === literal) return lista;
  lista.push("R$" + resto);
  lista.push("R$ " + resto);
  lista.push("R$\u00a0" + resto);
  var unicos = {};
  var saida = [];
  for (var i = 0; i < lista.length; i++) {
    if (!unicos[lista[i]]) {
      unicos[lista[i]] = true;
      saida.push(lista[i]);
    }
  }
  return saida;
}

function replaceAllTextDocs_(docId, busca, substituicao, matchCase) {
  if (!docId || !busca || substituicao == null) return 0;
  try {
    var resp = Docs.Documents.batchUpdate(
      {
        requests: [
          {
            replaceAllText: {
              containsText: {
                text: String(busca),
                matchCase: matchCase === true,
              },
              replaceText: String(substituicao),
            },
          },
        ],
      },
      docId,
    );
    var reply = resp.replies && resp.replies[0] && resp.replies[0].replaceAllText;
    return reply && reply.occurrencesChanged ? reply.occurrencesChanged : 0;
  } catch (err) {
    Logger.log(
      "replaceAllText: " + busca + " → " + (err && err.message ? err.message : err),
    );
    return 0;
  }
}

function substituirTodasVariantesDocs_(docId, busca, substituicao, matchCase) {
  var variantes = buscasAlternativasTextoMoeda_(busca);
  var total = 0;
  for (var i = 0; i < variantes.length; i++) {
    total += replaceAllTextDocs_(docId, variantes[i], substituicao, matchCase);
  }
  return total;
}

/** Marcadores [CHAVE] e exemplos fixos — Docs API (texto em negrito / vários runs). */
function aplicarSubstituicoesViaDocsApi_(docId, variaveis) {
  if (!docId || !variaveis) return 0;
  var total = 0;
  var chaves = Object.keys(variaveis).sort();
  for (var i = 0; i < chaves.length; i++) {
    var chave = chaves[i];
    if (chave === "ANEXO_COMPOSICAO_DEBITOS") continue;
    var valor = valorPreenchimentoVariavel_(variaveis, chave);
    if (!valor) continue;
    total += replaceAllTextDocs_(docId, "[" + chave + "]", valor, true);
  }
  total += aplicarSubstituicoesLiteraisExemploViaDocsApi_(docId, variaveis);
  return total;
}

function aplicarSubstituicoesLiteraisExemploViaDocsApi_(docId, variaveis) {
  var pares = paresExemploParaMarcadoresPagamento_();
  var mapaChave = {
    "[ADVOGADO_CPF]": "ADVOGADO_CPF",
    "[VENCIMENTO_BOLETO_HONORARIOS]": "VENCIMENTO_BOLETO_HONORARIOS",
    "[VALOR_PARCELA]": "VALOR_PARCELA",
    "[VALOR_PARCELA_EXTENSO]": "VALOR_PARCELA_EXTENSO",
    "[VALOR_ENTRADA]": "VALOR_ENTRADA",
    "[VALOR_ENTRADA_EXTENSO]": "VALOR_ENTRADA_EXTENSO",
    "[DIA_VENCIMENTO_PARCELAS]": "DIA_VENCIMENTO_PARCELAS",
  };
  var total = 0;
  for (var i = 0; i < pares.length; i++) {
    var exemplo = pares[i][0];
    var marcador = pares[i][1];
    if (marcador.indexOf("[QTD_PARCELAS]") >= 0) continue;
    var chave = mapaChave[marcador];
    var valor = chave ? valorPreenchimentoVariavel_(variaveis, chave) : "";
    if (!valor) continue;
    total += substituirTodasVariantesDocs_(docId, exemplo, valor, false);
  }
  var qtd = valorPreenchimentoVariavel_(variaveis, "QTD_PARCELAS");
  var qtdEx = valorPreenchimentoVariavel_(variaveis, "QTD_PARCELAS_EXTENSO");
  if (qtd && qtdEx) {
    total += replaceAllTextDocs_(docId, "16 (dezesseis)", qtd + " (" + qtdEx + ")", false);
    total += replaceAllTextDocs_(
      docId,
      "Mais 16 (dezesseis) parcelas",
      "Mais " + qtd + " (" + qtdEx + ") parcelas",
      false,
    );
  }
  return total;
}

function aplicarMarcadoresPagamentoViaDocsApi_(docId) {
  var pares = paresExemploParaMarcadoresPagamento_();
  var total = 0;
  for (var i = 0; i < pares.length; i++) {
    total += substituirTodasVariantesDocs_(docId, pares[i][0], pares[i][1], false);
  }
  return total;
}

/**
 * Padrão monetário pt-BR para DocumentApp.replaceText (RE2 — sem lookahead e sem \\u).
 * Valores com milhar: R$ 2.719,69; sem: R$453,29.
 */
var REGEX_MOEDA_MODELO_ = "R\\$[\\s\u00a0]?[0-9]{1,3}(?:\\.[0-9]{3})*,[0-9]{2}";

/**
 * Troca qualquer valor nas cláusulas (a)/(b), mesmo com negrito ou texto antigo de outro caso.
 * Roda depois dos literais e da Docs API.
 */
function aplicarSubstituicoesClausulaPagamentoRegex_(variaveis, doc) {
  if (!doc) return 0;
  var secoes = secoesSubstituicaoDocumento_(doc);
  var total = 0;

  var entrada = valorPreenchimentoVariavel_(variaveis, "VALOR_ENTRADA");
  var entradaEx = valorPreenchimentoVariavel_(variaveis, "VALOR_ENTRADA_EXTENSO");
  var vencHon = valorPreenchimentoVariavel_(variaveis, "VENCIMENTO_BOLETO_HONORARIOS");
  var cpf = valorPreenchimentoVariavel_(variaveis, "ADVOGADO_CPF");
  var qtd = valorPreenchimentoVariavel_(variaveis, "QTD_PARCELAS");
  var qtdEx = valorPreenchimentoVariavel_(variaveis, "QTD_PARCELAS_EXTENSO");
  var parcela = valorPreenchimentoVariavel_(variaveis, "VALOR_PARCELA");
  var parcelaEx = valorPreenchimentoVariavel_(variaveis, "VALOR_PARCELA_EXTENSO");
  var dia = valorPreenchimentoVariavel_(variaveis, "DIA_VENCIMENTO_PARCELAS");

  for (var s = 0; s < secoes.length; s++) {
    var sec = secoes[s];
    if (entrada && entradaEx) {
      total += substituirRegexNaSecao_(
        sec,
        "A importância de " +
          REGEX_MOEDA_MODELO_ +
          "\\s*\\([^)]+\\)\\s*como entrada",
        "A importância de " + escaparSubstituicaoReplaceText_(entrada) + " (" + entradaEx + ") como entrada",
      );
    }
    if (cpf) {
      total += substituirRegexNaSecao_(
        sec,
        "inscrito no CPF sob o n[º°oO\\.\\s]*[\\d.\\-]+",
        "inscrito no CPF sob o nº " + cpf,
      );
    }
    if (vencHon) {
      total += substituirRegexNaSecao_(
        sec,
        "(honorários advocatícios,[\\s\\S]{0,1200}?vencimento para o dia )\\d{2}/\\d{2}/\\d{4}",
        "$1" + vencHon,
      );
      total += substituirRegexNaSecao_(
        sec,
        "(vencimento para o dia )\\d{2}/\\d{2}/\\d{4}\\.",
        "$1" + vencHon + ".",
      );
    }
    if (qtd && qtdEx && parcela && parcelaEx) {
      total += substituirRegexNaSecao_(
        sec,
        "Mais \\d+ \\([^)]+\\) parcelas de " +
          REGEX_MOEDA_MODELO_ +
          " \\([^)]+\\) cada",
        "Mais " +
          qtd +
          " (" +
          qtdEx +
          ") parcelas de " +
          escaparSubstituicaoReplaceText_(parcela) +
          " (" +
          parcelaEx +
          ") cada",
      );
    }
    if (dia) {
      total += substituirRegexNaSecao_(
        sec,
        "todo o dia \\d{1,2} dos meses subsequentes",
        "todo o dia " + dia + " dos meses subsequentes",
      );
    }
  }
  return total;
}

/**
 * Lê o parágrafo inteiro (vários runs/negrito) e reaplica o texto — último recurso nas cláusulas (a)/(b).
 */
function aplicarSubstituicoesClausulaPagamentoPorParagrafo_(variaveis, doc) {
  if (!doc) return 0;
  var entrada = valorPreenchimentoVariavel_(variaveis, "VALOR_ENTRADA");
  var entradaEx = valorPreenchimentoVariavel_(variaveis, "VALOR_ENTRADA_EXTENSO");
  var vencHon = valorPreenchimentoVariavel_(variaveis, "VENCIMENTO_BOLETO_HONORARIOS");
  var cpf = valorPreenchimentoVariavel_(variaveis, "ADVOGADO_CPF");
  var qtd = valorPreenchimentoVariavel_(variaveis, "QTD_PARCELAS");
  var qtdEx = valorPreenchimentoVariavel_(variaveis, "QTD_PARCELAS_EXTENSO");
  var parcela = valorPreenchimentoVariavel_(variaveis, "VALOR_PARCELA");
  var parcelaEx = valorPreenchimentoVariavel_(variaveis, "VALOR_PARCELA_EXTENSO");
  var dia = valorPreenchimentoVariavel_(variaveis, "DIA_VENCIMENTO_PARCELAS");

  var reMoeda = /R\$[\s\u00a0]?(?:\d{1,3}(?:\.\d{3})*|\d+),\d{2}/;
  var reEntrada = new RegExp(
    "A importância de " + reMoeda.source + "\\s*\\([^)]+\\)\\s*como entrada",
    "i",
  );
  var reMaisParcelas = new RegExp(
    "Mais \\d+ \\([^)]+\\) parcelas de " + reMoeda.source + " \\([^)]+\\) cada",
    "i",
  );
  var reCpf = /inscrito no CPF sob o n[º°oO.\s]*[\d.\-]+/i;
  var reVenc = /vencimento para o dia \d{2}\/\d{2}\/\d{4}/i;
  var reDia = /todo o dia \d{1,2} dos meses subsequentes/i;

  var secoes = secoesSubstituicaoDocumento_(doc);
  var total = 0;
  for (var s = 0; s < secoes.length; s++) {
    var paragrafos = secoes[s].getParagraphs();
    for (var p = 0; p < paragrafos.length; p++) {
      var par = paragrafos[p];
      var texto = par.getText();
      if (!texto) continue;
      var novo = texto;
      if (entrada && entradaEx && /como entrada.*honorários advocatícios/i.test(texto)) {
        novo = novo.replace(reEntrada, "A importância de " + entrada + " (" + entradaEx + ") como entrada");
        if (cpf) novo = novo.replace(reCpf, "inscrito no CPF sob o nº " + cpf);
        if (vencHon) novo = novo.replace(reVenc, "vencimento para o dia " + vencHon);
      }
      if (qtd && qtdEx && parcela && parcelaEx && /Mais \d+ .*parcelas de/i.test(texto)) {
        novo = novo.replace(
          reMaisParcelas,
          "Mais " + qtd + " (" + qtdEx + ") parcelas de " + parcela + " (" + parcelaEx + ") cada",
        );
        if (dia) novo = novo.replace(reDia, "todo o dia " + dia + " dos meses subsequentes");
      }
      if (novo !== texto) {
        par.setText(novo);
        total++;
      }
    }
  }
  return total;
}

/** Valor da API ignorando placeholder “—”. */
function valorPreenchimentoVariavel_(variaveis, chave) {
  var v = variaveis[chave] != null ? String(variaveis[chave]) : "";
  v = v.replace(/\u2014/g, "—").trim();
  if (!v || v === "—") return "";
  return v;
}

/**
 * Se o modelo ainda tiver os exemplos (sem marcadores), substitui pelos dados da proposta.
 */
function aplicarSubstituicoesLiteraisExemplo_(variaveis, doc) {
  var pares = paresExemploParaMarcadoresPagamento_();
  var mapaChave = {
    "[ADVOGADO_CPF]": "ADVOGADO_CPF",
    "[VENCIMENTO_BOLETO_HONORARIOS]": "VENCIMENTO_BOLETO_HONORARIOS",
    "[VALOR_PARCELA]": "VALOR_PARCELA",
    "[VALOR_PARCELA_EXTENSO]": "VALOR_PARCELA_EXTENSO",
    "[VALOR_ENTRADA]": "VALOR_ENTRADA",
    "[VALOR_ENTRADA_EXTENSO]": "VALOR_ENTRADA_EXTENSO",
    "[DIA_VENCIMENTO_PARCELAS]": "DIA_VENCIMENTO_PARCELAS",
  };
  var secoes = secoesSubstituicaoDocumento_(doc);
  var total = 0;
  for (var s = 0; s < secoes.length; s++) {
    for (var i = 0; i < pares.length; i++) {
      var exemplo = pares[i][0];
      var marcador = pares[i][1];
      if (marcador.indexOf("[QTD_PARCELAS]") >= 0) continue;
      var chave = mapaChave[marcador];
      var valor = chave ? valorPreenchimentoVariavel_(variaveis, chave) : "";
      if (!valor) continue;
      total += substituirTextoLiteralNaSecao_(secoes[s], exemplo, valor);
    }
  }
  var qtd = valorPreenchimentoVariavel_(variaveis, "QTD_PARCELAS");
  var qtdEx = valorPreenchimentoVariavel_(variaveis, "QTD_PARCELAS_EXTENSO");
  if (qtd && qtdEx) {
    for (var s2 = 0; s2 < secoes.length; s2++) {
      total += substituirTextoLiteralNaSecao_(secoes[s2], "16 (dezesseis)", qtd + " (" + qtdEx + ")");
      total += substituirTextoLiteralNaSecao_(
        secoes[s2],
        "Mais 16 (dezesseis) parcelas",
        "Mais " + qtd + " (" + qtdEx + ") parcelas",
      );
    }
  }
  return total;
}

function secoesSubstituicaoDocumento_(doc) {
  var secoes = [doc.getBody()];
  var header = doc.getHeader();
  var footer = doc.getFooter();
  if (header) secoes.push(header);
  if (footer) secoes.push(footer);
  return secoes;
}

/** Troca exemplos fixos por marcadores no documento que estiver aberto no editor. */
function colocarMarcadoresPagamentoNoDocumentoAtivo() {
  var ui = DocumentApp.getUi();
  var docId = DocumentApp.getActiveDocument().getId();
  DocumentApp.openById(docId).saveAndClose();
  var total = aplicarMarcadoresPagamentoViaDocsApi_(docId);
  ui.alert(
    "Marcadores nos itens (a) e (b)",
    "Substituições de exemplo → marcador: " +
      total +
      "\n\nSe ainda aparecer valor fixo, o texto pode não ser o do modelo de exemplo — edite manualmente ou use «Templateizar modelo padrão».\nBuild: " +
      SCRIPT_BUILD_MINUTA_,
    ui.ButtonSet.OK,
  );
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
  total += aplicarSubstituicoesLiteraisExemplo_(variaveis, doc);
  total += aplicarSubstituicoesClausulaPagamentoRegex_(variaveis, doc);
  total += aplicarSubstituicoesClausulaPagamentoPorParagrafo_(variaveis, doc);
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
];
var COR_CABECALHO_TABELA_ = "#ffffff";
/** Faixa alternada nas linhas de dados (não no cabeçalho nem no Total). */
var COR_LINHA_ZEBRA_ANEXO_ = "#edf1f4";
var COR_RODAPE_TOTAL_ANEXO_ = "#ffffff";
var COR_BORDA_LINHA_ANEXO_ = "#e4e6e8";
var FONTE_TABELA_ANEXO_ = "Arial";
var TAMANHO_FONTE_TABELA_ANEXO_PT_ = 7.5;
/** Docs costuma não desenhar menos que ~0,75 pt; mantém linha fina visível. */
var LARGURA_BORDA_HORIZONTAL_ANEXO_PT_ = 0.75;
/** Modelo do escritório: sem grade; só o traço horizontal entre as linhas. */
var LARGURA_BORDA_TABELA_ANEXO_PT_ = 0;
/** Lançamento mais largo; números e dias mais estreitos. */
var LARGURAS_COLUNAS_ANEXO_ = [44, 42, 36, 72, 48, 44, 44, 48, 48, 52];
var INDICE_COLUNAS_MOEDA_ANEXO_ = 4;
/** Coluna Total em negrito, como no relatório. */
var INDICE_COLUNA_DESTAQUE_ANEXO_ = 9;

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
  var comTitulo = comTituloAnexoNaMatriz_(linhasTabela);
  doc.saveAndClose();
  aplicarMesclagemAnexoComposicaoViaApi_(docId, numLinhas, numColunas, comTitulo);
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
  var titulo = String(anexo.tituloUnidade || "").trim();
  if (titulo) {
    var linhaTitulo = [titulo];
    for (var t = 1; t < COLUNAS_ANEXO_.length; t++) linhaTitulo.push("");
    matriz.push(linhaTitulo);
  }
  matriz.push(COLUNAS_ANEXO_.slice());
  for (var i = 0; i < linhas.length; i++) {
    var l = linhas[i];
    matriz.push([
      textoCampoAnexo_(l, ["vencimento", "venc"]),
      textoCampoAnexo_(l, ["comp", "mesRef", "competencia"]),
      textoCampoAnexo_(l, ["cod", "codigo"]),
      textoCampoAnexo_(l, ["descricao", "lancamento"]),
      textoCampoAnexo_(l, ["valor"]),
      textoCampoAnexo_(l, ["juros"]),
      textoCampoAnexo_(l, ["multa"]),
      textoCampoAnexo_(l, ["atualiz", "correcao", "atualizacao"]),
      textoCampoAnexo_(l, ["honor", "honorarios"]),
      textoCampoAnexo_(l, ["total", "procRec"]),
    ]);
  }
  matriz.push([
    "Total",
    "",
    "",
    "",
    textoCampoAnexo_(totais, ["valor"]),
    textoCampoAnexo_(totais, ["juros"]),
    textoCampoAnexo_(totais, ["multa"]),
    textoCampoAnexo_(totais, ["atualiz", "correcao"]),
    textoCampoAnexo_(totais, ["honor", "honorarios"]),
    textoCampoAnexo_(totais, ["total", "procRec"]),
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

function aplicarMesclagemAnexoComposicaoViaApi_(docId, numLinhas, numColunas, comTitulo) {
  var indiceTabela = obterIndiceUltimaTabelaNoCorpo_(docId);
  if (indiceTabela == null || numLinhas < 2) return;
  var pedidos = [];
  if (comTitulo) {
    pedidos.push({
      mergeTableCells: {
        tableRange: {
          tableCellLocation: {
            tableStartLocation: { index: indiceTabela },
            rowIndex: 0,
            columnIndex: 0,
          },
          rowSpan: 1,
          columnSpan: numColunas,
        },
      },
    });
  }
  pedidos.push({
    mergeTableCells: {
      tableRange: {
        tableCellLocation: {
          tableStartLocation: { index: indiceTabela },
          rowIndex: numLinhas - 1,
          columnIndex: 0,
        },
        rowSpan: 1,
        columnSpan: 4,
      },
    },
  });
  Docs.Documents.batchUpdate({ requests: pedidos }, docId);
}

function primeiraCelulaEhCabecalhoColunasAnexo_(texto) {
  var t = String(texto || "")
    .replace(/\u00a0/g, " ")
    .trim();
  return t === COLUNAS_ANEXO_[0] || t.indexOf(COLUNAS_ANEXO_[0]) === 0;
}

function indiceLinhaCabecalhoColunasAnexoDocumentApp_(tabela) {
  var n = tabela.getNumRows();
  for (var r = 0; r < n; r++) {
    try {
      if (primeiraCelulaEhCabecalhoColunasAnexo_(tabela.getRow(r).getCell(0).getText())) return r;
    } catch (e) {}
  }
  return 0;
}

function indiceLinhaCabecalhoColunasAnexoApi_(linhas) {
  for (var r = 0; r < linhas.length; r++) {
    if (primeiraCelulaEhCabecalhoColunasAnexo_(textoPrimeiraCelulaLinhaTabelaApi_(linhas[r]))) return r;
  }
  return 0;
}

/** Há linha de unidade só se a 1ª linha da matriz não for o cabeçalho de colunas. */
function comTituloAnexoNaMatriz_(matriz) {
  if (!matriz || !matriz.length) return false;
  return !primeiraCelulaEhCabecalhoColunasAnexo_(matriz[0][0]);
}

function textoPrimeiraCelulaLinhaTabelaApi_(linha) {
  var celulas = (linha && linha.tableCells) || [];
  if (!celulas.length) return "";
  var texto = "";
  var conteudo = celulas[0].content || [];
  for (var i = 0; i < conteudo.length; i++) {
    var bloco = conteudo[i];
    if (!bloco.paragraph) continue;
    var elementos = bloco.paragraph.elements || [];
    for (var j = 0; j < elementos.length; j++) {
      if (elementos[j].textRun && elementos[j].textRun.content) {
        texto += elementos[j].textRun.content;
      }
    }
  }
  return texto;
}

/** 1ª, 3ª, 5ª… linhas de débito com faixa #edf1f4. */
function linhaDadosComFaixaAnexo_(indiceLinhaDado) {
  return indiceLinhaDado % 2 === 0;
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

  var idxCab = indiceLinhaCabecalhoColunasAnexoDocumentApp_(tabela);
  var idxDado = idxCab + 1;

  for (var rt = 0; rt < idxCab; rt++) {
    var linhaTitulo = tabela.getRow(rt);
    for (var ct = 0; ct < numColunas; ct++) {
      var cellTitulo = linhaTitulo.getCell(ct);
      cellTitulo.setBackgroundColor(COR_CABECALHO_TABELA_);
      negritoCelula_(cellTitulo, true);
      estiloFonteCelula_(cellTitulo);
      alinharParagrafoCelula_(cellTitulo, DocumentApp.HorizontalAlignment.CENTER);
    }
  }

  var linhaCabecalho = tabela.getRow(idxCab);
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

  for (var r = idxDado; r < numLinhas - 1; r++) {
    var linha = tabela.getRow(r);
    var zebra = linhaDadosComFaixaAnexo_(r - idxDado);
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
}

function bordaOcultaAnexo_() {
  return {
    color: { color: { rgbColor: rgbAnexo_("#ffffff") } },
    width: { magnitude: 0, unit: "PT" },
    dashStyle: "SOLID",
  };
}

/** Borda vertical 0 pt em toda a tabela (um request — evita conflito border_left/right entre células vizinhas). */
function aplicarBordasVerticaisZeroAnexoViaApi_(docId) {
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
  var bordaVerticalZero = {
    dashStyle: "SOLID",
    width: { magnitude: 0, unit: "PT" },
    color: { color: { rgbColor: rgbAnexo_("#ffffff") } },
  };
  Docs.Documents.batchUpdate(
    {
      requests: [
        {
          updateTableCellStyle: {
            tableStartLocation: { index: tabela.startIndex },
            tableCellStyle: {
              borderLeft: bordaVerticalZero,
              borderRight: bordaVerticalZero,
            },
            fields: "borderLeft,borderRight",
          },
        },
      ],
    },
    docId
  );
}

function bordaInferiorAnexo_() {
  return {
    color: { color: { rgbColor: rgbAnexo_(COR_BORDA_LINHA_ANEXO_) } },
    width: { magnitude: LARGURA_BORDA_HORIZONTAL_ANEXO_PT_, unit: "PT" },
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
  var idxCab = indiceLinhaCabecalhoColunasAnexoApi_(linhas);
  var idxDado = idxCab + 1;
  var pedidos = [];
  for (var r = 0; r < linhas.length; r++) {
    var titulo = r < idxCab;
    var cabecalho = r === idxCab;
    var total = r === linhas.length - 1;
    var indiceDado = r - idxDado;
    var zebra =
      !titulo && !cabecalho && !total && indiceDado >= 0 && linhaDadosComFaixaAnexo_(indiceDado);
    var fundo =
      titulo || cabecalho || total ? COR_CABECALHO_TABELA_ : zebra ? COR_LINHA_ZEBRA_ANEXO_ : "#ffffff";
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
            borderTop: bordaOcultaAnexo_(),
            borderBottom: bordaInferiorAnexo_(),
            paddingTop: { magnitude: 1, unit: "PT" },
            paddingBottom: { magnitude: 1, unit: "PT" },
            paddingLeft: { magnitude: 2, unit: "PT" },
            paddingRight: { magnitude: 2, unit: "PT" },
            contentAlignment: "MIDDLE",
          },
          fields:
            "backgroundColor,borderTop,borderBottom,paddingTop,paddingBottom,paddingLeft,paddingRight,contentAlignment",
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
              bold: titulo || cabecalho || total || c === INDICE_COLUNA_DESTAQUE_ANEXO_,
              fontSize: { magnitude: TAMANHO_FONTE_TABELA_ANEXO_PT_, unit: "PT" },
              weightedFontFamily: {
                fontFamily: FONTE_TABELA_ANEXO_,
                weight:
                  titulo || cabecalho || total || c === INDICE_COLUNA_DESTAQUE_ANEXO_ ? 700 : 400,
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
  aplicarBordasVerticaisZeroAnexoViaApi_(docId);
}

/** Recria a tabela de exemplo no Google Docs com o layout atual do Anexo I. */
function atualizarAnexoModeloDocs() {
  var docId = DOC_MODELO_MINUTA_ID_;
  removerTabelasViaDocsApi_(docId);
  var doc = DocumentApp.openById(docId);
  inserirMarcadorAnexoSeFaltar_(doc.getBody());
  doc.saveAndClose();
  testarTabelaAnexoComposicao();
  try {
    DocumentApp.getUi().alert("Tabela do Anexo I atualizada.\nBuild: " + SCRIPT_BUILD_MINUTA_);
  } catch (e) {
    Logger.log("Tabela do Anexo I atualizada. Build " + SCRIPT_BUILD_MINUTA_);
  }
}

/** Gera a tabela de exemplo no modelo para conferir o visual. Sem diálogo. */
function testarTabelaAnexoComposicao() {
  var anexo = {
    tituloUnidade: "132 - Exemplo",
    linhas: [
      {
        vencimento: "10/06/26",
        comp: "06/2026",
        cod: "",
        descricao: "Cotas do Mês",
        valor: "310,00",
        juros: "16,29",
        multa: "5,30",
        atualiz: "0,00",
        honor: "0,00",
        total: "331,59",
      },
      {
        vencimento: "10/06/26",
        comp: "06/2026",
        cod: "",
        descricao: "Água",
        valor: "68,58",
        juros: "0,00",
        multa: "0,00",
        atualiz: "0,00",
        honor: "0,00",
        total: "68,58",
      },
    ],
    totais: {
      valor: "378,58",
      juros: "16,29",
      multa: "5,30",
      atualiz: "0,00",
      honor: "0,00",
      total: "400,17",
    },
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

function templateizarModeloTermoComAlerta() {
  var ui = DocumentApp.getUi();
  var ok = ui.alert(
    "Templateizar modelo padrão",
    "Isso altera o documento modelo no Drive (ID " +
      MODELO_TERMO_DOC_ID_ +
      "), trocando dados de exemplo por marcadores [CREDOR_NOME], [VALOR_ENTRADA], etc.\n\nContinuar?",
    ui.ButtonSet.YES_NO,
  );
  if (ok !== ui.Button.YES) return;
  templateizarModeloTermo();
  ui.alert(
    "Modelo templateizado",
    "Revise o documento no Drive. Depois reimplante o aplicativo da Web (Nova versão) se ainda não sincronizou o Code.gs.\nBuild: " +
      SCRIPT_BUILD_MINUTA_,
    ui.ButtonSet.OK,
  );
}

/** Execute uma vez: troca dados de exemplo do modelo pelos marcadores do sistema. */
function templateizarModeloTermo() {
  var resultado = templateizarModeloTermoPorId_(MODELO_TERMO_DOC_ID_);
  Logger.log("Substituições: " + resultado.substituicoes);
  return resultado;
}

function templateizarModeloTermoPorId_(docId) {
  var removidasApi = removerTabelasViaDocsApi_(docId);
  Logger.log("Tabelas removidas via API: " + removidasApi);

  var doc = DocumentApp.openById(docId);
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
    ["Feira de Santana-BA, 7 de dezembro de 2026", "[DATA_ATUAL]"],
    ["junho de 2026 a setembro de 2026", "[PERIODO_DEBITOS]"],
    ["junho/2026 a setembro/2026", "[PERIODO_DEBITOS]"],
    ["132 - Taina Barbosa do Nascimento", ""],
    ["Anexo I-Composição do débito", "Anexo I - Composição do débito"],
  ];
  pares = pares.concat(paresExemploParaMarcadoresPagamento_());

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
  total += aplicarMarcadoresPagamentoViaDocsApi_(docId);
  return {
    ok: true,
    acao: "templateizarModelo",
    docId: docId,
    substituicoes: total,
    tabelasRemovidasApi: removidasApi,
    trechoEntrada: trechoModeloContemMarcador_(docId, "VALOR_ENTRADA"),
    build: SCRIPT_BUILD_MINUTA_,
  };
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
  try {
    secao.replaceText(pattern, substituicao);
    return 1;
  } catch (err) {
    Logger.log(
      "substituirRegexNaSecao_: " + pattern + " — " + (err && err.message ? err.message : err),
    );
    return 0;
  }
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
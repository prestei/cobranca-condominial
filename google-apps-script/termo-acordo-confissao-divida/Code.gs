/**
 * Termo de acordo e confissão da dívida
 * Projeto vinculado ao Google Docs do escritório.
 *
 * Configuração (Propriedades do script):
 * - COBRANCA_API_URL — base do sistema (ex.: https://danieljorgeadv.com)
 * - COBRANCA_MINUTA_TOKEN — mesmo valor de MINUTA_GOOGLE_SCRIPT_TOKEN no servidor
 *
 * No editor: Serviços > Google Docs API (ativar).
 * Para «Gerar e baixar» no sistema: implantar como aplicativo da Web (doPost). A URL `/exec` deve
 * coincidir com MINUTA_GOOGLE_SCRIPT_WEB_APP_URL_PADRAO em src/server/services/minutas/modelo.ts.
 */

var MENU_TITULO_ = "Termo de acordo e confissão da dívida";
/** Identificador da lógica do anexo (mesclagem DocumentApp, sem batchUpdate de borda). */
var SCRIPT_BUILD_MINUTA_ = "pdf-cifrao-replace-escaped-2026-12-28";
var DOC_MODELO_MINUTA_ID_ = "1WGNvfWvoK_hcJEnBDirHDbEXhEzzBS55fADYC8kNANE";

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
  if (modo === "importardocx" || String(corpo.contentBase64 || "").trim()) {
    var importado = importarDocxCorrigidoParaExport_(propostaId, corpo);
    return ContentService.createTextOutput(JSON.stringify(importado)).setMimeType(ContentService.MimeType.JSON);
  }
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
    var msg = mensagemErroDocsApi_(err);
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
      busca: params.busca,
      limite: params.limite,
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
        acoes: ["marcadoresPagamento", "templateizarModelo", "listarModelosGoogleDocs", "exportarModeloDocx"],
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
  if (acao === "ping") {
    return { ok: true, acao: "ping", build: SCRIPT_BUILD_MINUTA_ };
  }
  if (acao === "listarModelosGoogleDocs") {
    return listarModelosGoogleDocsRemoto_(corpo);
  }
  if (acao === "exportarModeloDocx") {
    return exportarModeloDocxRemoto_(corpo);
  }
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

/** Lista Google Docs da conta do escritório (modelos de minuta no Drive). */
function exportarModeloDocxRemoto_(corpo) {
  var docId = String(corpo.googleDocumentId || MODELO_TERMO_DOC_ID_ || DOC_MODELO_MINUTA_ID_).trim();
  if (!docId) {
    throw new Error("Informe googleDocumentId.");
  }
  var file = DriveApp.getFileById(docId);
  var blob = file.getAs(MIME_DOCX_MINUTA_);
  return {
    ok: true,
    acao: "exportarModeloDocx",
    contentBase64: Utilities.base64Encode(blob.getBytes()),
    fileName: file.getName() + ".docx",
    mimeType: MIME_DOCX_MINUTA_,
    build: SCRIPT_BUILD_MINUTA_,
  };
}

function listarModelosGoogleDocsRemoto_(corpo) {
  var limite = Number(corpo.limite);
  if (isNaN(limite) || limite < 1) limite = 100;
  if (limite > 200) limite = 200;
  var busca = String(corpo.busca || "")
    .trim()
    .toLowerCase();
  var vistos = {};
  var documentos = [];
  var queries = [
    "mimeType='application/vnd.google-apps.document' and trashed=false and title contains 'minuta'",
    "mimeType='application/vnd.google-apps.document' and trashed=false and sharedWithMe=true and title contains 'minuta'",
  ];
  for (var q = 0; q < queries.length && documentos.length < limite; q++) {
    var it = DriveApp.searchFiles(queries[q]);
    while (it.hasNext() && documentos.length < limite) {
      var f = it.next();
      var titulo = f.getName();
      var id = f.getId();
      if (vistos[id]) continue;
      if (!tituloEhModeloMinutaListavel_(titulo)) continue;
      if (nomePareceCopiaMinutaGerada_(titulo)) continue;
      if (busca && titulo.toLowerCase().indexOf(busca) < 0) continue;
      vistos[id] = true;
      documentos.push({
        id: id,
        titulo: titulo,
        editUrl: urlsExportacaoDocumento_(id, titulo).editUrl,
        atualizadoEm: f.getLastUpdated().toISOString(),
      });
    }
  }
  documentos.sort(function (a, b) {
    var ta = a.atualizadoEm || "";
    var tb = b.atualizadoEm || "";
    if (tb !== ta) return tb < ta ? -1 : 1;
    return a.titulo.localeCompare(b.titulo, "pt-BR");
  });
  return {
    ok: true,
    acao: "listarModelosGoogleDocs",
    documentos: documentos,
    build: SCRIPT_BUILD_MINUTA_,
  };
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

function anexoSomenteNoServidorMinuta_(corpo) {
  if (corpo && corpo.anexoSomenteNoServidor === true) return true;
  return false;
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
  var tituloArquivo = tituloArquivoMinuta_(propostaId, corpo);
  var copia = DriveApp.getFileById(templateId).makeCopy(tituloArquivo);
  var docId = copia.getId();
  var preenchido = preencherDocumentoComPayload_(docId, payload);
  if (!preenchido.substituicoes) {
    copia.setTrashed(true);
    throw new Error(
      "O modelo do Google Docs não tem marcadores para preenchimento (ex.: [CREDOR_NOME], [UNIDADE]). Substitua os dados fixos pelos marcadores listados no cadastro de Minutas.",
    );
  }
  return {
    copia: copia,
    docId: docId,
    tituloArquivo: tituloArquivo,
    metaAnexo: preenchido.metaAnexo || null,
  };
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

function tituloEhModeloMinutaListavel_(titulo) {
  return /^minuta/i.test(String(titulo || "").trim());
}

function nomePareceCopiaMinutaGerada_(titulo) {
  var t = String(titulo || "");
  return /^termo-acordo_/i.test(t) || /^Termo acordo /i.test(t);
}

function segmentoNomeArquivoMinuta_(valor) {
  var t = String(valor || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (!t) return "sem-nome";
  return t.length > 50 ? t.substring(0, 50) : t;
}

function montarTituloArquivoMinutaDeVariaveis_(variaveis, dataIso) {
  if (!variaveis) return "";
  var condominio = segmentoNomeArquivoMinuta_(variaveis.CREDOR_NOME);
  var unidade = segmentoNomeArquivoMinuta_(variaveis.UNIDADE);
  var data = String(dataIso || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) {
    data = Utilities.formatDate(new Date(), "GMT-03:00", "yyyy-MM-dd");
  }
  return "termo-acordo_" + condominio + "_" + unidade + "_" + data;
}

function tituloArquivoMinuta_(propostaId, corpo) {
  if (corpo && corpo.tituloArquivo) {
    var informado = String(corpo.tituloArquivo).trim();
    if (informado) return informado;
  }
  var variaveis = corpo && corpo.variaveis ? corpo.variaveis : null;
  if (variaveis) {
    var dataIso = corpo.dataArquivoIso || "";
    var montado = montarTituloArquivoMinutaDeVariaveis_(variaveis, dataIso);
    if (montado) return montado;
  }
  return "termo-acordo_proposta_" + String(propostaId || "").trim();
}

function regenerarMinutaSolicitado_(corpo) {
  return corpo.regenerar === true || String(corpo.regenerar || "").toLowerCase() === "true";
}

function buscarCopiaMinutaExistente_(propostaId, corpo) {
  var titulo = tituloArquivoMinuta_(propostaId, corpo);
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

function respostaExportacaoMinuta_(docId, tituloArquivo, reutilizado, metaAnexo) {
  var urls = urlsExportacaoDocumento_(docId, tituloArquivo);
  var resposta = {
    ok: true,
    build: SCRIPT_BUILD_MINUTA_,
    reutilizado: Boolean(reutilizado),
    documentId: urls.documentId,
    fileName: urls.fileName,
    editUrl: urls.editUrl,
    exportUrlDocx: urls.exportUrlDocx,
    exportUrlPdf: urls.exportUrlPdf,
  };
  if (metaAnexo) {
    resposta.linhasAnexoPayload = metaAnexo.linhasPayload;
    resposta.linhasAnexoInseridas = metaAnexo.linhasInseridas;
    resposta.anexoInserido = metaAnexo.inserido;
  }
  return resposta;
}

/** Atualiza [CHAVE] e recompõe o Anexo I (todas as linhas vinculadas) em cópia já gerada. */
function atualizarVariaveisDocumentoMinuta_(docId, corpo) {
  var payload = montarPayloadPreenchimento_(corpo);
  var doc = DocumentApp.openById(docId);
  var substituicoes = aplicarSubstituicoesNoDocumento_(payload.variaveis, doc);
  substituicoes += preencherNomesBlocoAssinatura_(doc, payload.variaveis);
  doc.saveAndClose();
  substituicoes += aplicarSubstituicoesViaDocsApi_(docId, payload.variaveis);
  doc = DocumentApp.openById(docId);
  substituicoes += preencherNomesBlocoAssinatura_(doc, payload.variaveis);
  if (payload.anexoComposicaoDebitos) {
    var anexoAtualizado = inserirAnexoComposicaoDebitosNoDoc_(payload.anexoComposicaoDebitos, doc);
    doc = anexoAtualizado.doc;
  }
  normalizarMoedaExibidaNoDocumento_(doc);
  corrigirArtefatoCapturaVencimentoDocumento_(doc, payload.variaveis);
  aplicarNormalizacaoAdvogadoItemADocumento_(doc, payload.variaveis);
  aplicarNegritoValoresClausulaPagamento_(doc);
  normalizarFraseVencimentoHonorariosDocumento_(doc, payload.variaveis);
  doc.saveAndClose();
  return substituicoes;
}

/** Preenche cópia do modelo e devolve links de exportação nativos do Google Docs (download no navegador). */
/**
 * Converte o DOCX já preenchido no servidor em PDF.
 * Não reabre o modelo do Google Docs e não roda replaceText (isso gerava R$$, $128/12 e nome duplicado).
 * Corpo: contentBase64 — DOCX binário em base64.
 */
function importarDocxCorrigidoParaExport_(propostaId, corpo) {
  var b64 = String(corpo.contentBase64 || "").trim();
  if (!b64) {
    throw new Error("Informe contentBase64 do DOCX corrigido.");
  }
  var tituloArquivo = tituloArquivoMinuta_(propostaId, corpo);
  var bytes = Utilities.base64Decode(b64);
  var blob = Utilities.newBlob(bytes, MIME_DOCX_MINUTA_, tituloArquivo + ".docx");
  var metaAnexo = {
    linhasPayload: corpo.linhasAnexoEsperadas || 0,
    linhasInseridas: corpo.linhasAnexoEsperadas || 0,
    inserido: true,
  };
  var pdfBlob = converterDocxNativoParaPdf_(blob, tituloArquivo);
  if (pdfBlob) {
    var pdfBytes = pdfBlob.getBytes();
    var pdfB64 = Utilities.base64Encode(pdfBytes);
    var resposta = {
      ok: true,
      build: SCRIPT_BUILD_MINUTA_,
      reutilizado: false,
      fileName: tituloArquivo + ".pdf",
      pdfBase64: pdfB64,
      contentBase64: pdfB64,
      mimeType: MimeType.PDF,
      formato: "pdf",
    };
    resposta.linhasAnexoPayload = metaAnexo.linhasPayload;
    resposta.linhasAnexoInseridas = metaAnexo.linhasInseridas;
    resposta.anexoInserido = metaAnexo.inserido;
    return resposta;
  }
  var arquivo = inserirDocxComoGoogleDocs_(blob, tituloArquivo);
  var fileId = arquivo && (arquivo.id || arquivo.fileId);
  if (!fileId) {
    throw new Error(
      "Ative o serviço avançado Drive API no projeto do Apps Script (v2) para exportar PDF com anexo corrigido.",
    );
  }
  var file = DriveApp.getFileById(fileId);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return respostaExportacaoMinuta_(fileId, tituloArquivo, false, metaAnexo);
}

/** PDF a partir do DOCX nativo (sem virar Google Doc — o Docs reinterpreta $ e duplica runs). */
function converterDocxNativoParaPdf_(blob, tituloArquivo) {
  var docxFile = null;
  try {
    docxFile = DriveApp.createFile(blob);
    var pdf = docxFile.getAs(MimeType.PDF);
    if (!pdf || typeof pdf.getBytes !== "function") return null;
    var bytesPdf = pdf.getBytes();
    if (!bytesPdf || bytesPdf.length < 100) return null;
    return pdf.setName(String(tituloArquivo || "termo") + ".pdf");
  } catch (err) {
    Logger.log("converterDocxNativoParaPdf_: " + (err && err.message ? err.message : err));
    return null;
  } finally {
    if (docxFile) {
      try {
        docxFile.setTrashed(true);
      } catch (ignore) {}
    }
  }
}

/** Drive API v2 (`insert`) ou v3 (`create`) — converte o DOCX corrigido em Google Doc. */
function inserirDocxComoGoogleDocs_(blob, tituloArquivo) {
  if (typeof Drive === "undefined" || !Drive.Files) {
    throw new Error(
      "Ative o serviço avançado Drive API no projeto do Apps Script (v2) para exportar PDF com anexo corrigido.",
    );
  }
  var arquivo = null;
  var ultimoErro = "";
  if (typeof Drive.Files.insert === "function") {
    try {
      arquivo = Drive.Files.insert(
        { title: tituloArquivo, mimeType: MimeType.GOOGLE_DOCS },
        blob,
        { convert: true },
      );
    } catch (errV2) {
      ultimoErro = errV2 && errV2.message ? errV2.message : String(errV2);
      arquivo = null;
    }
  }
  if ((!arquivo || !(arquivo.id || arquivo.fileId)) && typeof Drive.Files.create === "function") {
    try {
      arquivo = Drive.Files.create({ name: tituloArquivo, mimeType: MimeType.GOOGLE_DOCS }, blob);
    } catch (errV3) {
      ultimoErro = errV3 && errV3.message ? errV3.message : String(errV3);
      arquivo = null;
    }
  }
  if (!arquivo || !(arquivo.id || arquivo.fileId)) {
    throw new Error(
      (ultimoErro ? ultimoErro + " " : "") +
        "Ative o serviço avançado Drive API no projeto do Apps Script (v2) para exportar PDF com anexo corrigido.",
    );
  }
  return arquivo;
}

function prepararMinutaPropostaExport_(propostaId, googleDocumentId, corpo) {
  definirContextoTamanhoFonteTabelaAnexo_("pdf");
  var tituloArquivo = tituloArquivoMinuta_(propostaId, corpo);
  var qtdLinhasAnexo = (corpo.anexoComposicaoDebitos && corpo.anexoComposicaoDebitos.linhas && corpo.anexoComposicaoDebitos.linhas.length) || 0;
  var forcarCopiaNova = regenerarMinutaSolicitado_(corpo) || qtdLinhasAnexo > 0;
  if (!forcarCopiaNova) {
    var existente = buscarCopiaMinutaExistente_(propostaId, corpo);
    if (existente) {
      var docIdExistente = existente.getId();
      atualizarVariaveisDocumentoMinuta_(docIdExistente, corpo);
      if (existente.getName() !== tituloArquivo) existente.setName(tituloArquivo);
      existente.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      return respostaExportacaoMinuta_(docIdExistente, tituloArquivo, true, metaAnexoFromCorpo_(corpo));
    }
  }
  var criado = criarCopiaPreenchidaMinuta_(propostaId, googleDocumentId, corpo);
  criado.copia.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return respostaExportacaoMinuta_(
    criado.docId,
    tituloArquivo,
    false,
    criado.metaAnexo || metaAnexoFromCorpo_(corpo),
  );
}

function metaAnexoFromCorpo_(corpo) {
  var linhas = (corpo.anexoComposicaoDebitos && corpo.anexoComposicaoDebitos.linhas) || [];
  var somenteServidor = anexoSomenteNoServidorMinuta_(corpo);
  return {
    linhasPayload: linhas.length,
    linhasInseridas: somenteServidor ? 0 : linhas.length,
    inserido: !somenteServidor && linhas.length > 0,
  };
}

function gerarArquivoMinutaProposta_(propostaId, googleDocumentId, corpo, formato) {
  definirContextoTamanhoFonteTabelaAnexo_(formato);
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
  substituicoes += preencherNomesBlocoAssinatura_(doc, payload.variaveis);
  doc.saveAndClose();
  substituicoes += aplicarSubstituicoesViaDocsApi_(docId, payload.variaveis);
  doc = DocumentApp.openById(docId);
  substituicoes += preencherNomesBlocoAssinatura_(doc, payload.variaveis);
  var anexoInserido = false;
  var metaAnexo = null;
  if (payload.anexoComposicaoDebitos) {
    var anexo = inserirAnexoComposicaoDebitosNoDoc_(payload.anexoComposicaoDebitos, doc);
    doc = anexo.doc;
    anexoInserido = anexo.inserido;
    metaAnexo = anexo.meta || null;
  }
  normalizarMoedaExibidaNoDocumento_(doc);
  corrigirArtefatoCapturaVencimentoDocumento_(doc, payload.variaveis);
  aplicarNormalizacaoAdvogadoItemADocumento_(doc, payload.variaveis);
  aplicarNegritoValoresClausulaPagamento_(doc);
  normalizarFraseVencimentoHonorariosDocumento_(doc, payload.variaveis);
  doc.saveAndClose();
  return { substituicoes: substituicoes, anexoInserido: anexoInserido, metaAnexo: metaAnexo };
}

/** Textos fixos de exemplo do modelo → marcadores (itens a/b e entrada). */
function paresExemploParaMarcadoresPagamento_() {
  return [
    [
      "DANIEL CÂMERA JORGE OAB-BA 23-242, brasileiro, inscrito no CPF sob o n° [ADVOGADO_CPF]",
      "[ADVOGADO_CPF]",
    ],
    [
      "DANIEL CÂMERA JORGE (OAB/BA 23.242) - CPF: 005.625.515-22",
      "[ADVOGADO_CPF]",
    ],
    ["005.625.515-22", "[ADVOGADO_CPF]"],
    ["07/12/2026", "[VENCIMENTO_BOLETO_HONORARIOS]"],
    ["16 (dezesseis)", "[QTD_PARCELAS] ([QTD_PARCELAS_EXTENSO])"],
    ["Mais 16 (dezesseis) parcelas", "Mais [QTD_PARCELAS] ([QTD_PARCELAS_EXTENSO]) parcelas"],
    ["R$141,65", "[VALOR_PARCELA]"],
    ["R$ 141,65", "[VALOR_PARCELA]"],
    ["R$$\u00a0217,21", "[VALOR_PARCELA]"],
    ["R$$ 217,21", "[VALOR_PARCELA]"],
    ["R$$217,21", "[VALOR_PARCELA]"],
    ["cento e quarenta e um reais e sessenta e cinco centavos", "[VALOR_PARCELA_EXTENSO]"],
    ["duzentos e dezessete reais e vinte e um centavos", "[VALOR_PARCELA_EXTENSO]"],
    ["R$453,29", "[VALOR_ENTRADA]"],
    ["R$ 453,29", "[VALOR_ENTRADA]"],
    ["R$$\u00a086,88", "[VALOR_ENTRADA]"],
    ["R$$ 86,88", "[VALOR_ENTRADA]"],
    ["R$$86,88", "[VALOR_ENTRADA]"],
    ["quatrocentos e cinquenta e três reais e vinte e nove centavos", "[VALOR_ENTRADA_EXTENSO]"],
    ["oitenta e seis reais e oitenta e oito centavos", "[VALOR_ENTRADA_EXTENSO]"],
    ["dia 20", "dia [DIA_VENCIMENTO_PARCELAS]"],
    ["todo o dia 20", "todo dia [DIA_VENCIMENTO_PARCELAS]"],
    ["todo dia 20", "todo dia [DIA_VENCIMENTO_PARCELAS]"],
    ["todo dia 14", "todo dia [DIA_VENCIMENTO_PARCELAS]"],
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

/** Máx. de replaceAllText por batchUpdate (evita Quota exceeded). */
var DOCS_API_REPLACE_BATCH_SIZE_ = 40;

function mensagemErroDocsApi_(err) {
  var msg = err && err.message ? String(err.message) : String(err || "");
  if (/quota exceeded/i.test(msg) || /Rate Limit/i.test(msg)) {
    return "Cota da API do Google Docs esgotada. Aguarde cerca de 1 minuto e tente baixar a minuta de novo.";
  }
  return msg || "Falha na API do Google Docs.";
}

function replaceAllTextRequest_(busca, substituicao, matchCase) {
  return {
    replaceAllText: {
      containsText: {
        text: String(busca),
        matchCase: matchCase === true,
      },
      replaceText: String(substituicao == null ? "" : substituicao),
    },
  };
}

/**
 * Envia vários replaceAllText em poucos batchUpdate (em vez de 1 chamada por marcador).
 * @return {number} ocorrências trocadas (aprox.)
 */
function batchReplaceAllTextDocs_(docId, pedidos) {
  if (!docId || !pedidos || !pedidos.length) return 0;
  var total = 0;
  for (var ini = 0; ini < pedidos.length; ini += DOCS_API_REPLACE_BATCH_SIZE_) {
    var fatia = pedidos.slice(ini, ini + DOCS_API_REPLACE_BATCH_SIZE_);
    var requests = [];
    for (var i = 0; i < fatia.length; i++) {
      var p = fatia[i];
      if (!p || !p.busca) continue;
      requests.push(replaceAllTextRequest_(p.busca, p.substituicao, p.matchCase));
    }
    if (!requests.length) continue;
    try {
      var resp = Docs.Documents.batchUpdate({ requests: requests }, docId);
      var replies = (resp && resp.replies) || [];
      for (var r = 0; r < replies.length; r++) {
        var reply = replies[r] && replies[r].replaceAllText;
        if (reply && reply.occurrencesChanged) total += reply.occurrencesChanged;
      }
    } catch (err) {
      Logger.log("batchReplaceAllTextDocs_: " + (err && err.message ? err.message : err));
      throw new Error(mensagemErroDocsApi_(err));
    }
  }
  return total;
}

function replaceAllTextDocs_(docId, busca, substituicao, matchCase) {
  if (!docId || !busca || substituicao == null) return 0;
  return batchReplaceAllTextDocs_(docId, [
    { busca: busca, substituicao: substituicao, matchCase: matchCase === true },
  ]);
}

function substituirTodasVariantesDocs_(docId, busca, substituicao, matchCase) {
  var variantes = buscasAlternativasTextoMoeda_(busca);
  var pedidos = [];
  for (var i = 0; i < variantes.length; i++) {
    pedidos.push({ busca: variantes[i], substituicao: substituicao, matchCase: matchCase === true });
  }
  return batchReplaceAllTextDocs_(docId, pedidos);
}

function textoCorpoDocumento_(docId) {
  try {
    return DocumentApp.openById(docId).getBody().getText() || "";
  } catch (err) {
    Logger.log("textoCorpoDocumento_: " + (err && err.message ? err.message : err));
    return "";
  }
}

/** Só usa Docs API nos marcadores/exemplos que o DocumentApp deixou no texto. */
function aplicarSubstituicoesViaDocsApi_(docId, variaveis) {
  if (!docId || !variaveis) return 0;
  var texto = textoCorpoDocumento_(docId);
  if (!texto) return 0;

  var pedidos = [];
  var chaves = Object.keys(variaveis).sort();
  for (var i = 0; i < chaves.length; i++) {
    var chave = chaves[i];
    if (chave === "ANEXO_COMPOSICAO_DEBITOS") continue;
    var marcador = "[" + chave + "]";
    if (texto.indexOf(marcador) < 0) continue;
    var valor = valorPreenchimentoVariavel_(variaveis, chave);
    if (!valor) continue;
    if (chave === "VENCIMENTO_BOLETO_HONORARIOS") {
      var fraseVencApi = fraseVencimentoBoletoHonorarios_(valor);
      if (fraseVencApi) {
        if (texto.indexOf("com $[VENCIMENTO_BOLETO_HONORARIOS]") >= 0) {
          pedidos.push({
            busca: "com $[VENCIMENTO_BOLETO_HONORARIOS]",
            substituicao: fraseVencApi,
            matchCase: true,
          });
        }
        if (texto.indexOf("com [VENCIMENTO_BOLETO_HONORARIOS]") >= 0) {
          pedidos.push({
            busca: "com [VENCIMENTO_BOLETO_HONORARIOS]",
            substituicao: fraseVencApi,
            matchCase: true,
          });
        }
        if (texto.indexOf("com vencimento para o dia [VENCIMENTO_BOLETO_HONORARIOS]") >= 0) {
          pedidos.push({
            busca: "com vencimento para o dia [VENCIMENTO_BOLETO_HONORARIOS]",
            substituicao: fraseVencApi,
            matchCase: true,
          });
        }
      }
    }
    pedidos.push({ busca: marcador, substituicao: valor, matchCase: true });
  }

  pedidos = pedidos.concat(pedidosLiteraisExemploAindaPresentes_(texto, variaveis));
  if (!pedidos.length) return 0;

  var total = batchReplaceAllTextDocs_(docId, pedidos);
  total += substituirMarcadoresRemanescentesLiteral_(docId, variaveis);
  return total;
}

/** Última passagem: marcadores que ainda restaram (negrito / runs quebrados). */
function substituirMarcadoresRemanescentesLiteral_(docId, variaveis) {
  var texto = textoCorpoDocumento_(docId);
  var pedidos = [];
  var chaves = Object.keys(variaveis).sort();
  for (var i = 0; i < chaves.length; i++) {
    var chave = chaves[i];
    if (chave === "ANEXO_COMPOSICAO_DEBITOS") continue;
    var marcador = "[" + chave + "]";
    if (texto.indexOf(marcador) < 0) continue;
    var valor = valorPreenchimentoVariavel_(variaveis, chave);
    if (!valor) continue;
    pedidos.push({ busca: marcador, substituicao: valor, matchCase: true });
    pedidos.push({ busca: marcador, substituicao: valor, matchCase: false });
  }
  return batchReplaceAllTextDocs_(docId, pedidos);
}

function pedidosLiteraisExemploAindaPresentes_(texto, variaveis) {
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
  var pedidos = [];
  for (var i = 0; i < pares.length; i++) {
    var exemplo = pares[i][0];
    var marcador = pares[i][1];
    if (marcador.indexOf("[QTD_PARCELAS]") >= 0) continue;
    var chave = mapaChave[marcador];
    var valor = chave ? valorPreenchimentoVariavel_(variaveis, chave) : "";
    if (chave === "ADVOGADO_CPF") valor = valorSubstituicaoLiteralAdvogado_(exemplo, valor);
    if (!valor) continue;
    var variantes = buscasAlternativasTextoMoeda_(exemplo);
    for (var v = 0; v < variantes.length; v++) {
      if (texto.indexOf(variantes[v]) < 0) continue;
      pedidos.push({ busca: variantes[v], substituicao: valor, matchCase: false });
    }
  }
  var qtd = valorPreenchimentoVariavel_(variaveis, "QTD_PARCELAS");
  var qtdEx = valorPreenchimentoVariavel_(variaveis, "QTD_PARCELAS_EXTENSO");
  if (qtd && qtdEx) {
    if (texto.indexOf("16 (dezesseis)") >= 0) {
      pedidos.push({
        busca: "16 (dezesseis)",
        substituicao: qtd + " (" + qtdEx + ")",
        matchCase: false,
      });
    }
    if (texto.indexOf("Mais 16 (dezesseis) parcelas") >= 0) {
      pedidos.push({
        busca: "Mais 16 (dezesseis) parcelas",
        substituicao: "Mais " + qtd + " (" + qtdEx + ") parcelas",
        matchCase: false,
      });
    }
  }
  return pedidos;
}

function aplicarMarcadoresPagamentoViaDocsApi_(docId) {
  var pares = paresExemploParaMarcadoresPagamento_();
  var pedidos = [];
  for (var i = 0; i < pares.length; i++) {
    var variantes = buscasAlternativasTextoMoeda_(pares[i][0]);
    for (var v = 0; v < variantes.length; v++) {
      pedidos.push({ busca: variantes[v], substituicao: pares[i][1], matchCase: false });
    }
  }
  return batchReplaceAllTextDocs_(docId, pedidos);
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
      var fraseEntrada = fraseValorMinuta_(entrada, entradaEx);
      total += substituirRegexNaSecao_(
        sec,
        "A importância de " + REGEX_MOEDA_MODELO_ + "\\s*\\([^)]+\\)\\s*como entrada",
        escaparSubstituicaoReplaceText_(fraseEntrada),
      );
    }
    if (cpf && !advogadoVariavelEhIdentificacaoCompleta_(cpf)) {
      total += substituirRegexNaSecao_(
        sec,
        "inscrito no CPF sob o n[º°oO\\.\\s]*[\\d.\\-]+",
        "inscrito no CPF sob o nº " + cpf,
      );
    }
    if (vencHon) {
      var fraseVencRegex = fraseVencimentoBoletoHonorarios_(vencHon);
      total += substituirRegexNaSecao_(
        sec,
        "vencimento para o dia \\d{2}/\\d{2}/\\d{4}",
        "vencimento para o dia " + escaparSubstituicaoReplaceText_(vencHon),
      );
      if (fraseVencRegex) {
        total += substituirRegexNaSecao_(
          sec,
          "com \\$1\\d{2}/\\d{2}/\\d{4}",
          escaparSubstituicaoReplaceText_(fraseVencRegex),
        );
        total += substituirRegexNaSecao_(
          sec,
          "com \\$\\d{2}/\\d{2}/\\d{4}",
          escaparSubstituicaoReplaceText_(fraseVencRegex),
        );
      }
    }
    if (qtd && qtdEx && parcela && parcelaEx) {
      var fraseParcela = fraseValorMinuta_(parcela, parcelaEx);
      total += substituirRegexNaSecao_(
        sec,
        "Mais \\d+ \\([^)]+\\) parcelas (?:no valor de |de )" +
          REGEX_MOEDA_MODELO_ +
          " \\([^)]+\\)(?: cada)?",
        "Mais " +
          qtd +
          " (" +
          qtdEx +
          ") parcelas " +
          escaparSubstituicaoReplaceText_(fraseParcela),
      );
    }
    if (dia) {
      var fraseDia = fraseTodoDiaMesesSubsequentes_(dia);
      if (fraseDia) {
        total += substituirRegexNaSecao_(sec, REGEX_TODO_DIA_MESES_SUBSEQUENTES_, fraseDia);
      }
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
  var reEntradaAntiga = new RegExp(
    "A importância de " + reMoeda.source + "\\s*\\([^)]+\\)\\s*como entrada",
    "i",
  );
  var reEntradaValor = new RegExp("no valor de " + reMoeda.source + "\\s*\\([^)]+\\)", "i");
  var reMaisParcelas = new RegExp(
    "Mais \\d+ \\([^)]+\\) parcelas (?:no valor de |de )" + reMoeda.source + " \\([^)]+\\)(?: cada)?",
    "i",
  );
  var reCpf = /inscrito no CPF sob o n[º°oO.\s]*[\d.\-]+/i;
  var reVenc = /vencimento para o dia \d{2}\/\d{2}\/\d{4}/i;
  var reDia = /todo\s+o?\s+dia \d{1,2} dos meses subsequentes/i;

  var secoes = secoesSubstituicaoDocumento_(doc);
  var total = 0;
  for (var s = 0; s < secoes.length; s++) {
    var paragrafos = secoes[s].getParagraphs();
    for (var p = 0; p < paragrafos.length; p++) {
      var par = paragrafos[p];
      var texto = par.getText();
      if (!texto) continue;
      var novo = texto;
      if (entrada && entradaEx && /como entrada.*honorários advocatícios|no valor de[\s\S]*honorários advocatícios/i.test(texto)) {
        var fraseEntradaPar = fraseValorMinuta_(entrada, entradaEx);
        novo = novo.replace(reEntradaAntiga, fraseEntradaPar);
        novo = novo.replace(reEntradaValor, fraseEntradaPar);
        if (cpf && !advogadoVariavelEhIdentificacaoCompleta_(cpf)) {
          novo = novo.replace(reCpf, "inscrito no CPF sob o nº " + cpf);
        }
        if (vencHon) {
          novo = novo.replace(reVenc, "vencimento para o dia " + vencHon);
          novo = normalizarComVencimentoHonorariosNoParagrafo_(novo, vencHon);
        }
        if (cpf) novo = normalizarAdvogadoItemA_(novo, cpf);
      }
      if (
        qtd === "1" &&
        parcela &&
        parcelaEx &&
        /CONDOM[IÍ]NIO CREDOR/i.test(texto) &&
        !/honorários advocatícios/i.test(texto) &&
        /Mais\s+1\b/i.test(texto)
      ) {
        var primeiroVencAvista = valorPreenchimentoVariavel_(variaveis, "PRIMEIRO_VENCIMENTO");
        if (!primeiroVencAvista) {
          var vencHonAvista = valorPreenchimentoVariavel_(variaveis, "VENCIMENTO_BOLETO_HONORARIOS");
          if (vencHonAvista) {
            primeiroVencAvista = String(vencHonAvista)
              .replace(/^com\s+vencimento\s+para\s+o\s+dia\s+/i, "")
              .trim();
          }
        }
        if (primeiroVencAvista) {
          var exParAvista = extensoMinutaComPonto_(parcelaEx).replace(/\.$/, "");
          var fraseItemBAvista =
            "A importância de " +
            moedaMinutaCanonico_(parcela) +
            " (" +
            exParAvista +
            "), para o CONDOMÍNIO CREDOR, a ser recebida por meio de boleto bancário, com vencimento para o dia " +
            primeiroVencAvista +
            ".";
          var prefItemB = (texto.match(/^(\s*[bB]\)\s*)/) || [])[1] || "";
          novo = prefItemB + fraseItemBAvista;
        }
      } else if (qtd && qtdEx && parcela && parcelaEx && /Mais \d+ .*parcelas (?:no valor de |de )/i.test(texto)) {
        novo = novo.replace(
          reMaisParcelas,
          "Mais " + qtd + " (" + qtdEx + ") parcelas " + fraseValorMinuta_(parcela, parcelaEx),
        );
        if (dia) novo = novo.replace(reDia, fraseTodoDiaMesesSubsequentes_(dia));
      }
      if (novo !== texto) {
        par.setText(novo);
        aplicarNegritoMoedasNoParagrafo_(par);
        total++;
      }
    }
  }

  var vencHonFinal = valorPreenchimentoVariavel_(variaveis, "VENCIMENTO_BOLETO_HONORARIOS");
  if (vencHonFinal) {
    for (var s2 = 0; s2 < secoes.length; s2++) {
      var pars2 = secoes[s2].getParagraphs();
      for (var p2 = 0; p2 < pars2.length; p2++) {
        var par2 = pars2[p2];
        var texto2 = par2.getText();
        if (!texto2 || !/honorários advocatícios/i.test(texto2)) continue;
        var novo2 = normalizarComVencimentoHonorariosNoParagrafo_(texto2, vencHonFinal);
        if (novo2 !== texto2) {
          par2.setText(novo2);
          aplicarNegritoMoedasNoParagrafo_(par2);
          total++;
        }
      }
    }
  }
  return total;
}

/** Valor da API ignorando placeholder “—”. */
function chaveVariavelMoedaMinuta_(chave) {
  return (
    chave === "VALOR_ENTRADA" ||
    chave === "VALOR_PARCELA" ||
    chave === "VALOR_NEGOCIADO" ||
    chave === "VALOR_DIVIDA_ORIGINAL"
  );
}

/** CPF isolado (legado) vs identificação completa com OAB (texto fixo do sistema). */
function advogadoVariavelEhIdentificacaoCompleta_(texto) {
  var t = String(texto || "").trim();
  return t.indexOf("OAB") >= 0 || t.indexOf("CPF:") >= 0;
}

function cpfFormatadoDeIdentificacaoAdvogado_(texto) {
  var m = String(texto || "").match(/(\d{3}\.\d{3}\.\d{3}-\d{2})/);
  return m ? m[1] : "";
}

/**
 * Evita trocar 005.625.515-22 pelo texto completo (repetição «… - CPF: …» em cascata).
 */
function valorSubstituicaoLiteralAdvogado_(exemplo, valorAdv) {
  if (!valorAdv) return "";
  if (!advogadoVariavelEhIdentificacaoCompleta_(valorAdv)) return valorAdv;
  if (exemplo === "005.625.515-22" || /^[\d.\-]+$/.test(String(exemplo || "").trim())) {
    return cpfFormatadoDeIdentificacaoAdvogado_(valorAdv) || exemplo;
  }
  return valorAdv;
}

/** Modelo legado: um único bloco «para o advogado … identificação». */
function normalizarAdvogadoItemA_(texto, identificacao) {
  if (!identificacao || !advogadoVariavelEhIdentificacaoCompleta_(identificacao)) return texto;
  if (!/honorários advocatícios/i.test(texto) || !/para o advogado/i.test(texto)) return texto;
  return texto.replace(
    /para o advogado\s+[\s\S]*?(?=,\s*a ser recebido)/i,
    "para o advogado " + identificacao,
  );
}

function aplicarNormalizacaoAdvogadoItemADocumento_(doc, variaveis) {
  if (!doc || !variaveis) return 0;
  var id = valorPreenchimentoVariavel_(variaveis, "ADVOGADO_CPF");
  if (!advogadoVariavelEhIdentificacaoCompleta_(id)) return 0;
  var secoes = secoesSubstituicaoDocumento_(doc);
  var total = 0;
  for (var s = 0; s < secoes.length; s++) {
    var pars = secoes[s].getParagraphs ? secoes[s].getParagraphs() : [];
    for (var p = 0; p < pars.length; p++) {
      var texto = pars[p].getText();
      if (!texto) continue;
      var novo = normalizarAdvogadoItemA_(texto, id);
      if (novo !== texto) {
        pars[p].setText(novo);
        total++;
      }
    }
  }
  return total;
}

function valorPreenchimentoVariavel_(variaveis, chave) {
  var v = variaveis[chave] != null ? String(variaveis[chave]) : "";
  v = v.replace(/\u2014/g, "—").trim();
  if (!v || v === "—" || v === "-") return "";
  if (chaveVariavelMoedaMinuta_(chave)) return moedaMinutaCanonico_(v);
  return v;
}

/**
 * Assinatura: o modelo costuma ter «-» no lugar do nome (acima ou abaixo do rótulo)
 * em vez de [DEVEDOR_NOME] / [CREDOR_NOME]. Body.getParagraphs() inclui células de tabela.
 */
function preencherNomesBlocoAssinatura_(doc, variaveis) {
  if (!doc || !variaveis) return 0;
  var total = 0;
  var pares = [
    {
      rotulos: rotulosAssinaturaDevedorMinuta_(),
      chave: "DEVEDOR_NOME",
      marcador: "[DEVEDOR_NOME]",
    },
    {
      rotulos: ["CONDOMÍNIO CREDOR", "CONDOMINIO CREDOR"],
      chave: "CREDOR_NOME",
      marcador: "[CREDOR_NOME]",
    },
  ];
  var secoes = secoesSubstituicaoDocumento_(doc);
  for (var s = 0; s < secoes.length; s++) {
    for (var p = 0; p < pares.length; p++) {
      var valor = valorPreenchimentoVariavel_(variaveis, pares[p].chave);
      if (!valor) continue;
      total += preencherNomeJuntoAoRotuloAssinatura_(secoes[s], pares[p].rotulos, valor, pares[p].marcador);
    }
  }
  return total;
}

function textoParagrafoNormalizado_(texto) {
  return String(texto || "")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleUpperCase("pt-BR");
}

function paragrafoEhPlaceholderNomeAssinatura_(texto) {
  var t = String(texto || "")
    .replace(/\u00a0/g, " ")
    .trim();
  if (!t) return true;
  if (t === "-" || t === "—" || t === "–" || t === "." || t === "–") return true;
  if (t === "[DEVEDOR_NOME]" || t === "[CREDOR_NOME]") return true;
  if (/^[\-—–.\s]+$/.test(t)) return true;
  if (/^_+$/.test(t)) return false; // linha de assinatura, não nome
  return false;
}

function paragrafoEhLinhaAssinatura_(texto) {
  var t = String(texto || "")
    .replace(/\u00a0/g, " ")
    .trim();
  return t.length >= 3 && /^_+$/.test(t);
}

function paragrafoEhRotuloAssinatura_(texto, rotulos) {
  var normalizado = textoParagrafoNormalizado_(texto);
  if (!normalizado) return false;
  for (var i = 0; i < rotulos.length; i++) {
    var alvo = textoParagrafoNormalizado_(rotulos[i]);
    if (normalizado === alvo) return true;
    // Rótulo + placeholder no mesmo parágrafo: «CONDÔMINA DEVEDORA -»
    if (normalizado.indexOf(alvo) === 0 && normalizado.length <= alvo.length + 8) return true;
  }
  return false;
}

function paragrafoEhOutroRotuloAssinatura_(texto) {
  var n = textoParagrafoNormalizado_(texto);
  return (
    n.indexOf("TESTEMUNHA") >= 0 ||
    n.indexOf("DEVEDOR") >= 0 && (n.indexOf("CONDÔMIN") >= 0 || n.indexOf("CONDOMIN") >= 0) ||
    n.indexOf("CONDOMÍNIO CREDOR") >= 0 ||
    n.indexOf("CONDOMINIO CREDOR") >= 0
  );
}

function aplicarNomeEmParagrafoAssinatura_(paragrafo, valor, marcador) {
  var texto = String(paragrafo.getText() || "");
  var trim = texto.replace(/\u00a0/g, " ").trim();
  if (paragrafoEhOutroRotuloAssinatura_(texto) && !paragrafoEhPlaceholderNomeAssinatura_(texto) && texto.indexOf(marcador) < 0 && !/[\-—–]/.test(texto)) {
    return false;
  }
  if (paragrafoEhPlaceholderNomeAssinatura_(texto) || trim === marcador) {
    paragrafo.setText(valor);
    return true;
  }
  if (texto.indexOf(marcador) >= 0) {
    paragrafo.setText(texto.split(marcador).join(valor));
    return true;
  }
  // «CONDÔMINA DEVEDORA -» no mesmo parágrafo → rótulo + nome
  if (/[\-—–]/.test(texto) && paragrafoEhRotuloAssinatura_(texto, rotulosAssinaturaDevedorMinuta_().concat(["CONDOMÍNIO CREDOR", "CONDOMINIO CREDOR"]))) {
    var limpo = texto
      .replace(/\s*[\-—–]\s*/g, " ")
      .replace(/\[DEVEDOR_NOME\]/g, "")
      .replace(/\[CREDOR_NOME\]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    paragrafo.setText(limpo + "\n" + valor);
    return true;
  }
  if (
    trim.length > 0 &&
    trim.length <= 120 &&
    !paragrafoEhLinhaAssinatura_(texto) &&
    !paragrafoEhOutroRotuloAssinatura_(texto)
  ) {
    if (textoParagrafoNormalizado_(texto) !== textoParagrafoNormalizado_(valor)) {
      paragrafo.setText(valor);
      return true;
    }
  }
  return false;
}

function preencherNomeJuntoAoRotuloAssinatura_(secao, rotulos, valor, marcador) {
  if (!secao || !valor || typeof secao.getParagraphs !== "function") return 0;
  var pars = secao.getParagraphs();
  for (var i = 0; i < pars.length; i++) {
    var texto = pars[i].getText();
    if (!paragrafoEhRotuloAssinatura_(texto, rotulos)) continue;

    // 1) «RÓTULO -» ou marcador no mesmo parágrafo
    if (/[\-—–]|\[DEVEDOR_NOME\]|\[CREDOR_NOME\]/.test(String(texto || ""))) {
      if (aplicarNomeEmParagrafoAssinatura_(pars[i], valor, marcador)) return 1;
    }

    // 2) Parágrafo ABAIXO do rótulo (layout do PDF atual: rótulo depois «-»)
    for (var j = i + 1; j < Math.min(i + 4, pars.length); j++) {
      var abaixo = pars[j];
      var tAbaixo = abaixo.getText();
      if (paragrafoEhLinhaAssinatura_(tAbaixo)) continue;
      if (paragrafoEhOutroRotuloAssinatura_(tAbaixo) && !paragrafoEhPlaceholderNomeAssinatura_(tAbaixo)) {
        break;
      }
      if (aplicarNomeEmParagrafoAssinatura_(abaixo, valor, marcador)) return 1;
      if (!paragrafoEhPlaceholderNomeAssinatura_(tAbaixo) && String(tAbaixo || "").trim()) break;
    }

    // 3) Parágrafo ACIMA do rótulo (entre _____ e o papel)
    for (var k = i - 1; k >= Math.max(0, i - 3); k--) {
      var acima = pars[k];
      var tAcima = acima.getText();
      if (paragrafoEhLinhaAssinatura_(tAcima)) continue;
      if (paragrafoEhOutroRotuloAssinatura_(tAcima) && !paragrafoEhPlaceholderNomeAssinatura_(tAcima)) break;
      if (aplicarNomeEmParagrafoAssinatura_(acima, valor, marcador)) return 1;
      if (!paragrafoEhPlaceholderNomeAssinatura_(tAcima) && String(tAcima || "").trim()) break;
    }

    // 4) Inserir nome logo abaixo do rótulo
    try {
      var parent = pars[i].getParent();
      if (parent && typeof parent.insertParagraph === "function") {
        var idx = parent.getChildIndex(pars[i]);
        parent.insertParagraph(idx + 1, valor);
        return 1;
      }
    } catch (err) {
      Logger.log("inserir nome assinatura: " + (err && err.message ? err.message : err));
    }
  }
  return 0;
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
      if (chave === "ADVOGADO_CPF") valor = valorSubstituicaoLiteralAdvogado_(exemplo, valor);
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
    var valorBruto = valorPreenchimentoVariavel_(variaveis, chave);
    if (!valorBruto) {
      continue;
    }
    var valor = chaveVariavelMoedaMinuta_(chave)
      ? substituicaoMoedaReplaceText_(valorBruto)
      : escaparSubstituicaoReplaceText_(valorBruto);
    if (chave === "VENCIMENTO_BOLETO_HONORARIOS") {
      var fraseVenc = fraseVencimentoBoletoHonorarios_(valorBruto);
      var dataEsc = escaparSubstituicaoReplaceText_(valorBruto);
      if (fraseVenc) {
        total += substituirMarcadorNoDocumento_(
          doc,
          "com\\s*\\$\\s*\\[VENCIMENTO_BOLETO_HONORARIOS\\]",
          escaparSubstituicaoReplaceText_(fraseVenc),
        );
        total += substituirMarcadorNoDocumento_(
          doc,
          "com\\$\\[VENCIMENTO_BOLETO_HONORARIOS\\]",
          escaparSubstituicaoReplaceText_(fraseVenc),
        );
        total += substituirMarcadorNoDocumento_(
          doc,
          "com\\s+vencimento\\s+para\\s+o\\s+dia\\s*\\[VENCIMENTO_BOLETO_HONORARIOS\\]",
          escaparSubstituicaoReplaceText_(fraseVenc),
        );
        total += substituirMarcadorNoDocumento_(
          doc,
          "vencimento\\s+para\\s+o\\s+dia\\s*\\[VENCIMENTO_BOLETO_HONORARIOS\\]",
          escaparSubstituicaoReplaceText_("vencimento para o dia " + valorBruto),
        );
      }
      total += substituirMarcadorNoDocumento_(doc, "\\[VENCIMENTO_BOLETO_HONORARIOS\\]", dataEsc);
      if (fraseVenc) {
        total += substituirMarcadorNoDocumento_(
          doc,
          "com\\s*\\$\\s*" + escapeRegex_(valorBruto),
          escaparSubstituicaoReplaceText_(fraseVenc),
        );
      }
      continue;
    }
    var pattern = "\\[" + escapeRegex_(chave) + "\\]";
    total += substituirMarcadorNoDocumento_(doc, pattern, valor);
  }
  var comarcaForo = valorPreenchimentoVariavel_(variaveis, "COMARCA_FORO");
  if (comarcaForo) {
    total += substituirMarcadorNoDocumento_(
      doc,
      "Feira de Santana-\\s*BA",
      escaparSubstituicaoReplaceText_(comarcaForo),
    );
  }
  total += aplicarSubstituicoesLiteraisExemplo_(variaveis, doc);
  total += aplicarSubstituicoesClausulaPagamentoRegex_(variaveis, doc);
  total += aplicarSubstituicoesClausulaPagamentoPorParagrafo_(variaveis, doc);
  normalizarFraseVencimentoHonorariosDocumento_(doc, variaveis);
  total += aplicarNormalizacaoAdvogadoItemADocumento_(doc, variaveis);
  return total;
}

function escaparSubstituicaoReplaceText_(texto) {
  return String(texto).replace(/\$/g, "$$$$");
}

/** Padrão das cláusulas (a)/(b): R$1.151,56 (sem espaço entre R$ e o valor). */
function moedaMinutaCanonico_(valor) {
  var t = String(valor || "")
    .replace(/\u00a0/g, " ")
    .trim();
  if (!t) return "";
  t = t.replace(/^R\$\s*R\$/gi, "R$");
  t = t.replace(/^R\$\$/gi, "R$");
  if (/^R\$/i.test(t)) {
    return ("R$" + t.slice(2).replace(/^\s+/, "")).replace(/\s+/g, "").trim();
  }
  return t;
}

function extensoMinutaComPonto_(extenso) {
  var t = String(extenso || "").trim();
  if (!t) return "";
  return t.charAt(t.length - 1) === "." ? t : t + ".";
}

/** Igual ao item (b): no valor de R$ X.XXX,XX (extenso.) */
function fraseValorMinuta_(moeda, extenso) {
  var m = moedaMinutaCanonico_(moeda);
  var ex = extensoMinutaComPonto_(extenso);
  if (!m || !ex) return "";
  return "no valor de " + m + " (" + ex + ")";
}

/** Item (a): «com vencimento para o dia DD/MM/AAAA». */
function fraseVencimentoBoletoHonorarios_(data) {
  var d = String(data || "").trim();
  if (!d || d === "—") return "";
  return "com vencimento para o dia " + d;
}

/** Item (b): «com o vencimento para todo dia N dos meses subsequentes». */
function fraseTodoDiaMesesSubsequentes_(dia) {
  var d = String(dia || "").trim();
  if (!d) return "";
  return "todo dia " + d + " dos meses subsequentes";
}

var REGEX_TODO_DIA_MESES_SUBSEQUENTES_ = "todo\\s+o?\\s+dia \\d{1,2} dos meses subsequentes";

function substituicaoMoedaReplaceText_(valor) {
  return escaparSubstituicaoReplaceText_(moedaMinutaCanonico_(valor));
}

/** Evita que $1 + «28/12/…» vire captura $12 no replaceText. */
function sufixoAposGrupoReplaceText_(indiceGrupo, texto) {
  return "$" + indiceGrupo + "\u200b" + String(texto || "");
}

var REGEX_MOEDA_EXIBICAO_ = /R\$+[\s\u00a0]*(?:\d{1,3}(?:\.\d{3})*|\d+),\d{2}/g;

function normalizarMoedaExibidaNoDocumento_(doc) {
  if (!doc) return;
  var secoes = secoesSubstituicaoDocumento_(doc);
  for (var s = 0; s < secoes.length; s++) {
    var sec = secoes[s];
    if (typeof sec.replaceText !== "function") continue;
    sec.replaceText("R\\$\\$+[\\s\u00a0]*", escaparSubstituicaoReplaceText_("R$"));
    sec.replaceText("R\\$[\\s\u00a0]*R\\$", escaparSubstituicaoReplaceText_("R$"));
  }
}

/**
 * Corrige «com $27/12/…» no item (a).
 * Não usa replaceText com $1: no Google Docs o grupo de captura vira o texto literal «$1».
 */
function corrigirArtefatoCapturaVencimentoDocumento_(doc, variaveis) {
  if (!doc) return;
  var vencHon = variaveis
    ? valorPreenchimentoVariavel_(variaveis, "VENCIMENTO_BOLETO_HONORARIOS")
    : "";
  if (!vencHon) return;
  normalizarFraseVencimentoHonorariosDocumento_(doc, variaveis);
}

function normalizarComVencimentoHonorariosNoParagrafo_(texto, vencHon) {
  var frase = fraseVencimentoBoletoHonorarios_(vencHon);
  if (!frase) return texto;
  var t = String(texto || "");
  var data = String(vencHon || "").trim();
  // «$1» grudado na data: «com $127/12/2026» = «$1» + «27/12/2026».
  t = t.replace(/com\s*\$1\d{2}\/\d{2}\/\d{4}/gi, frase);
  t = t.replace(/vencimento\s+para\s+o\s+dia\s*\$1\d{2}\/\d{2}\/\d{4}/gi, "vencimento para o dia " + data);
  t = t.replace(/\$1\d{2}\/\d{2}\/\d{4}/g, data);
  t = t.replace(/vencimento\s+para\s+o\s+dia\s*\$1\b/gi, "vencimento para o dia " + data);
  t = t.replace(/com\s*\$1\b/gi, frase);
  t = t.replace(/com\s*\$\d{2}\/\d{2}\/\d{4}/gi, frase);
  t = t.replace(
    /(boleto bancário,\s*)com\s*(?:vencimento\s+para\s+o\s+dia\s*)?\$?\d{2}\/\d{2}\/\d{4}/gi,
    function (_todo, prefixo) {
      return prefixo + frase;
    },
  );
  if (data) {
    t = t.replace(
      new RegExp("com\\s+(?!" + escapeRegex_("vencimento para o dia ") + ")" + escapeRegex_(data), "gi"),
      frase,
    );
  }
  if (/honorários advocatícios/i.test(t) && /boleto bancário/i.test(t)) {
    t = t.replace(/(boleto bancário,\s*)com\s+[^.]*\.?/i, function (_todo, prefixo) {
      return prefixo + frase + ".";
    });
  }
  return t;
}

/** Reaplica a frase completa do vencimento do honorário no item (a). */
function normalizarFraseVencimentoHonorariosDocumento_(doc, variaveis) {
  if (!doc) return;
  var vencHon = valorPreenchimentoVariavel_(variaveis, "VENCIMENTO_BOLETO_HONORARIOS");
  if (!vencHon) return;
  var frase = fraseVencimentoBoletoHonorarios_(vencHon);
  if (!frase) return;
  var secoes = secoesSubstituicaoDocumento_(doc);
  for (var s = 0; s < secoes.length; s++) {
    var pars = secoes[s].getParagraphs ? secoes[s].getParagraphs() : [];
    for (var p = 0; p < pars.length; p++) {
      var texto = pars[p].getText();
      if (!texto || !/honorários advocatícios/i.test(texto)) continue;
      if (!/boleto bancário/i.test(texto) && !/com\s*\$/i.test(texto) && !/\$1/.test(texto)) continue;
      var novo = normalizarComVencimentoHonorariosNoParagrafo_(texto, vencHon);
      if (novo !== texto) {
        pars[p].setText(novo);
        aplicarNegritoMoedasNoParagrafo_(pars[p]);
      }
    }
  }
}

function aplicarNegritoValoresClausulaPagamento_(doc) {
  if (!doc) return;
  var secoes = secoesSubstituicaoDocumento_(doc);
  for (var s = 0; s < secoes.length; s++) {
    var pars = secoes[s].getParagraphs ? secoes[s].getParagraphs() : [];
    for (var p = 0; p < pars.length; p++) {
      var texto = pars[p].getText();
      if (!texto) continue;
      var itemEntrada =
        /como entrada[\s\S]*honorários advocatícios|no valor de[\s\S]*honorários advocatícios/i.test(texto);
      var itemParcelas = /Mais \d+[\s\S]*parcelas (?:no valor de |de )/i.test(texto);
      if (!itemEntrada && !itemParcelas) continue;
      aplicarNegritoMoedasNoParagrafo_(pars[p]);
    }
  }
}

function aplicarNegritoMoedasNoParagrafo_(par) {
  if (!par || typeof par.editAsText !== "function") return;
  var edit = par.editAsText();
  var texto = edit.getText();
  if (!texto) return;
  var re = new RegExp(REGEX_MOEDA_EXIBICAO_.source, "g");
  var m;
  while ((m = re.exec(texto)) !== null) {
    var trecho = m[0];
    var canon = moedaMinutaCanonico_(trecho);
    var start = m.index;
    var end = start + trecho.length - 1;
    if (canon !== trecho) {
      edit.deleteText(start, end);
      edit.insertText(start, canon);
      texto = edit.getText();
      end = start + canon.length - 1;
      re.lastIndex = start + canon.length;
    }
    if (end >= start) edit.setBold(start, end, true);
  }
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
/** Faixa da unidade/credor (primeira linha mesclada). */
var COR_FAIXA_TITULO_UNIDADE_ANEXO_ = "#e4e8eb";
var COR_TEXTO_CABECALHO_COLUNAS_ANEXO_ = "#5f6368";
/** Faixa alternada nas linhas de dados (não no cabeçalho nem no Total). */
var COR_LINHA_ZEBRA_ANEXO_ = "#edf1f4";
var COR_RODAPE_TOTAL_ANEXO_ = "#ffffff";
var COR_BORDA_LINHA_ANEXO_ = "#e4e6e8";
var FONTE_TABELA_ANEXO_ = "Arial";
var TAMANHO_FONTE_TABELA_ANEXO_DOCX_PT_ = 5;
var TAMANHO_FONTE_TABELA_ANEXO_PDF_PT_ = 5;
/** Definido em {@link definirContextoTamanhoFonteTabelaAnexo_} antes de montar o anexo. */
var tamanhoFonteTabelaAnexoContextoPt_ = TAMANHO_FONTE_TABELA_ANEXO_DOCX_PT_;

function definirContextoTamanhoFonteTabelaAnexo_(formato) {
  tamanhoFonteTabelaAnexoContextoPt_ =
    String(formato || "").toLowerCase() === "pdf"
      ? TAMANHO_FONTE_TABELA_ANEXO_PDF_PT_
      : TAMANHO_FONTE_TABELA_ANEXO_DOCX_PT_;
}

function tamanhoFonteTabelaAnexoPtAtivo_() {
  return tamanhoFonteTabelaAnexoContextoPt_;
}
/** Docs costuma não desenhar menos que ~0,75 pt; mantém linha fina visível. */
var LARGURA_BORDA_HORIZONTAL_ANEXO_PT_ = 0.75;
/** Modelo do escritório: sem grade; só o traço horizontal entre as linhas. */
var LARGURA_BORDA_TABELA_ANEXO_PT_ = 0;
/** Lançamento mais largo; números e dias mais estreitos. */
var LARGURAS_COLUNAS_ANEXO_ = [7, 7, 8, 24, 8, 8, 8, 8, 8, 9];
var INDICE_COLUNAS_MOEDA_ANEXO_ = 4;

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

function removerTabelaAnexoSePossivel_(tabela) {
  if (!tabela || !tabela.removeFromParent) return;
  try {
    tabela.removeFromParent();
  } catch (e) {}
}

function tabelaTemCabecalhoAnexo_(tabela) {
  try {
    var idxCab = indiceLinhaCabecalhoColunasAnexoDocumentApp_(tabela);
    return primeiraCelulaEhCabecalhoColunasAnexo_(tabela.getRow(idxCab).getCell(0).getText());
  } catch (e) {
    return false;
  }
}

/** Remove tabelas do Anexo I no intervalo até a CLÁUSULA 2ª (inclui modelo de exemplo e anexo antigo). */
function limparTabelasAnexoExistentes_(body, ponto) {
  if (ponto.marcador) {
    var el = ponto.marcador.getElement();
    var parent = el.getParent();
    while (parent) {
      if (parent.getType && parent.getType() === DocumentApp.ElementType.TABLE) {
        removerTabelaAnexoSePossivel_(parent.asTable());
        break;
      }
      if (parent.getType && parent.getType() === DocumentApp.ElementType.BODY_SECTION) break;
      parent = parent.getParent ? parent.getParent() : null;
    }
    removerMarcadorAnexoDoDocumento_(ponto.marcador);
  }
  removerTabelasAnexoAposParagrafo_(body, ponto.indiceParagrafo);
}

/** Primeira tabela do Anexo (Venc.…) logo após o título do anexo. */
function encontrarTabelaAnexoInserida_(body, indiceParagrafo) {
  for (var i = indiceParagrafo + 1; i < body.getNumChildren(); i++) {
    var child = body.getChild(i);
    if (child.getType() === DocumentApp.ElementType.TABLE) {
      var tabela = child.asTable();
      if (tabelaTemCabecalhoAnexo_(tabela)) return tabela;
    }
    if (child.getType() === DocumentApp.ElementType.PARAGRAPH) {
      var txt = child.asParagraph().getText().trim();
      if (/^CLÁUSULA\s+2/i.test(txt) || /^E,\s+por estarem/i.test(txt)) break;
    }
  }
  return null;
}

function contarLinhasDadosNaMatrizAnexo_(matriz) {
  if (!matriz || !matriz.length) return 0;
  var comTitulo = comTituloAnexoNaMatriz_(matriz);
  return Math.max(0, matriz.length - (comTitulo ? 1 : 0) - 2);
}

/** Sempre monta tabela nova com todas as linhas do payload (sem reaproveitar linhas de exemplo do modelo). */
function inserirAnexoComposicaoDebitosNoDoc_(anexo, doc) {
  var linhasPayload = (anexo && anexo.linhas) || [];
  var meta = {
    linhasPayload: linhasPayload.length,
    linhasInseridas: 0,
    inserido: false,
  };
  if (!anexo || linhasPayload.length === 0) return { doc: doc, inserido: false, meta: meta };
  var body = doc.getBody();
  var ponto = localizarParagrafoInsercaoAnexo_(body);
  if (!ponto) return { doc: doc, inserido: false, meta: meta };

  limparTabelasAnexoExistentes_(body, ponto);

  var indice = ponto.indiceParagrafo;
  var linhasTabela = montarMatrizAnexoComposicao_(anexo);
  meta.linhasInseridas = contarLinhasDadosNaMatrizAnexo_(linhasTabela);
  body.insertTable(indice + 1, linhasTabela);

  var docId = doc.getId();
  var numLinhas = linhasTabela.length;
  var numColunas = COLUNAS_ANEXO_.length;
  var comTitulo = comTituloAnexoNaMatriz_(linhasTabela);
  doc.saveAndClose();
  aplicarMesclagemAnexoComposicaoViaApi_(docId, numLinhas, numColunas, comTitulo);
  doc = DocumentApp.openById(docId);
  var tabela = encontrarTabelaAnexoInserida_(doc.getBody(), indice);
  if (tabela) {
    formatarTabelaAnexoComposicao_(tabela);
    aplicarNegritoSomenteLinhaTotalAnexo_(tabela);
  }
  doc.saveAndClose();
  aplicarEstiloVisualAnexoViaApi_(docId);
  doc = DocumentApp.openById(docId);
  meta.inserido = true;
  return { doc: doc, inserido: true, meta: meta };
}

function removerMarcadorAnexoDoDocumento_(found) {
  if (!found) return;
  var element = found.getElement();
  var texto = element.editAsText();
  var inicio = found.getStartOffset();
  var fim = found.getEndOffsetInclusive();
  texto.deleteText(inicio, fim);
}

/** Tabela do modelo (10 colunas + linha Venc.) logo após o Anexo I ou envolvendo o marcador. */
function encontrarTabelaAnexoModelo_(body, ponto) {
  if (ponto.marcador) {
    var el = ponto.marcador.getElement();
    var parent = el.getParent();
    while (parent) {
      if (parent.getType && parent.getType() === DocumentApp.ElementType.TABLE) {
        return parent.asTable();
      }
      if (parent.getType && parent.getType() === DocumentApp.ElementType.BODY_SECTION) break;
      parent = parent.getParent ? parent.getParent() : null;
    }
  }
  for (var i = ponto.indiceParagrafo + 1; i < body.getNumChildren(); i++) {
    var child = body.getChild(i);
    if (child.getType() === DocumentApp.ElementType.TABLE) {
      return child.asTable();
    }
    if (child.getType() === DocumentApp.ElementType.PARAGRAPH) {
      var txt = child.asParagraph().getText().trim();
      if (/^CLÁUSULA\s+2/i.test(txt) || /^E,\s+por estarem/i.test(txt)) break;
    }
  }
  if (
    ponto.indiceParagrafo > 0 &&
    body.getChild(ponto.indiceParagrafo - 1).getType() === DocumentApp.ElementType.TABLE
  ) {
    return body.getChild(ponto.indiceParagrafo - 1).asTable();
  }
  return null;
}

function tabelaAnexoModeloValida_(tabela) {
  try {
    if (tabela.getNumRows() < 3) return false;
    var idxCab = indiceLinhaCabecalhoColunasAnexoDocumentApp_(tabela);
    var linhaCab = tabela.getRow(idxCab);
    if (linhaCab.getNumCells() < COLUNAS_ANEXO_.length) return false;
    return primeiraCelulaEhCabecalhoColunasAnexo_(linhaCab.getCell(0).getText());
  } catch (err) {
    return false;
  }
}

function setTextoCelulaAnexo_(celula, texto) {
  var t = String(texto == null ? "" : texto);
  var edit = celula.editAsText();
  if (edit.getText() === t) return;
  edit.setText(t);
}

function limparLinhaTabelaAnexo_(row) {
  var numCells = row.getNumCells();
  for (var c = 0; c < numCells; c++) {
    setTextoCelulaAnexo_(row.getCell(c), "");
  }
}

function preencherLinhaTabelaAnexo_(row, valores) {
  limparLinhaTabelaAnexo_(row);
  var numCells = row.getNumCells();
  for (var c = 0; c < numCells && c < valores.length; c++) {
    setTextoCelulaAnexo_(row.getCell(c), valores[c]);
  }
}

/** Confere se cada linha de dados do payload foi escrita na tabela (evita exemplo antigo + só Total atualizado). */
function anexoLinhasDadosConferemTodas_(tabela, idxFirstData, linhasDados) {
  if (!linhasDados || !linhasDados.length) return true;
  for (var i = 0; i < linhasDados.length; i++) {
    var linha = linhasDados[i] || [];
    var esperadoVenc = String(linha[0] || "").trim();
    var esperadoDesc = String(linha[3] || "").trim();
    if (!esperadoVenc && !esperadoDesc) continue;
    try {
      var row = tabela.getRow(idxFirstData + i);
      var obtidoVenc = String(row.getCell(0).getText() || "").trim();
      if (esperadoVenc && obtidoVenc !== esperadoVenc) return false;
      if (esperadoDesc && row.getNumCells() > 3) {
        var obtidoDesc = String(row.getCell(3).getText() || "").trim();
        if (obtidoDesc !== esperadoDesc) return false;
      }
    } catch (e) {
      return false;
    }
  }
  return true;
}

function preencherLinhaTotalAnexo_(row, totalRow) {
  if (row.getNumCells() >= COLUNAS_ANEXO_.length) {
    preencherLinhaTabelaAnexo_(row, totalRow);
    return;
  }
  setTextoCelulaAnexo_(row.getCell(0), "Total");
  var celulaMoeda = 1;
  for (var c = INDICE_COLUNAS_MOEDA_ANEXO_; c < COLUNAS_ANEXO_.length && celulaMoeda < row.getNumCells(); c++, celulaMoeda++) {
    setTextoCelulaAnexo_(row.getCell(celulaMoeda), totalRow[c]);
  }
}

function copiarEstiloLinhaTabelaAnexo_(tabela, indiceOrigem, indiceDestino) {
  var origem = tabela.getRow(indiceOrigem);
  var destino = tabela.getRow(indiceDestino);
  var n = Math.min(origem.getNumCells(), destino.getNumCells());
  for (var c = 0; c < n; c++) {
    var src = origem.getCell(c);
    var dst = destino.getCell(c);
    dst.setBackgroundColor(src.getBackgroundColor());
    try {
      dst.getChild(0).asParagraph().setAlignment(src.getChild(0).asParagraph().getAlignment());
    } catch (e) {}
    try {
      var textoSrc = src.editAsText();
      var textoDst = dst.editAsText();
      if (textoSrc.getText().length > 0) {
        textoDst.setBold(0, Math.max(0, textoDst.getText().length - 1), textoSrc.isBold(0));
        textoDst.setFontFamily(textoSrc.getFontFamily(0));
        textoDst.setFontSize(0, Math.max(0, textoDst.getText().length - 1), textoSrc.getFontSize(0));
      }
    } catch (e2) {}
  }
}

/**
 * Só troca textos e ajusta linhas; cores, bordas e mesclas do modelo permanecem.
 * @return {"ok"|"recriar"} ok se todas as linhas couberam; recriar se precisar montar tabela nova.
 */
function preencherTabelaAnexoModelo_(tabela, anexo) {
  var matriz = montarMatrizAnexoComposicao_(anexo);
  var comTitulo = comTituloAnexoNaMatriz_(matriz);
  var idxCab = indiceLinhaCabecalhoColunasAnexoDocumentApp_(tabela);
  var offsetTitulo = comTitulo ? 1 : 0;

  if (comTitulo && idxCab > 0) {
    var titulo = String(matriz[0][0] || "").trim();
    if (titulo) {
      setTextoCelulaAnexo_(tabela.getRow(0).getCell(0), titulo);
    }
  }

  var linhasDados = matriz.slice(offsetTitulo + 1, matriz.length - 1);
  var linhaTotal = matriz[matriz.length - 1];
  var idxFirstData = idxCab + 1;
  var idxTotal = tabela.getNumRows() - 1;
  var modeloLinhaDados = idxFirstData < idxTotal ? idxFirstData : idxCab;

  try {
    while (idxTotal - idxFirstData < linhasDados.length) {
      tabela.insertTableRow(idxTotal);
      copiarEstiloLinhaTabelaAnexo_(tabela, modeloLinhaDados, idxTotal);
      idxTotal = tabela.getNumRows() - 1;
    }
    while (idxTotal - idxFirstData > linhasDados.length && tabela.getNumRows() > idxCab + 2) {
      tabela.removeRow(idxTotal - 1);
      idxTotal = tabela.getNumRows() - 1;
    }

    var slots = tabela.getNumRows() - idxFirstData - 1;
    if (slots !== linhasDados.length) {
      return "recriar";
    }

    for (var i = 0; i < linhasDados.length; i++) {
      preencherLinhaTabelaAnexo_(tabela.getRow(idxFirstData + i), linhasDados[i]);
    }
    preencherLinhaTotalAnexo_(tabela.getRow(tabela.getNumRows() - 1), linhaTotal);
    if (!anexoLinhasDadosConferemTodas_(tabela, idxFirstData, linhasDados)) {
      return "recriar";
    }
    return "ok";
  } catch (err) {
    Logger.log("preencherTabelaAnexoModelo_: " + (err && err.message ? err.message : err));
    return "recriar";
  }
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
  if (!found) found = body.findText(escapeRegex_("[ANEXO COMPOSICAO DEBITOS]"));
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
      cellTitulo.setBackgroundColor(COR_FAIXA_TITULO_UNIDADE_ANEXO_);
      negritoCelula_(cellTitulo, false);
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
    try {
      cab.editAsText().setForegroundColor(0, cab.editAsText().getText().length - 1, COR_TEXTO_CABECALHO_COLUNAS_ANEXO_);
    } catch (eCor) {}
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
      negritoCelula_(celulaDados, false);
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

/** Cabeçalho de colunas e linha Total em negrito; demais linhas normais. */
function aplicarNegritoSomenteLinhaTotalAnexo_(tabela) {
  var numLinhas = tabela.getNumRows();
  if (numLinhas < 2) return;
  var idxCab = indiceLinhaCabecalhoColunasAnexoDocumentApp_(tabela);
  for (var r = 0; r < numLinhas; r++) {
    var row = tabela.getRow(r);
    var negrito = r === idxCab || r === numLinhas - 1;
    for (var c = 0; c < row.getNumCells(); c++) {
      negritoCelula_(row.getCell(c), negrito);
    }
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

/** Grade só horizontal, Arial (tamanho conforme DOCX/PDF) e faixas — igual ao relatório de composição. */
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
    var fundo = titulo
      ? COR_FAIXA_TITULO_UNIDADE_ANEXO_
      : cabecalho || total
        ? COR_CABECALHO_TABELA_
        : zebra
          ? COR_LINHA_ZEBRA_ANEXO_
          : "#ffffff";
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
        var estiloTexto = {
          bold: cabecalho || total,
          fontSize: { magnitude: tamanhoFonteTabelaAnexoPtAtivo_(), unit: "PT" },
          weightedFontFamily: {
            fontFamily: FONTE_TABELA_ANEXO_,
            weight: cabecalho || total ? 700 : 400,
          },
        };
        var camposEstiloTexto = "bold,fontSize,weightedFontFamily";
        if (cabecalho) {
          estiloTexto.foregroundColor = {
            color: { rgbColor: rgbAnexo_(COR_TEXTO_CABECALHO_COLUNAS_ANEXO_) },
          };
          camposEstiloTexto += ",foregroundColor";
        }
        pedidos.push({
          updateTextStyle: {
            range: { startIndex: bloco.startIndex, endIndex: bloco.endIndex - 1 },
            textStyle: estiloTexto,
            fields: camposEstiloTexto,
          },
        });
      }
    }
  }
  for (var ini = 0; ini < pedidos.length; ini += 80) {
    try {
      Docs.Documents.batchUpdate({ requests: pedidos.slice(ini, ini + 80) }, docId);
    } catch (err) {
      Logger.log("aplicarEstiloVisualAnexoViaApi_: " + (err && err.message ? err.message : err));
      throw new Error(mensagemErroDocsApi_(err));
    }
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
    texto.setFontSize(0, texto.getText().length - 1, tamanhoFonteTabelaAnexoPtAtivo_());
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

/** Editor do Apps Script: Executar uma vez para gravar COBRANCA_MINUTA_TOKEN (mesmo valor do .env). */
function definirTokenMinutaServidor() {
  var resp = Browser.inputBox(
    "Token do servidor",
    "Cole o MINUTA_GOOGLE_SCRIPT_TOKEN do .env:",
    Browser.Buttons.OK_CANCEL,
  );
  if (resp === "cancel" || !String(resp).trim()) return;
  sincronizarTokenServidor_(resp);
  Browser.msgBox("Token salvo em COBRANCA_MINUTA_TOKEN.");
}

/** Execute uma vez no editor (Executar) para conceder acesso ao Drive/Docs do modelo. */
function autorizarEscoposMinuta_() {
  var modeloId = DOC_MODELO_MINUTA_ID_;
  var modelo = DriveApp.getFileById(modeloId);
  modelo.getName();
  var copia = modelo.makeCopy("Autorização escopo minuta");
  copia.setTrashed(true);
}

/** Wrapper para aparecer no menu Executar do editor (funções com `_` ficam ocultas). */
function autorizarEscoposMinuta() {
  autorizarEscoposMinuta_();
}

var ROTULO_ASSINATURA_DEVEDOR_NEUTRO_ = "CONDÔMINO(A) DEVEDOR(A)";
var QUALIFICACAO_DEVEDOR_CLAUSULA_NEUTRO_ = "O(A) CONDÔMINO(A) DEVEDOR(A)";
var FRASE_RESIDENTE_DOMICILIO_NEUTRO_ = "residente e domiciliado(a) na";

function rotulosAssinaturaDevedorMinuta_() {
  return [
    ROTULO_ASSINATURA_DEVEDOR_NEUTRO_,
    "CONDÔMINA DEVEDORA",
    "CONDOMINA DEVEDORA",
    "CONDÔMINO DEVEDOR",
    "CONDOMINO DEVEDOR",
  ];
}

function normalizarTermosNeutrosMinutaNoTexto_(texto) {
  var t = String(texto || "");
  t = t.replace(/residente e domiciliad[oa] na/gi, FRASE_RESIDENTE_DOMICILIO_NEUTRO_);
  t = t.replace(/\bA\s+COND[ÔO]MINA\s+DEVEDORA\b/gi, QUALIFICACAO_DEVEDOR_CLAUSULA_NEUTRO_);
  t = t.replace(/\bO\s+COND[ÔO]MINO\s+DEVEDOR\b/gi, QUALIFICACAO_DEVEDOR_CLAUSULA_NEUTRO_);
  if (!/COND[ÔO]MINO\s*\(A\)\s+DEVEDOR\s*\(A\)/i.test(t)) {
    t = t.replace(/\bCOND[ÔO]MINA\s+DEVEDORA\b/gi, ROTULO_ASSINATURA_DEVEDOR_NEUTRO_);
    t = t.replace(/\bCOND[ÔO]MINO\s+DEVEDOR\b/gi, ROTULO_ASSINATURA_DEVEDOR_NEUTRO_);
  }
  return t;
}

function normalizarTermosNeutrosMinutaNasSecoes_(secoes) {
  var total = 0;
  for (var s = 0; s < secoes.length; s++) {
    var pars = secoes[s].getParagraphs ? secoes[s].getParagraphs() : [];
    for (var p = 0; p < pars.length; p++) {
      var texto = pars[p].getText();
      if (!texto) continue;
      var novo = normalizarTermosNeutrosMinutaNoTexto_(texto);
      if (novo !== texto) {
        pars[p].setText(novo);
        total++;
      }
    }
  }
  return total;
}

var MODELO_TERMO_DOC_ID_ = DOC_MODELO_MINUTA_ID_;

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
    ["001 - ALAMEDA DAS FLORES", "[UNIDADE_TITULO]"],
    ["IMPORT-ALAMEDA-DAS-FLORES", "[CREDOR_CNPJ]"],
    ["IMPORT-MARIENE-GUIMARAES-RIOS-COSTA", "[DEVEDOR_DOCUMENTO]"],
    ["MARIENE GUIMARAES RIOS COSTA", "[DEVEDOR_NOME]"],
    ["ALAMEDA DAS FLORES", "[CREDOR_NOME]"],
    ["R$$\u00a0521,30", "[VALOR_NEGOCIADO]"],
    ["R$$ 521,30", "[VALOR_NEGOCIADO]"],
    ["R$$521,30", "[VALOR_NEGOCIADO]"],
    ["quinhentos e vinte e um reais e trinta centavos", "[VALOR_NEGOCIADO_EXTENSO]"],
    ["Mais 2 (dois) parcelas", "Mais [QTD_PARCELAS] ([QTD_PARCELAS_EXTENSO]) parcelas"],
    ["2 (dois)", "[QTD_PARCELAS] ([QTD_PARCELAS_EXTENSO])"],
    ["setembro/2026", "[PERIODO_DEBITOS]"],
    ["Feira de Santana-BA, 20 de dezembro de 2026", "[DATA_ATUAL]"],
    ["Feira de Santana- BA", "[COMARCA_FORO]"],
    ["UNIDADE 132 - CONDOMÍNIO RESERVA HUMAITÁ", "[UNIDADE_TITULO]"],
    ["TAINA BARBOSA DO NASCIMENTO", "[DEVEDOR_NOME]"],
    ["Tainá Barbosa do Nascimento", "[DEVEDOR_NOME]"],
    ["059.864.735-07", "[DEVEDOR_DOCUMENTO]"],
    ["CONDOMÍNIO RESERVA HUMAITÁ", "[CREDOR_NOME]"],
    // Assinatura: placeholder «-» sob o rótulo → marcador
    ["CONDÔMINA DEVEDORA\n-", ROTULO_ASSINATURA_DEVEDOR_NEUTRO_ + "\n[DEVEDOR_NOME]"],
    ["CONDÔMINA DEVEDORA\n—", ROTULO_ASSINATURA_DEVEDOR_NEUTRO_ + "\n[DEVEDOR_NOME]"],
    ["CONDÔMINO DEVEDOR\n-", ROTULO_ASSINATURA_DEVEDOR_NEUTRO_ + "\n[DEVEDOR_NOME]"],
    ["CONDÔMINO(A) DEVEDOR(A)\n-", ROTULO_ASSINATURA_DEVEDOR_NEUTRO_ + "\n[DEVEDOR_NOME]"],
    ["CONDOMÍNIO CREDOR\n-", "CONDOMÍNIO CREDOR\n[CREDOR_NOME]"],
    ["CONDOMÍNIO CREDOR\n—", "CONDOMÍNIO CREDOR\n[CREDOR_NOME]"],
    ["64.591.904/0001-11", "[CREDOR_CNPJ]"],
    [
      "residente e domiciliada na Avenida Antônio Ribeiro Marques, n.º 1401, Condominio Reserva Humaitá, Unidade 132, Bairro Registro, Feira de Santana - Bahia - CEP 44.073-100",
      FRASE_RESIDENTE_DOMICILIO_NEUTRO_ + " [DEVEDOR_ENDERECO]",
    ],
    [
      "residente e domiciliado na Avenida Antônio Ribeiro Marques, n.º 1401, Condominio Reserva Humaitá, Unidade 132, Bairro Registro, Feira de Santana - Bahia - CEP 44.073-100",
      FRASE_RESIDENTE_DOMICILIO_NEUTRO_ + " [DEVEDOR_ENDERECO]",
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
      FRASE_RESIDENTE_DOMICILIO_NEUTRO_ + " [DEVEDOR_ENDERECO]",
    );
    total += substituirRegexNaSecao_(secoes[s], "R\\$\\$+[\\s\u00a0]*521,30", "[VALOR_NEGOCIADO]");
    total += substituirRegexNaSecao_(secoes[s], "R\\$\\$+[\\s\u00a0]*86,88", "[VALOR_ENTRADA]");
    total += substituirRegexNaSecao_(secoes[s], "R\\$\\$+[\\s\u00a0]*217,21", "[VALOR_PARCELA]");
  }
  total += normalizarTermosNeutrosMinutaNasSecoes_(secoes);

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
    secao.replaceText(pattern, escaparSubstituicaoReplaceText_(substituicao));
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
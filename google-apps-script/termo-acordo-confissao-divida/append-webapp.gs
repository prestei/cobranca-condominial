
function tokenValido_(token) {
  var esperado = PropertiesService.getScriptProperties().getProperty("COBRANCA_MINUTA_TOKEN") || "";
  return Boolean(esperado && token && token === esperado);
}

/** Aplicativo da Web — PDF do termo. Corpo: token, propostaId, googleDocumentId, variaveis, anexoComposicaoDebitos */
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
    return ContentService.create(pdf);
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
  return buscarVariaveisNoSistema_(propostaId, {
    primeiroVencimento: String(corpo.primeiroVencimento || "").trim(),
    vencimentoBoletoHonorarios: String(corpo.vencimentoBoletoHonorarios || "").trim(),
  });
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
    preencherDocumentoComPayload_(docId, payload);
    return DriveApp.getFileById(docId)
      .getAs(MimeType.PDF)
      .setName(tituloArquivo + ".pdf");
  } finally {
    copia.setTrashed(true);
  }
}

function preencherDocumentoComPayload_(docId, payload) {
  var substituicoes = aplicarSubstituicoesNoDocumento_(payload.variaveis, docId);
  var anexoInserido = inserirAnexoComposicaoDebitos_(payload.anexoComposicaoDebitos, docId);
  return { substituicoes: substituicoes, anexoInserido: anexoInserido };
}

function aplicarTokenMinutaIntegracao() {
  var token = "REPLACE_TOKEN";
  PropertiesService.getScriptProperties().setProperty("COBRANCA_MINUTA_TOKEN", token);
}
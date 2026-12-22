/**
 * Lista Google Docs no Drive da conta que implantou este script (cadastro de minutas).
 * Implante como aplicativo da Web (doGet e doPost), executar como Eu, acesso Qualquer pessoa.
 * Propriedade COBRANCA_MINUTA_TOKEN = MINUTA_GOOGLE_SCRIPT_TOKEN do servidor.
 */
var BUILD_LISTADOR_ = "listar-modelos-minuta-v2-exportar-docx";
var MIME_DOCX_MINUTA_ = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function tokenValido_(token) {
  var esperado = PropertiesService.getScriptProperties().getProperty("COBRANCA_MINUTA_TOKEN") || "";
  return Boolean(esperado && token && token === esperado);
}

function doGet(e) {
  try {
    var params = (e && e.parameter) || {};
    if (!tokenValido_(params.token)) {
      return respostaJson_({ error: "Não autorizado." });
    }
    if (!String(params.acao || "").trim()) {
      return respostaJson_({
        ok: true,
        build: BUILD_LISTADOR_,
        acoes: ["listarModelosGoogleDocs", "exportarModeloDocx"],
      });
    }
  if (params.acao === "listarModelosGoogleDocs") {
    return respostaJson_(listarModelosGoogleDocs_(params));
  }
  if (params.acao === "exportarModeloDocx") {
    return respostaJson_(exportarModeloDocx_(params.googleDocumentId));
  }
    return respostaJson_({ error: "Ação desconhecida: " + params.acao });
  } catch (err) {
    return respostaJson_({ error: err && err.message ? err.message : String(err) });
  }
}

function doPost(e) {
  try {
    var corpo = e && e.postData && e.postData.contents ? JSON.parse(e.postData.contents) : {};
    if (!tokenValido_(corpo.token)) {
      return respostaJson_({ error: "Não autorizado." });
    }
    if (corpo.acao === "listarModelosGoogleDocs") {
      return respostaJson_(listarModelosGoogleDocs_(corpo));
    }
    if (corpo.acao === "exportarModeloDocx") {
      return respostaJson_(exportarModeloDocx_(corpo.googleDocumentId));
    }
    return respostaJson_({ error: "Ação desconhecida: " + (corpo.acao || "") });
  } catch (err) {
    return respostaJson_({ error: err && err.message ? err.message : String(err) });
  }
}

function tituloEhModeloMinutaListavel_(titulo) {
  return /^minuta/i.test(String(titulo || "").trim());
}

function listarModelosGoogleDocs_(corpo) {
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
      if (busca && titulo.toLowerCase().indexOf(busca) < 0) continue;
      vistos[id] = true;
      documentos.push({
        id: id,
        titulo: titulo,
        editUrl: "https://docs.google.com/document/d/" + id + "/edit",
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
    build: BUILD_LISTADOR_,
  };
}

function exportarModeloDocx_(googleDocumentId) {
  var docId = String(googleDocumentId || "").trim();
  if (!docId) {
    return { error: "Informe googleDocumentId." };
  }
  var file = DriveApp.getFileById(docId);
  var blob = file.getAs(MIME_DOCX_MINUTA_);
  return {
    ok: true,
    acao: "exportarModeloDocx",
    contentBase64: Utilities.base64Encode(blob.getBytes()),
    fileName: file.getName() + ".docx",
    mimeType: MIME_DOCX_MINUTA_,
    build: BUILD_LISTADOR_,
  };
}

function respostaJson_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Alias usado no editor: execute uma vez após criar o projeto. */
function definirTokenMinutaServidor() {
  configurarTokenMinuta();
}

/** Execute uma vez no editor: cole o mesmo valor de MINUTA_GOOGLE_SCRIPT_TOKEN do servidor. */
function configurarTokenMinuta() {
  var token = Browser.inputBox("Token", "MINUTA_GOOGLE_SCRIPT_TOKEN do servidor:", Browser.Buttons.OK_CANCEL);
  if (token === "cancel") return;
  if (!String(token || "").trim()) {
    Browser.msgBox("Informe o token.");
    return;
  }
  PropertiesService.getScriptProperties().setProperty("COBRANCA_MINUTA_TOKEN", String(token).trim());
}

/** Execute uma vez para autorizar escopo do Drive. */
function autorizarDriveListagem() {
  DriveApp.searchFiles("mimeType='application/vnd.google-apps.document' and trashed=false").hasNext();
}
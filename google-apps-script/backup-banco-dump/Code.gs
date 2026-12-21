/**
 * Recebe dump PostgreSQL (gzip, base64) e grava no Google Drive da conta implantante.
 * Implante como aplicativo da Web (somente doPost), executar como Eu, acesso Qualquer pessoa.
 * Propriedade COBRANCA_BACKUP_TOKEN = BACKUP_GOOGLE_SCRIPT_TOKEN (ou o mesmo MINUTA_GOOGLE_SCRIPT_TOKEN).
 */
var BUILD_BACKUP_ = "backup-banco-dump-v1";
var NOME_PASTA_BACKUP_ = "Backups cobrança condominial";

function tokenValido_(token) {
  var props = PropertiesService.getScriptProperties();
  var esperado =
    props.getProperty("COBRANCA_BACKUP_TOKEN") || props.getProperty("COBRANCA_MINUTA_TOKEN") || "";
  return Boolean(esperado && token && token === esperado);
}

function pastaBackups_() {
  var it = DriveApp.getFoldersByName(NOME_PASTA_BACKUP_);
  if (it.hasNext()) {
    return it.next();
  }
  return DriveApp.createFolder(NOME_PASTA_BACKUP_);
}

function limparBackupsAntigos_(pasta, manter) {
  if (!manter || manter < 1) return;
  var lista = [];
  var arquivos = pasta.getFiles();
  while (arquivos.hasNext()) {
    var f = arquivos.next();
    lista.push({ f: f, t: f.getLastUpdated().getTime() });
  }
  lista.sort(function (a, b) {
    return b.t - a.t;
  });
  for (var i = manter; i < lista.length; i++) {
    lista[i].f.setTrashed(true);
  }
}

function doPost(e) {
  try {
    var corpo =
      e && e.postData && e.postData.contents ? JSON.parse(e.postData.contents) : {};
    if (!tokenValido_(corpo.token)) {
      return respostaJson_({ error: "Não autorizado." });
    }
    if (corpo.acao !== "salvarDumpBanco") {
      return respostaJson_({ error: "Ação desconhecida: " + (corpo.acao || "") });
    }
    var nomeArquivo = String(corpo.nomeArquivo || "backup.sql.gz").trim();
    var b64 = String(corpo.conteudoBase64 || "");
    if (!b64) {
      return respostaJson_({ error: "conteudoBase64 ausente." });
    }
    var bytes = Utilities.base64Decode(b64);
    var blob = Utilities.newBlob(bytes, "application/gzip", nomeArquivo);
    var pasta = pastaBackups_();
    var arquivo = pasta.createFile(blob);
    var manter = Number(corpo.manterUltimos);
    if (!isNaN(manter) && manter > 0) {
      limparBackupsAntigos_(pasta, Math.min(manter, 90));
    } else {
      limparBackupsAntigos_(pasta, 30);
    }
    return respostaJson_({
      ok: true,
      acao: "salvarDumpBanco",
      fileId: arquivo.getId(),
      nomeArquivo: nomeArquivo,
      build: BUILD_BACKUP_,
    });
  } catch (err) {
    return respostaJson_({ error: err && err.message ? err.message : String(err) });
  }
}

function respostaJson_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON,
  );
}

/** Execute uma vez no editor: mesmo valor de BACKUP_GOOGLE_SCRIPT_TOKEN (ou MINUTA) no servidor. */
function configurarTokenBackup() {
  var token = Browser.inputBox(
    "Token backup",
    "BACKUP_GOOGLE_SCRIPT_TOKEN do servidor:",
    Browser.Buttons.OK_CANCEL,
  );
  if (token === "cancel") return;
  if (!String(token || "").trim()) {
    Browser.msgBox("Informe o token.");
    return;
  }
  PropertiesService.getScriptProperties().setProperty(
    "COBRANCA_BACKUP_TOKEN",
    String(token).trim(),
  );
  Browser.msgBox("Token salvo.");
}

/** Execute uma vez para autorizar escopo do Drive. */
function autorizarEscoposBackup() {
  DriveApp.createFolder("Backups cobrança condominial — teste autorização");
}
export type ResultadoUploadDrive = {
  enviado: boolean;
  motivo?: "nao_configurado" | "erro_resposta" | "erro_rede";
  fileId?: string;
  erro?: string;
};

function urlScriptBackup(): string | undefined {
  return process.env.BACKUP_GOOGLE_SCRIPT_WEB_APP_URL?.trim() || undefined;
}

function tokenScriptBackup(): string | undefined {
  return (
    process.env.BACKUP_GOOGLE_SCRIPT_TOKEN?.trim() ||
    process.env.MINUTA_GOOGLE_SCRIPT_TOKEN?.trim() ||
    undefined
  );
}

/** Envia o arquivo gzip ao Drive via Apps Script (conta danieljorgeadv@gmail.com após implantar o script lá). */
export async function enviarDumpParaGoogleDrive(
  buffer: Buffer,
  nomeArquivo: string,
): Promise<ResultadoUploadDrive> {
  const url = urlScriptBackup();
  const token = tokenScriptBackup();
  if (!url || !token) {
    return { enviado: false, motivo: "nao_configurado" };
  }

  const timeoutMs = Number(process.env.BACKUP_GOOGLE_SCRIPT_TIMEOUT_MS ?? process.env.MINUTA_GOOGLE_SCRIPT_TIMEOUT_MS ?? "600000");
  const conteudoBase64 = buffer.toString("base64");

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token,
        acao: "salvarDumpBanco",
        nomeArquivo,
        conteudoBase64,
        manterUltimos: 30,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const texto = await response.text();
    let json: { ok?: boolean; error?: string; fileId?: string };
    try {
      json = JSON.parse(texto) as typeof json;
    } catch {
      return {
        enviado: false,
        motivo: "erro_resposta",
        erro: `Resposta não JSON (${response.status}): ${texto.slice(0, 200)}`,
      };
    }
    if (!response.ok || json.error || !json.ok) {
      return {
        enviado: false,
        motivo: "erro_resposta",
        erro: json.error ?? `HTTP ${response.status}`,
      };
    }
    return { enviado: true, fileId: json.fileId };
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : String(error);
    return { enviado: false, motivo: "erro_rede", erro: mensagem };
  }
}
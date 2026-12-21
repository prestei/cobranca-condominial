import "server-only";

import {
  carregarConfigBackupBanco,
  diaOperacionalIso,
  salvarConfigBackupBanco,
} from "@/lib/backup/config";
import { gerarDumpPostgresGzip } from "@/lib/backup/gerar-dump";
import { enviarDumpParaGoogleDrive } from "@/lib/backup/google-drive";
import { salvarDumpLocal } from "@/lib/backup/armazenamento-local";
import { enviarEmailComAnexo } from "@/lib/relatorios/lancamentos-mensais/email";

export type ResultadoBackupBanco = {
  ok: boolean;
  nomeArquivo?: string;
  tamanhoBytes?: number;
  caminhoLocal?: string;
  email: { enviado: boolean; motivo?: string; erro?: string };
  drive: { enviado: boolean; motivo?: string; erro?: string; fileId?: string };
  motivo?: string;
};

export async function executarBackupBancoDatabase(opcoes?: {
  forcar?: boolean;
}): Promise<ResultadoBackupBanco> {
  const config = await carregarConfigBackupBanco();
  if (!opcoes?.forcar && config.destinatarios.length === 0) {
    return {
      ok: false,
      motivo: "sem_destinatarios",
      email: { enviado: false, motivo: "sem_destinatarios" },
      drive: { enviado: false, motivo: "nao_configurado" },
    };
  }

  const dump = await gerarDumpPostgresGzip();
  const caminhoLocal = await salvarDumpLocal(dump.buffer, dump.nomeArquivo);

  const assunto = `Backup banco cobrança condominial — ${diaOperacionalIso()}`;
  const textoBase =
    `Backup automático do PostgreSQL (${dump.nomeArquivo}, ${dump.tamanhoBytes} bytes comprimidos).\n` +
    `Cópia local na VPS: ${caminhoLocal}\n`;

  let emailResult: ResultadoBackupBanco["email"];
  if (dump.cabeNoEmail) {
    const envio = await enviarEmailComAnexo({
      destinatarios: config.destinatarios,
      assunto,
      texto: textoBase,
      nomeArquivo: dump.nomeArquivo,
      anexo: dump.buffer,
      contentType: "application/gzip",
    });
    emailResult = {
      enviado: envio.enviado,
      motivo: envio.motivo,
      erro: envio.erro,
    };
  } else {
    const envio = await enviarEmailComAnexo({
      destinatarios: config.destinatarios,
      assunto: `${assunto} (anexo omitido — arquivo grande)`,
      texto:
        textoBase +
        "\nO dump excedeu o limite de anexo por e-mail; o arquivo foi salvo no Google Drive e na VPS.\n",
      nomeArquivo: "leia-me.txt",
      anexo: Buffer.from(textoBase, "utf8"),
      contentType: "text/plain; charset=utf-8",
    });
    emailResult = {
      enviado: envio.enviado,
      motivo: envio.motivo,
      erro: envio.erro,
    };
  }

  const drive = await enviarDumpParaGoogleDrive(dump.buffer, dump.nomeArquivo);
  const driveResult = {
    enviado: drive.enviado,
    motivo: drive.motivo,
    erro: drive.erro,
    fileId: drive.fileId,
  };

  const ok = emailResult.enviado || drive.enviado;
  if (ok) {
    await salvarConfigBackupBanco({ ultimoBackupDiaIso: diaOperacionalIso() });
  }

  return {
    ok,
    nomeArquivo: dump.nomeArquivo,
    tamanhoBytes: dump.tamanhoBytes,
    caminhoLocal,
    email: emailResult,
    drive: driveResult,
  };
}
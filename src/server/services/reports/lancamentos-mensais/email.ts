import "server-only";

import nodemailer from "nodemailer";
import { registrarErroSistema } from "@/server/lib/log-sistema";

export type EnvioEmailAnexoInput = {
  destinatarios: string[];
  assunto: string;
  texto: string;
  nomeArquivo: string;
  anexo: Buffer;
  contentType?: string;
};

export type ResultadoEnvioEmail = {
  enviado: boolean;
  motivo?: "smtp_nao_configurado" | "sem_destinatarios" | "erro";
  erro?: string;
};

function smtpConfigurado(): boolean {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_FROM?.trim() &&
      (process.env.SMTP_USER?.trim() || process.env.SMTP_PASS?.trim() || process.env.SMTP_PORT?.trim()),
  );
}

export async function enviarEmailComAnexo(input: EnvioEmailAnexoInput): Promise<ResultadoEnvioEmail> {
  if (input.destinatarios.length === 0) {
    return { enviado: false, motivo: "sem_destinatarios" };
  }
  if (!smtpConfigurado()) {
    console.warn("[lancamentos-mensais] SMTP não configurado — planilha gerada sem envio por e-mail.");
    return { enviado: false, motivo: "smtp_nao_configurado" };
  }

  const port = Number(process.env.SMTP_PORT ?? "587");
  const secure = process.env.SMTP_SECURE === "true" || port === 465;

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure,
    auth:
      process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim()
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
  });

  try {
    await transporter.sendMail({
      from: process.env.SMTP_FROM,
      to: input.destinatarios.join(", "),
      subject: input.assunto,
      text: input.texto,
      attachments: [
        {
          filename: input.nomeArquivo,
          content: input.anexo,
          contentType:
            input.contentType ??
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        },
      ],
    });
    return { enviado: true };
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : String(error);
    registrarErroSistema("lancamentos-mensais/email", new Error(mensagem), mensagem);
    return { enviado: false, motivo: "erro", erro: mensagem };
  }
}
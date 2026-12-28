import { access, constants } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { execFile } from "node:child_process";

import { registrarLogSistema } from "@/server/lib/log-sistema";

const execFileAsync = promisify(execFile);
const accessAsync = promisify(access);

const SOFFICE_CANDIDATOS = [
  process.env.SOFFICE_PATH?.trim() || "",
  "C:\\Program Files\\LibreOffice\\program\\soffice.com",
  "C:\\Program Files\\LibreOffice\\program\\soffice.exe",
  "C:\\Program Files (x86)\\LibreOffice\\program\\soffice.com",
  "C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe",
  "/usr/bin/soffice",
  "/usr/bin/libreoffice",
  "/usr/lib/libreoffice/program/soffice",
].filter(Boolean);

function parecePdfValido(bytes: ArrayBuffer): boolean {
  if (bytes.byteLength < 100) return false;
  const head = new Uint8Array(bytes, 0, 4);
  return head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46;
}

function urlPerfilLibreOffice(caminho: string): string {
  const normalizado = caminho.replace(/\\/g, "/");
  if (/^[A-Za-z]:\//.test(normalizado)) {
    return `file:///${normalizado}`;
  }
  return `file://${normalizado}`;
}

async function primeiroSoffice(): Promise<string | undefined> {
  for (const caminho of SOFFICE_CANDIDATOS) {
    try {
      await accessAsync(caminho, constants.F_OK);
      return caminho;
    } catch {
      /* próximo */
    }
  }
  return undefined;
}

export async function libreOfficePdfDisponivel(): Promise<boolean> {
  return (await primeiroSoffice()) != null;
}

/**
 * Converte o DOCX preenchido em PDF com o motor do LibreOffice (layout OOXML,
 * não HTML). Equivalente ao que as libs Node (`libreoffice-convert`) fazem:
 * invocam o Writer, que é o único caminho local com fidelidade de formatação.
 */
export async function converterDocxParaPdfLocal(docx: ArrayBuffer): Promise<ArrayBuffer> {
  const soffice = await primeiroSoffice();
  if (!soffice) {
    throw new Error(
      "LibreOffice não encontrado (soffice). Instale o LibreOffice no servidor ou defina SOFFICE_PATH.",
    );
  }
  const dir = await mkdtemp(join(tmpdir(), "minuta-pdf-lo-"));
  const docxPath = join(dir, "termo.docx");
  const pdfPath = join(dir, "termo.pdf");
  const perfil = join(dir, "perfil");
  try {
    await writeFile(docxPath, Buffer.from(docx));
    await execFileAsync(
      soffice,
      [
        "--headless",
        "--norestore",
        "--nolockcheck",
        "--nodefault",
        "--nofirststartwizard",
        `-env:UserInstallation=${urlPerfilLibreOffice(perfil)}`,
        "--convert-to",
        "pdf:writer_pdf_Export",
        "--outdir",
        dir,
        docxPath,
      ],
      { timeout: 120_000, windowsHide: true },
    );
    const pdf = await readFile(pdfPath);
    const buf = pdf.buffer.slice(pdf.byteOffset, pdf.byteOffset + pdf.byteLength);
    if (!parecePdfValido(buf)) {
      throw new Error("O LibreOffice não gerou um PDF válido.");
    }
    void registrarLogSistema({
      nivel: "info",
      origem: "minutas/pdf",
      mensagem: "PDF gerado localmente a partir do mesmo DOCX (LibreOffice)",
      detalhe: soffice,
    });
    return buf;
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

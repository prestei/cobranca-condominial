import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SOFFICE_CANDIDATOS = ["soffice", "libreoffice"];

function caminhoSoffice(): string {
  const configurado = process.env.MINUTA_SOFFICE_PATH?.trim();
  if (configurado) return configurado;
  return SOFFICE_CANDIDATOS[0];
}

function executarConversaoSoffice(diretorio: string, arquivoDocx: string): Promise<void> {
  const binario = caminhoSoffice();
  return new Promise((resolve, reject) => {
    const proc = spawn(
      binario,
      ["--headless", "--nologo", "--nofirststartwizard", "--convert-to", "pdf", "--outdir", diretorio, arquivoDocx],
      {
        stdio: ["ignore", "pipe", "pipe"],
        env: {
          ...process.env,
          HOME: diretorio,
          SAL_USE_VCLPLUGIN: "svp",
        },
      },
    );
    let stderr = "";
    proc.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    proc.on("error", (err) => {
      reject(err);
    });
    proc.on("close", (code) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(stderr.trim() || `soffice saiu com código ${code ?? "?"}`));
    });
  });
}

/** Converte DOCX em PDF no servidor (LibreOffice). Usado quando o Apps Script não importa o DOCX corrigido. */
export async function converterDocxParaPdfLocal(docx: ArrayBuffer): Promise<ArrayBuffer> {
  if (docx.byteLength < 100) {
    throw new Error("DOCX inválido para conversão.");
  }
  const diretorio = await mkdtemp(join(tmpdir(), "minuta-pdf-"));
  const caminhoDocx = join(diretorio, "termo.docx");
  const caminhoPdf = join(diretorio, "termo.pdf");
  try {
    await writeFile(caminhoDocx, Buffer.from(docx));
    await executarConversaoSoffice(diretorio, caminhoDocx);
    const pdf = await readFile(caminhoPdf);
    if (pdf.byteLength < 100) {
      throw new Error("PDF gerado está vazio.");
    }
    return pdf.buffer.slice(pdf.byteOffset, pdf.byteOffset + pdf.byteLength);
  } finally {
    await rm(diretorio, { recursive: true, force: true }).catch(() => undefined);
  }
}
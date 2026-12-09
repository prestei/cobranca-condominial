import "server-only";

import mammoth from "mammoth";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";

const execFileAsync = promisify(execFile);

const MAX_BYTES = 10 * 1024 * 1024;

function extensao(nomeArquivo: string): string {
  const base = nomeArquivo.trim().split(/[/\\]/).pop() ?? "";
  const ponto = base.lastIndexOf(".");
  if (ponto <= 0) return "";
  return base.slice(ponto).toLowerCase();
}

function pdfTextoParaHtml(texto: string): { html: string; avisos: string[] } {
  const avisos: string[] = [];
  const linhas = texto
    .split(/\r?\n/)
    .map((linha) => linha.trim())
    .filter(Boolean);
  const filtradas = linhas.filter((linha) => {
    const lower = linha.toLowerCase();
    if (lower.includes("danielcjorge@gmail.com")) return false;
    if (lower.includes("dcjorgeadv@gmail.com")) return false;
    if (lower.startsWith("salvador/ba")) return false;
    if (lower.startsWith("feira de santana/ba")) return false;
    if (/^tel\.?:/i.test(linha)) return false;
    return true;
  });
  if (filtradas.length < linhas.length) {
    avisos.push("Rodapés repetidos do escritório foram omitidos. Revise o texto no editor.");
  }
  const html = filtradas.map((linha) => `<p>${linha.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</p>`).join("");
  return { html, avisos };
}

async function importarPdf(buffer: Buffer): Promise<{ html: string; avisos: string[] }> {
  const tmp = path.join(process.cwd(), "data", "tmp-import-minuta.pdf");
  const { writeFile, unlink } = await import("node:fs/promises");
  await writeFile(tmp, buffer);
  try {
    const { stdout } = await execFileAsync("pdftotext", ["-layout", tmp, "-"], { maxBuffer: 8 * 1024 * 1024 });
    return pdfTextoParaHtml(stdout);
  } catch {
    return {
      html: "",
      avisos: ["Não foi possível ler o PDF. Use Word (.docx) para melhor formatação."],
    };
  } finally {
    await unlink(tmp).catch(() => undefined);
  }
}

async function importarWord(buffer: Buffer): Promise<{ html: string; avisos: string[] }> {
  const avisos: string[] = [];
  try {
    const resultado = await mammoth.convertToHtml({ buffer });
    if (resultado.messages.length > 0) {
      avisos.push("Alguns estilos do Word podem ter sido simplificados.");
    }
    return { html: resultado.value, avisos };
  } catch {
    return {
      html: "",
      avisos: ["Não foi possível ler o arquivo Word. Salve como .docx e tente novamente."],
    };
  }
}

export async function importarArquivoParaHtmlMinuta(
  nomeArquivo: string,
  buffer: Buffer,
): Promise<{ conteudoHtml: string; avisos: string[] }> {
  if (buffer.byteLength <= 0) {
    return { conteudoHtml: "", avisos: ["Arquivo vazio."] };
  }
  if (buffer.byteLength > MAX_BYTES) {
    return { conteudoHtml: "", avisos: ["Arquivo muito grande. Limite de 10 MiB."] };
  }
  const ext = extensao(nomeArquivo);
  let resultado: { html: string; avisos: string[] };
  if (ext === ".pdf") {
    resultado = await importarPdf(buffer);
  } else if (ext === ".docx" || ext === ".doc") {
    resultado = await importarWord(buffer);
  } else {
    return { conteudoHtml: "", avisos: ["Use PDF, .doc ou .docx."] };
  }
  const { sanitizarHtmlMinuta } = await import("@/lib/minutas/sanitize-html");
  const conteudoHtml = sanitizarHtmlMinuta(resultado.html);
  if (!conteudoHtml.trim()) {
    return {
      conteudoHtml: "",
      avisos: [...resultado.avisos, "Nenhum conteúdo legível foi extraído."],
    };
  }
  return { conteudoHtml, avisos: resultado.avisos };
}
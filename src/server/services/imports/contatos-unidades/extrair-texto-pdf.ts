import { spawnSync } from "node:child_process";
import { extrairTextoLegivelPdf } from "@/lib/importacoes/inadimplencia/extrair-texto-pdf";

export async function extrairTextoPdfContatos(buffer: Buffer): Promise<{ texto: string; paginas: number }> {
  const viaPdftotext = spawnSync("pdftotext", ["-layout", "-", "-"], {
    input: buffer,
    encoding: "utf8",
    maxBuffer: 24 * 1024 * 1024,
  });
  if (viaPdftotext.status === 0 && viaPdftotext.stdout?.trim()) {
    const paginas =
      viaPdftotext.stdout.match(/p[áa]gina\s+\d+\s+de\s+\d+/gi)?.length ??
      viaPdftotext.stdout.split("\f").filter((p) => p.trim()).length;
    return { texto: viaPdftotext.stdout, paginas: Math.max(1, paginas) };
  }

  const legivel = await extrairTextoLegivelPdf(buffer);
  const paginas =
    legivel.paginas ??
    legivel.texto.split("\f").filter((p) => p.trim()).length;
  return { texto: legivel.texto, paginas: Math.max(1, paginas) };
}
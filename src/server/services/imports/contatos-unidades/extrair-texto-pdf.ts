import {
  extrairTextoLegivelPdf,
  extrairTextoViaPdftotextLayout,
} from "@/lib/importacoes/inadimplencia/extrair-texto-pdf";

export async function extrairTextoPdfContatos(buffer: Buffer): Promise<{ texto: string; paginas: number }> {
  const viaPdftotext = await extrairTextoViaPdftotextLayout(buffer);
  if (viaPdftotext) {
    const paginas =
      viaPdftotext.match(/p[áa]gina\s+\d+\s+de\s+\d+/gi)?.length ??
      viaPdftotext.split("\f").filter((p) => p.trim()).length;
    return { texto: viaPdftotext, paginas: Math.max(1, paginas) };
  }

  const legivel = await extrairTextoLegivelPdf(buffer);
  const paginas =
    legivel.paginas ??
    legivel.texto.split("\f").filter((p) => p.trim()).length;
  return { texto: legivel.texto, paginas: Math.max(1, paginas) };
}
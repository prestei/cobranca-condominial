import "server-only";

import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

/** PDF em disco para reutilizar no envio à Clicksign (gravado ao gerar PDF no download ou no fluxo Clicksign). */
function diretorioTempPdf(): string {
  const custom = process.env.MINUTA_CLICKSIGN_TEMP_DIR?.trim();
  return custom || join(process.cwd(), "temp", "clicksign-minuta");
}

type MetaTemp = { nomeArquivo: string; salvoEm: number };

function caminhos(propostaId: number) {
  const dir = diretorioTempPdf();
  const base = join(dir, `proposta-${propostaId}`);
  return {
    dir,
    pdf: `${base}.pdf`,
    meta: `${base}.json`,
  };
}

export async function removerPdfTempClicksign(propostaId: number): Promise<void> {
  const { pdf, meta } = caminhos(propostaId);
  await Promise.all([unlink(pdf).catch(() => undefined), unlink(meta).catch(() => undefined)]);
}

export async function gravarPdfTempClicksign(
  propostaId: number,
  bytes: ArrayBuffer,
  nomeArquivo: string,
): Promise<{ caminho: string; nomeArquivo: string }> {
  const { dir, pdf, meta } = caminhos(propostaId);
  await mkdir(dir, { recursive: true });
  const nome = nomeArquivo.trim() || `termo-acordo-${propostaId}.pdf`;
  await writeFile(pdf, Buffer.from(bytes));
  await writeFile(meta, JSON.stringify({ nomeArquivo: nome, salvoEm: Date.now() } satisfies MetaTemp));
  return { caminho: pdf, nomeArquivo: nome };
}

export async function lerPdfTempClicksign(
  propostaId: number,
): Promise<{ caminho: string; nomeArquivo: string } | null> {
  try {
    const { pdf, meta } = caminhos(propostaId);
    const metaJson = JSON.parse(await readFile(meta, "utf8")) as MetaTemp;
    await readFile(pdf);
    const nome = metaJson.nomeArquivo?.trim() || `termo-acordo-${propostaId}.pdf`;
    return { caminho: pdf, nomeArquivo: nome };
  } catch {
    return null;
  }
}

/** Lê do disco na hora do upload (evita manter o PDF inteiro em variável antes da chamada). */
export async function pdfTempParaDataUrlBase64(caminhoPdf: string): Promise<string> {
  const bytes = await readFile(caminhoPdf);
  return `data:application/pdf;base64,${bytes.toString("base64")}`;
}
import fs from "node:fs/promises";
import path from "node:path";

const PASTA_RELATIVA = "deploy/runtime/backups";

export async function salvarDumpLocal(buffer: Buffer, nomeArquivo: string): Promise<string> {
  const raiz = process.cwd();
  const pasta = path.join(raiz, PASTA_RELATIVA);
  await fs.mkdir(pasta, { recursive: true });
  const destino = path.join(pasta, nomeArquivo);
  await fs.writeFile(destino, buffer);
  return destino;
}
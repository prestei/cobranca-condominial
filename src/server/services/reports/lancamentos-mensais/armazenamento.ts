import "server-only";

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";

function diretorioBase(): string {
  return path.join(process.cwd(), "data", "lancamentos-mensais");
}

export function sanitizarNomeArquivoPlanilha(nome: string): string {
  const base = nome.trim().split(/[/\\]/).pop() ?? "planilha.xlsx";
  return base.replace(/[^\w.\-()áàâãéèêíìîóòôõúùûçÁÀÂÃÉÈÊÍÌÎÓÒÔÕÚÙÛÇ\s-]/g, "_").slice(0, 180);
}

export function chaveArmazenamentoPlanilha(nomeArquivo: string): string {
  const seguro = sanitizarNomeArquivoPlanilha(nomeArquivo);
  const stamp = new Date().toISOString().slice(0, 10);
  return path.posix.join(stamp, seguro);
}

function caminhoAbsoluto(chave: string): string {
  return path.join(diretorioBase(), ...chave.split("/"));
}

export function hashBufferSha256(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex");
}

export async function salvarPlanilhaLancamentosMensais(chave: string, buffer: Buffer): Promise<void> {
  const destino = caminhoAbsoluto(chave);
  await mkdir(path.dirname(destino), { recursive: true, mode: 0o700 });
  await writeFile(destino, buffer, { mode: 0o600 });
}

export async function lerPlanilhaLancamentosMensais(chave: string): Promise<Buffer> {
  return readFile(caminhoAbsoluto(chave));
}

export function nomeArquivoDaChave(chave: string): string {
  const partes = chave.split("/");
  return partes[partes.length - 1] ?? "planilha-lancamentos-mensais.xlsx";
}
import { spawn } from "node:child_process";
import { gzip } from "node:zlib";
import { promisify } from "node:util";
import { diaOperacionalIso } from "@/lib/backup/config";

const gzipAsync = promisify(gzip);

const MAX_EMAIL_BYTES = 24 * 1024 * 1024;

export type DumpBancoGerado = {
  buffer: Buffer;
  nomeArquivo: string;
  tamanhoBytes: number;
  cabeNoEmail: boolean;
};

function nomeArquivoBackup(agora = new Date()): string {
  const dia = diaOperacionalIso(agora).replace(/-/g, "");
  return `cobranca_condominial_${dia}.sql.gz`;
}

export async function gerarDumpPostgresGzip(agora = new Date()): Promise<DumpBancoGerado> {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error("DATABASE_URL ausente — não é possível gerar dump.");
  }

  const sql = await new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    const stderr: string[] = [];
    const proc = spawn("pg_dump", ["--dbname", databaseUrl, "--no-owner", "--no-acl"], {
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    proc.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
    proc.stderr.on("data", (chunk: Buffer) => stderr.push(chunk.toString("utf8")));
    proc.on("error", (error) => reject(error));
    proc.on("close", (code) => {
      if (code !== 0) {
        const detalhe = stderr.join("").trim();
        reject(new Error(detalhe || `pg_dump encerrou com código ${code}`));
        return;
      }
      resolve(Buffer.concat(chunks));
    });
  });

  const buffer = await gzipAsync(sql);
  const nomeArquivo = nomeArquivoBackup(agora);
  return {
    buffer,
    nomeArquivo,
    tamanhoBytes: buffer.length,
    cabeNoEmail: buffer.length <= MAX_EMAIL_BYTES,
  };
}
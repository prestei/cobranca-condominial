import { appendFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";

export type NivelLogSistema = "erro" | "aviso" | "info";

export type EntradaLogSistema = {
  nivel: NivelLogSistema;
  /** Módulo ou rota, ex.: `api/minuta/download`, `backup-banco`. */
  origem: string;
  mensagem: string;
  detalhe?: string;
};

function caminhoArquivoLogSistema(): string {
  return join(process.cwd(), "logs", "sistema.log");
}

export function formatarDetalheErro(error: unknown): string {
  if (error instanceof Error) {
    const partes = [error.message.trim()];
    if (error.stack?.trim()) partes.push(error.stack.trim());
    return partes.filter(Boolean).join("\n");
  }
  if (typeof error === "string") return error.trim();
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

/** Append em `logs/sistema.log` na raiz do projeto. */
export async function registrarLogSistema(entrada: EntradaLogSistema): Promise<void> {
  const caminho = caminhoArquivoLogSistema();
  const detalhe = entrada.detalhe?.trim();
  const cabecalho = `[${new Date().toISOString()}] [${entrada.nivel.toUpperCase()}] [${entrada.origem}] ${entrada.mensagem.trim()}`;
  const texto = detalhe ? `${cabecalho}\n${detalhe}\n\n` : `${cabecalho}\n`;
  try {
    await mkdir(dirname(caminho), { recursive: true });
    await appendFile(caminho, texto, "utf8");
  } catch {
    console.error("[log-sistema]", entrada.origem, entrada.mensagem, detalhe ?? "");
  }
}

/** Atalho para falhas — use em `catch`, jobs e `console.error` do servidor. */
export function registrarErroSistema(origem: string, error: unknown, contexto?: string): void {
  const detalheErro = formatarDetalheErro(error);
  const detalhe = contexto?.trim() ? `${contexto.trim()}\n${detalheErro}` : detalheErro;
  const mensagem =
    error instanceof Error && error.message.trim()
      ? error.message.trim()
      : contexto?.trim() || "Falha sem mensagem.";
  void registrarLogSistema({ nivel: "erro", origem, mensagem, detalhe });
}
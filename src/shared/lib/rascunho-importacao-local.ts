import type { ModuloWizardImportacao } from "@/lib/importacoes/wizard";
import type { PreviewImportacaoModulo } from "@/shared/types/preview-importacao-modulo";

/** Mesma janela do arquivo temporário no servidor (1 h). */
const RETENCAO_MS = 60 * 60 * 1000;
const CHAVE_BASE = "cobranca.importacao.rascunho";

export type RascunhoImportacaoLocal = {
  v: 1;
  userId: number;
  salvoEm: number;
  moduloWizard: ModuloWizardImportacao;
  step: 0 | 1;
  origem: string;
  nomeArquivo: string;
  processoId: string;
  hashRecebimento: string;
  preview: PreviewImportacaoModulo;
  dataBaseImportacao: string;
  dataHoraPrevia: string;
  linhasIgnoradas: number[];
  cienciaParcial: boolean;
};

function chaveUsuario(userId: number): string {
  return `${CHAVE_BASE}.${userId}`;
}

export function salvarRascunhoImportacaoLocal(
  userId: number,
  rascunho: Omit<RascunhoImportacaoLocal, "v" | "userId" | "salvoEm">,
): void {
  if (typeof localStorage === "undefined" || userId <= 0) return;
  if (rascunho.step !== 1 || !rascunho.preview || !rascunho.processoId.trim()) return;
  if (rascunho.preview.linhas.length > 2_000) return;
  try {
    const payload: RascunhoImportacaoLocal = {
      v: 1,
      userId,
      salvoEm: Date.now(),
      ...rascunho,
    };
    localStorage.setItem(chaveUsuario(userId), JSON.stringify(payload));
  } catch {
    /* quota ou modo privado */
  }
}

export function lerRascunhoImportacaoLocal(userId: number): RascunhoImportacaoLocal | null {
  if (typeof localStorage === "undefined" || userId <= 0) return null;
  try {
    const raw = localStorage.getItem(chaveUsuario(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RascunhoImportacaoLocal;
    if (parsed?.v !== 1 || parsed.userId !== userId) {
      limparRascunhoImportacaoLocal(userId);
      return null;
    }
    if (Date.now() - parsed.salvoEm > RETENCAO_MS) {
      limparRascunhoImportacaoLocal(userId);
      return null;
    }
    if (parsed.step !== 1 || !parsed.preview || !parsed.processoId?.trim()) {
      limparRascunhoImportacaoLocal(userId);
      return null;
    }
    return parsed;
  } catch {
    limparRascunhoImportacaoLocal(userId);
    return null;
  }
}

export function limparRascunhoImportacaoLocal(userId: number): void {
  if (typeof localStorage === "undefined" || userId <= 0) return;
  try {
    localStorage.removeItem(chaveUsuario(userId));
  } catch {
    /* ignore */
  }
}
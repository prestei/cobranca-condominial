import type { RegistroHistoricoCorrecaoPrevia } from "@/shared/types/import-preview-correction";
import type { PreviewImportacaoModulo, ResultadoConfirmacaoModulo } from "@/shared/types/preview-importacao-modulo";

export type LinhaPreviewImportacaoDebito = PreviewImportacaoModulo["linhas"][number] & {
  situacao: "novo" | "atualizacao" | "duplicado" | "erro" | "manual_protegido" | "ignorado" | "revisao";
};

export type PreviewImportacaoDebitos = PreviewImportacaoModulo & {
  linhas: LinhaPreviewImportacaoDebito[];
  amostraValida: LinhaPreviewImportacaoDebito[];
};

export type ResultadoCorrecaoPreviewDebitos = {
  preview: PreviewImportacaoDebitos;
  linha: LinhaPreviewImportacaoDebito;
  historicoCorrecoes: RegistroHistoricoCorrecaoPrevia[];
  correcaoAceita: boolean;
};

export type ResultadoAtribuirCondominioPreviewDebitos = {
  preview: PreviewImportacaoDebitos;
};

export type ResultadoConfirmacaoDebitos = ResultadoConfirmacaoModulo & {
  complementoCadastroCondominios?: ResultadoConfirmacaoModulo["complementoCadastroCondominios"];
};
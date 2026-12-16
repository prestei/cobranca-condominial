import type { DistribuicaoAutomaticaEstrategia } from "@/lib/distribuicao/automatic-strategy-labels";

export type DistribuicaoAutomaticaConfig = {
  ativada: boolean;
  estrategia: DistribuicaoAutomaticaEstrategia;
};

export const CHAVE_APP_SETTING_DISTRIBUICAO_AUTOMATICA = "distribuicao_automatica";

const ESTRATEGIAS_VALIDAS: DistribuicaoAutomaticaEstrategia[] = ["carga", "rodizio", "condominio", "volume"];

export const CONFIG_DISTRIBUICAO_AUTOMATICA_PADRAO: DistribuicaoAutomaticaConfig = {
  ativada: false,
  estrategia: "carga",
};

/** Só liga com `ativada` explícita; qualquer outro caso permanece desligado. */
function interpretarAtivada(raw: unknown): boolean {
  if (raw === true || raw === 1) return true;
  if (raw === false || raw === 0) return false;
  if (typeof raw === "string") {
    const normalizado = raw.trim().toLowerCase();
    if (normalizado === "true" || normalizado === "1") return true;
    if (normalizado === "false" || normalizado === "0") return false;
  }
  return false;
}

/** Interpreta o JSON em `configuracao_app` (fonte de verdade entre workers). */
export function interpretarConfigDistribuicaoAutomatica(valor: unknown): DistribuicaoAutomaticaConfig {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) {
    return { ...CONFIG_DISTRIBUICAO_AUTOMATICA_PADRAO };
  }

  const raw = valor as Record<string, unknown>;
  const estrategiaRaw = raw.estrategia;

  return {
    ativada: interpretarAtivada(raw.ativada),
    estrategia:
      typeof estrategiaRaw === "string" && ESTRATEGIAS_VALIDAS.includes(estrategiaRaw as DistribuicaoAutomaticaEstrategia)
        ? (estrategiaRaw as DistribuicaoAutomaticaEstrategia)
        : CONFIG_DISTRIBUICAO_AUTOMATICA_PADRAO.estrategia,
  };
}
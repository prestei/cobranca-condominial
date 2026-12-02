import type { PropostaNegociacao } from "@/data/catalogo";
import type { ResumoAcordo } from "@/lib/acordos/resumo";

/** Saldo restante em centavos (mesma regra de `calcularResumoAcordo`). */
function saldoEmCentavos(valor: string): number {
  const n = Number(String(valor).replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

/**
 * Proposta com acordo quitado: status Aceita e saldo restante zerado
 * com base apenas em pagamentos Confirmados (T16).
 */
export function propostaAcordoQuitado(
  proposta: PropostaNegociacao,
  resumo: ResumoAcordo | undefined,
): boolean {
  if (proposta.status !== "Aceita") return false;
  if (!resumo) return false;
  return saldoEmCentavos(resumo.saldoRestante) === 0;
}
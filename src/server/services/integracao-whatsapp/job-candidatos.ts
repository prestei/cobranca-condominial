import { sincronizarCandidatosDisparoWhatsapp } from "@/lib/integracao-whatsapp/servico-disparo";
import { obterConfigDisparoWhatsappMemoria } from "@/lib/integracao-whatsapp/config";

/** Verificação diária de candidatos ao disparo automático. */
export const INTERVALO_JOB_DISPARO_WHATSAPP_MS = 60 * 60 * 1000;

let agendado = false;
let emExecucao = false;

export async function executarCicloDisparoWhatsapp() {
  if (emExecucao) return { executou: false as const, motivo: "em_andamento" as const };
  if (!obterConfigDisparoWhatsappMemoria().ativo) {
    return { executou: false as const, motivo: "desativado" as const };
  }
  emExecucao = true;
  try {
    const resultado = await sincronizarCandidatosDisparoWhatsapp();
    if (resultado.atualizados > 0) {
      console.info(`[whatsapp-disparo] ${resultado.atualizados} candidato(s) atualizado(s).`);
    }
    return { executou: true as const, ...resultado };
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : String(error);
    console.error("[whatsapp-disparo] ciclo falhou:", mensagem);
    return { executou: false as const, motivo: "erro" as const, erro: mensagem };
  } finally {
    emExecucao = false;
  }
}

export function agendarJobDisparoWhatsappPeriodico() {
  if (agendado) return;
  if (process.env.NODE_ENV === "test") return;
  agendado = true;

  setTimeout(() => {
    void executarCicloDisparoWhatsapp();
  }, 45_000).unref?.();

  setInterval(() => {
    void executarCicloDisparoWhatsapp();
  }, INTERVALO_JOB_DISPARO_WHATSAPP_MS).unref?.();

  console.info(`[whatsapp-disparo] job agendado a cada ${INTERVALO_JOB_DISPARO_WHATSAPP_MS / 60_000} min.`);
}
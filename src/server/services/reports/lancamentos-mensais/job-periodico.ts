import {
  carregarConfigLancamentosMensais,
  deveExecutarEnvioSemanal,
} from "@/lib/relatorios/lancamentos-mensais/config";
import { publicarPlanilhaLancamentosMensais } from "@/lib/relatorios/lancamentos-mensais/service";
import { registrarErroSistema } from "@/server/lib/log-sistema";

const INTERVALO_MS = 60 * 60 * 1000;

let agendado = false;
let emExecucao = false;

export async function executarCicloLancamentosMensais(): Promise<{
  executou: boolean;
  motivo?: string;
  relatorioId?: number;
}> {
  if (emExecucao) return { executou: false, motivo: "em_andamento" };
  emExecucao = true;
  try {
    const config = await carregarConfigLancamentosMensais();
    if (!deveExecutarEnvioSemanal(config)) {
      return { executou: false, motivo: "fora_do_horario_ou_ja_enviado" };
    }
    const resultado = await publicarPlanilhaLancamentosMensais({ enviarEmail: true });
    console.info(
      `[lancamentos-mensais] planilha #${resultado.relatorio.id} gerada (${resultado.relatorio.quantidadeLinhas} linhas). E-mail: ${resultado.email.enviado ? "ok" : resultado.email.motivo ?? "não"}.`,
    );
    return { executou: true, relatorioId: resultado.relatorio.id };
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : String(error);
    registrarErroSistema("lancamentos-mensais/job", new Error(mensagem), mensagem);
    return { executou: false, motivo: mensagem };
  } finally {
    emExecucao = false;
  }
}

export function agendarLancamentosMensaisPeriodicos(): void {
  if (agendado) return;
  if (process.env.NODE_ENV === "test") return;
  agendado = true;

  setTimeout(() => {
    void executarCicloLancamentosMensais();
  }, 45_000).unref?.();

  setInterval(() => {
    void executarCicloLancamentosMensais();
  }, INTERVALO_MS).unref?.();

  console.info("[lancamentos-mensais] verificação semanal agendada a cada 60 min.");
}

export function resetAgendamentoLancamentosMensaisParaTestes(): void {
  agendado = false;
  emExecucao = false;
}
import {
  carregarConfigBackupBanco,
  deveExecutarBackupDiario,
} from "@/lib/backup/config";
import { executarBackupBancoDatabase } from "@/lib/backup/service";
import { registrarErroSistema } from "@/server/lib/log-sistema";

const INTERVALO_MS = 30 * 60 * 1000;

let agendado = false;
let emExecucao = false;

export async function executarCicloBackupBanco(): Promise<{
  executou: boolean;
  motivo?: string;
  resultado?: Awaited<ReturnType<typeof executarBackupBancoDatabase>>;
}> {
  if (emExecucao) return { executou: false, motivo: "em_andamento" };
  emExecucao = true;
  try {
    const config = await carregarConfigBackupBanco();
    if (!deveExecutarBackupDiario(config)) {
      return { executou: false, motivo: "fora_do_horario_ou_ja_enviado" };
    }
    const resultado = await executarBackupBancoDatabase();
    console.info(
      `[backup-banco] ${resultado.nomeArquivo ?? "?"} (${resultado.tamanhoBytes ?? 0} B). E-mail: ${
        resultado.email.enviado ? "ok" : resultado.email.motivo ?? "não"
      }. Drive: ${resultado.drive.enviado ? "ok" : resultado.drive.motivo ?? "não"}.`,
    );
    return { executou: true, resultado };
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : String(error);
    registrarErroSistema("backup-banco/job", new Error(mensagem), mensagem);
    return { executou: false, motivo: mensagem };
  } finally {
    emExecucao = false;
  }
}

export function agendarBackupBancoPeriodico(): void {
  if (agendado) return;
  if (process.env.NODE_ENV === "test") return;
  if (process.env.BACKUP_BANCO_ATIVO === "0") return;
  agendado = true;

  setTimeout(() => {
    void executarCicloBackupBanco();
  }, 90_000).unref?.();

  setInterval(() => {
    void executarCicloBackupBanco();
  }, INTERVALO_MS).unref?.();

  console.info("[backup-banco] verificação diária agendada a cada 30 min (janela 19h, America/Bahia).");
}

export function resetAgendamentoBackupBancoParaTestes(): void {
  agendado = false;
  emExecucao = false;
}
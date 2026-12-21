/**
 * Execução do backup fora do Next (systemd). Uso: npx tsx deploy/backup-banco-run.ts
 */
import { executarBackupBancoDatabase } from "@/lib/backup/service";

async function main() {
  const resultado = await executarBackupBancoDatabase({ forcar: true });
  if (!resultado.ok) {
    console.error("[backup-banco] falhou:", JSON.stringify(resultado, null, 2));
    process.exit(1);
  }
  console.info("[backup-banco] concluído:", resultado.nomeArquivo);
}

main().catch((error) => {
  console.error("[backup-banco] erro fatal:", error);
  process.exit(1);
});
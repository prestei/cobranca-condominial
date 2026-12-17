#!/usr/bin/env node
/**
 * Define o fuso operacional e os timeouts do undici e executa o comando.
 * Substitui `VAR=valor comando`, que o cmd.exe do Windows não entende.
 */
import { spawn } from "node:child_process";

const comando = process.argv.slice(2);
if (comando.length === 0) {
  console.error("Uso: node scripts/executar-com-fuso.mjs <comando> [args...]");
  process.exit(1);
}

const env = {
  ...process.env,
  TZ: "America/Bahia",
  UNDICI_HEADERS_TIMEOUT: "600000",
  UNDICI_BODY_TIMEOUT: "600000",
};

const filho =
  process.platform === "win32"
    ? spawn(process.env.ComSpec ?? "cmd.exe", ["/d", "/s", "/c", comando.map(escaparCmd).join(" ")], {
        stdio: "inherit",
        env,
      })
    : spawn(comando[0], comando.slice(1), { stdio: "inherit", env });

filho.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 1);
});

filho.on("error", (erro) => {
  console.error(erro.message);
  process.exit(1);
});

function escaparCmd(argumento) {
  if (argumento.length === 0) return '""';
  if (!/[\s"&|<>^%]/.test(argumento)) return argumento;
  return `"${argumento.replaceAll('"', '""')}"`;
}

#!/usr/bin/env node
/**
 * Roda `prisma generate` antes do dev. No Windows, falha com EPERM se outro
 * processo Node já carregou o query engine — nesse caso segue com o client existente.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const clientePrisma = path.join(process.cwd(), "node_modules", ".prisma", "client", "index.js");

function executar(comando, argumentos) {
  return new Promise((resolve) => {
    const env = {
      ...process.env,
      TZ: "America/Bahia",
      UNDICI_HEADERS_TIMEOUT: "600000",
      UNDICI_BODY_TIMEOUT: "600000",
    };
    const filho =
      process.platform === "win32"
        ? spawn(process.env.ComSpec ?? "cmd.exe", ["/d", "/s", "/c", [comando, ...argumentos].join(" ")], {
            stdio: ["ignore", "pipe", "pipe"],
            env,
          })
        : spawn(comando, argumentos, { stdio: ["ignore", "pipe", "pipe"], env });

    let stderr = "";
    filho.stdout?.on("data", (chunk) => process.stdout.write(chunk));
    filho.stderr?.on("data", (chunk) => {
      stderr += chunk;
      process.stderr.write(chunk);
    });
    filho.on("exit", (code) => resolve({ code: code ?? 1, stderr }));
  });
}

const { code, stderr } = await executar("npx", ["prisma", "generate"]);
if (code === 0) process.exit(0);

const engineEmUso =
  /EPERM|operation not permitted/i.test(stderr) &&
  fs.existsSync(clientePrisma);

if (engineEmUso) {
  console.warn(
    "\n[dev] prisma generate não concluiu: o query engine está em uso (outro `npm run dev` ou processo Node).\n" +
      "[dev] Seguindo com o Prisma Client já gerado. Pare o servidor anterior antes de alterar o schema.\n",
  );
  process.exit(0);
}

process.exit(code);
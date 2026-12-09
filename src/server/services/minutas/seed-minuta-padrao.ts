import { readFileSync } from "node:fs";
import path from "node:path";
import { sanitizarHtmlMinuta } from "@/lib/minutas/sanitize-html";

export const SEED_MINUTA_PADRAO_ID = "seed-minuta-padrao-termo-extrajudicial";

export const SEED_MINUTA_PADRAO_TITULO = "Termo de acordo extrajudicial e confissão de dívida";

const htmlPath = path.join(process.cwd(), "data/minutas/termo-acordo-padrao.html");

export function conteudoHtmlMinutaPadraoSeed(): string {
  const bruto = readFileSync(htmlPath, "utf8");
  return sanitizarHtmlMinuta(bruto);
}
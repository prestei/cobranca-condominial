import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const SEED_MINUTA_PADRAO_ID = "seed-minuta-padrao-termo-extrajudicial";
const SEED_MINUTA_PADRAO_TITULO = "Termo de acordo extrajudicial e confissão de dívida";

const htmlPath = path.join(process.cwd(), "data/minutas/termo-acordo-padrao.html");
const html = readFileSync(htmlPath, "utf8").trim();

const dir = path.join(process.cwd(), "prisma/migrations/20261209140000_update_seed_minuta_padrao");
mkdirSync(dir, { recursive: true });

const sql = `-- Atualiza minuta padrão (termo de acordo do escritório)
UPDATE "agreement_minuta_template"
SET
  "titulo" = '${SEED_MINUTA_PADRAO_TITULO.replace(/'/g, "''")}',
  "conteudo_html" = $HTML$${html}$HTML$,
  "atualizado_em" = CURRENT_TIMESTAMP
WHERE "id" = '${SEED_MINUTA_PADRAO_ID}';
`;

writeFileSync(path.join(dir, "migration.sql"), sql, "utf8");
console.log("migration.sql gerado em", dir);
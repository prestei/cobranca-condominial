/**
 * Exclui um template na Meta via assistente (não envia mensagem a condôminos).
 *
 * Uso:
 *   npx tsx scripts/excluir-template-meta-disparo.mts
 *   npx tsx scripts/excluir-template-meta-disparo.mts --connection-id=d9a6989d-f180-41f1-8af2-280488cd6818
 *
 * Requer assistente com POST /api/integrations/v1/whatsapp/templates/delete publicado.
 */
const TEMPLATE_NAME = "cobranca_prazo_mxxbcq6o";

const BASE = (process.env.WHATSAPP_ASSISTANT_API_URL ?? "").trim().replace(/\/+$/, "");
const SECRET = (process.env.WHATSAPP_ASSISTANT_INTEGRATION_SECRET ?? "").trim();

const connectionArg = process.argv.find((a) => a.startsWith("--connection-id="));
const connectionId = connectionArg?.split("=")[1]?.trim();

if (!BASE || !SECRET) {
  console.error("Configure WHATSAPP_ASSISTANT_API_URL e WHATSAPP_ASSISTANT_INTEGRATION_SECRET");
  process.exit(1);
}

const res = await fetch(`${BASE}/api/integrations/v1/whatsapp/templates/delete`, {
  method: "POST",
  headers: {
    Authorization: `Bearer ${SECRET}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    name: TEMPLATE_NAME,
    ...(connectionId ? { connection_id: connectionId } : {}),
  }),
});

const body = (await res.json().catch(() => ({}))) as { success?: boolean; message?: string; error?: string };
if (!res.ok) {
  const detalhe = body.message ?? body.error ?? res.status;
  if (res.status === 404 && typeof detalhe === "string" && detalhe.includes("Cannot POST")) {
    console.error(
      "O assistente em produção ainda não expõe POST /templates/delete. Publique a versão atual do whatsapp-assistant e tente de novo.",
    );
  } else {
    console.error("Falha ao excluir template:", detalhe);
  }
  process.exit(1);
}

console.log("Template excluído na Meta:", TEMPLATE_NAME, body);
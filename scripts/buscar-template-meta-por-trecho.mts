/**
 * Lista templates na Meta (via assistente) e imprime os que contêm um trecho no body.
 *
 * Uso:
 *   npx tsx scripts/buscar-template-meta-por-trecho.mts "parcelas de acordo dos meses de 07/2026"
 */
const BASE = (process.env.WHATSAPP_ASSISTANT_API_URL ?? "").trim().replace(/\/+$/, "");
const SECRET = (process.env.WHATSAPP_ASSISTANT_INTEGRATION_SECRET ?? "").trim();
const needle = (process.argv[2] ?? "").trim().toLowerCase();

if (!BASE || !SECRET) {
  console.error("Configure WHATSAPP_ASSISTANT_API_URL e WHATSAPP_ASSISTANT_INTEGRATION_SECRET");
  process.exit(1);
}
if (!needle) {
  console.error("Informe o trecho a buscar como argumento.");
  process.exit(1);
}

async function request<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { Authorization: `Bearer ${SECRET}` },
  });
  const data = (await res.json().catch(() => ({}))) as T;
  if (!res.ok) {
    console.error("HTTP", res.status, path, data);
    process.exit(1);
  }
  return data;
}

type Template = { name: string; status: string; body: string; language?: string };
type Conn = { id: string; connected: boolean; verified_name: string | null; display_phone: string | null };

async function listTemplates(connectionId?: string) {
  const params = new URLSearchParams({ sync: "1" });
  if (connectionId) params.set("connection_id", connectionId);
  const raw = await request<Template[] | { templates?: Template[] }>(
    `/api/integrations/v1/whatsapp/templates?${params}`,
  );
  return Array.isArray(raw) ? raw : (raw.templates ?? []);
}

function bodyMatches(body: string) {
  return body.toLowerCase().includes(needle);
}

async function main() {
  const conn = await request<{ conexoes?: Conn[] }>("/api/integrations/v1/whatsapp/connection");
  const contas = (conn.conexoes ?? []).filter((c) => c.connected);
  console.log(`Contas conectadas: ${contas.length}`);

  const matches: Array<{ name: string; status: string; connection_id: string; body: string }> = [];

  for (const conta of contas) {
    const templates = await listTemplates(conta.id);
    for (const t of templates) {
      const body = t.body ?? "";
      if (bodyMatches(body)) {
        matches.push({
          name: t.name,
          status: t.status,
          connection_id: conta.id,
          body,
        });
      }
    }
  }

  const semConexao = await listTemplates();
  for (const t of semConexao) {
    const body = t.body ?? "";
    if (bodyMatches(body)) {
      matches.push({
        name: t.name,
        status: t.status,
        connection_id: "",
        body,
      });
    }
  }

  const uniq = new Map<string, (typeof matches)[number]>();
  for (const m of matches) {
    uniq.set(`${m.connection_id}\0${m.name}`, m);
  }

  if (uniq.size === 0) {
    console.log("Nenhum template encontrado com esse trecho.");
    return;
  }

  for (const m of uniq.values()) {
    console.log("---");
    console.log("name:", m.name);
    console.log("status:", m.status);
    console.log("connection_id:", m.connection_id || "(padrão)");
    console.log("body (início):", m.body.slice(0, 400));
  }
}

void main();
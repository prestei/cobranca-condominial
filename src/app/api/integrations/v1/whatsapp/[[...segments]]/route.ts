import { validarBearerIntegracaoWhatsapp } from "@/lib/integracao-whatsapp-externa/autenticacao-bearer";
import { despacharWorkerWhatsappExterno } from "@/lib/integracao-whatsapp-externa/servico-worker-externo";

type RouteContext = { params: Promise<{ segments?: string[] }> };

async function handle(request: Request, context: RouteContext) {
  const denied = validarBearerIntegracaoWhatsapp(request);
  if (denied) return denied;

  const { segments } = await context.params;
  const pathSegments = segments ?? [];
  const body =
    request.method === "POST" || request.method === "PATCH"
      ? await request.json().catch(() => ({}))
      : undefined;

  return despacharWorkerWhatsappExterno(request.method, pathSegments, body);
}

export async function GET(request: Request, context: RouteContext) {
  return handle(request, context);
}

export async function POST(request: Request, context: RouteContext) {
  return handle(request, context);
}
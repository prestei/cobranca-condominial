import "server-only";

import { timingSafeEqual } from "crypto";

function readBearerToken(request: Request): string | null {
  const auth = request.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return null;
  const token = auth.slice("Bearer ".length).trim();
  return token || null;
}

function secretsMatch(expected: string, provided: string): boolean {
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(provided, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function integrationSecretExpected(): string {
  return (process.env.WHATSAPP_ASSISTANT_INTEGRATION_SECRET ?? "").trim();
}

/** Valida Bearer M2M — mesma credencial usada no assistente (`WHATSAPP_INTEGRATION_SECRET`). */
export function validarBearerIntegracaoWhatsapp(request: Request): Response | null {
  const expected = integrationSecretExpected();
  if (!expected) {
    return Response.json(
      {
        error: "integration_not_configured",
        message: "Worker externo WhatsApp não configurado (WHATSAPP_ASSISTANT_INTEGRATION_SECRET).",
      },
      { status: 503 },
    );
  }

  const token = readBearerToken(request);
  if (!token || !secretsMatch(expected, token)) {
    return Response.json(
      { error: "invalid_integration_secret", message: "Credencial de integração inválida." },
      { status: 401 },
    );
  }

  return null;
}
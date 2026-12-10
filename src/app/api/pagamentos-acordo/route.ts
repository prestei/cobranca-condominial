import { isErrorResponse, requireSession } from "@/lib/api/require-auth";
import { requirePropostaLer } from "@/lib/api/require-proposta-auth";
import { listAgreementPayments } from "@/lib/db/repositories/negotiation-repository";

/** Pagamentos de acordo no escopo do usuário (lista para composição na UI). */
export async function GET() {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePropostaLer(session);
  if (denied) return denied;

  const pagamentosAcordo = await listAgreementPayments();
  return Response.json({ pagamentosAcordo });
}
import { createSession, getSession } from "@/lib/auth/session";
import { resolverPermissoesUsuario } from "@/lib/permissions/access";
import type { PermissoesCargo } from "@/lib/permissions/modulos";
import { permissoesVazias, serializarPermissoes } from "@/lib/permissions/parse";

function permissoesIguais(atual: PermissoesCargo | undefined, frescas: PermissoesCargo) {
  return serializarPermissoes(atual ?? permissoesVazias()) === serializarPermissoes(frescas);
}

export async function GET() {
  const user = await getSession();
  if (!user) {
    return Response.json({ user: null, permissoes: null });
  }
  const permissoes = await resolverPermissoesUsuario(user.userId);
  // Atualiza o JWT só quando o cargo mudou — evita assinar cookie a cada poll da UI.
  if (!permissoesIguais(user.permissoes, permissoes)) {
    await createSession({
      userId: user.userId,
      email: user.email,
      nome: user.nome,
      cargoId: user.cargoId,
      permissoes,
    });
  }
  return Response.json({
    user: {
      userId: user.userId,
      email: user.email,
      nome: user.nome,
      cargoId: user.cargoId,
    },
    permissoes,
  });
}

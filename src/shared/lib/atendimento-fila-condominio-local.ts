const CHAVE = "cobranca.atendimentos.fila.condominio";

function chaveUsuario(userId: number) {
  return `${CHAVE}.${userId}`;
}

/** Último condomínio escolhido na fila de atendimentos (por usuário). */
export function lerCondominioFilaAtendimentoSalvo(userId: number): number | null {
  if (typeof localStorage === "undefined" || !Number.isFinite(userId) || userId <= 0) return null;
  try {
    const raw = localStorage.getItem(chaveUsuario(userId));
    if (!raw) return null;
    const id = Number(raw);
    return Number.isFinite(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}

export function salvarCondominioFilaAtendimento(userId: number, condominioId: number) {
  if (typeof localStorage === "undefined" || !Number.isFinite(userId) || userId <= 0) return;
  if (!Number.isFinite(condominioId) || condominioId <= 0) return;
  try {
    localStorage.setItem(chaveUsuario(userId), String(condominioId));
  } catch {
    // quota / modo privado
  }
}
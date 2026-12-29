import type { AcaoPermissao, ModuloPermissao, PermissoesCargo } from "@/lib/permissions/modulos";

export function temPermissao(permissoes: PermissoesCargo, modulo: ModuloPermissao, acao: AcaoPermissao): boolean {
  return permissoes[modulo]?.[acao] === true;
}

/** Administradora (gestão de colaboradores) — vê e acessa todos os módulos do menu. */
export function ehAdministradora(permissoes: PermissoesCargo): boolean {
  return temPermissao(permissoes, "usuarios", "criar");
}

/**
 * Atendente de cobrança: fila e palitagem restritas à carteira RE vigente.
 * Advogado e gestão não usam esse recorte (escopo por condomínio ou carteira completa).
 *
 * Atendente consulta condomínios/unidades (`condominios.ler`) sem ver a fila da equipe —
 * alinhado a `resolverPerfilOperacional` (advogado = `juridico.ler` + `condominios.ler`).
 */
export function usuarioRestritoCarteiraVigente(permissoes: PermissoesCargo): boolean {
  if (ehAdministradora(permissoes)) return false;
  if (temPermissao(permissoes, "juridico", "ler") && temPermissao(permissoes, "condominios", "ler")) {
    return false;
  }
  return temPermissao(permissoes, "atendimentos", "ler");
}

/** Palitagem e nova proposta a partir da fila de atendimentos. */
export function podeRegistrarPalitagemNaFila(permissoes: PermissoesCargo): boolean {
  return temPermissao(permissoes, "atendimentos", "criar");
}

export function podeNovaPropostaNaFila(permissoes: PermissoesCargo): boolean {
  return (
    temPermissao(permissoes, "atendimentos", "criar") || temPermissao(permissoes, "negociacoes", "criar")
  );
}

export function podeSolicitarJuridicoNaFila(permissoes: PermissoesCargo): boolean {
  return temPermissao(permissoes, "juridico", "criar");
}

/** Encaminhamento jurídico nasce como Encaminhado (sem aguardar aprovação da gestão). */
export function encaminhamentoJuridicoImediato(permissoes: PermissoesCargo): boolean {
  if (ehAdministradora(permissoes)) return true;
  return (
    temPermissao(permissoes, "juridico", "criar") &&
    temPermissao(permissoes, "juridico", "editar") &&
    temPermissao(permissoes, "condominios", "ler")
  );
}

/** Mesma regra da API de propostas e da página `/negociacoes`. */
export function podeLerNegociacoes(permissoes: PermissoesCargo): boolean {
  return (
    temPermissao(permissoes, "negociacoes", "ler") ||
    temPermissao(permissoes, "atendimentos", "ler") ||
    ehAdministradora(permissoes)
  );
}

/** Item do menu lateral / entrada em ROTAS_MODULO. */
export function podeVerModuloNoMenu(
  permissoes: PermissoesCargo,
  modulo: ModuloPermissao,
  href?: string,
): boolean {
  if (ehAdministradora(permissoes)) return true;
  if (modulo === "negociacoes" || href === "/negociacoes") {
    return podeLerNegociacoes(permissoes);
  }
  return temPermissao(permissoes, modulo, "ler");
}

export function podeAcessarRota(permissoes: PermissoesCargo, modulo: ModuloPermissao): boolean {
  if (ehAdministradora(permissoes)) return true;
  if (modulo === "negociacoes") {
    return podeLerNegociacoes(permissoes);
  }
  return temPermissao(permissoes, modulo, "ler");
}

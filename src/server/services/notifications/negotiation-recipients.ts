import { condominioAtendeAdvogado, type Cadastros, type PropostaNegociacao } from "@/data/catalogo";
import { loadCadastrosForScope, loadFullOperationalCadastros } from "@/lib/db/cadastros-scope";
import { listUsers } from "@/lib/db/repositories/identity-repository";
import { openAssignmentForUnit } from "@/lib/db/service-context";
import { temPermissao } from "@/lib/permissions/check";
import { permissoesDoUsuarioId } from "@/lib/permissions/access";

/** Mesma regra de recebimento de alertas de negociação (in-app e push). */
export async function destinatarioPodeReceberAlertaNegociacao(userId: number): Promise<boolean> {
  const cadastros = await loadCadastrosForScope();
  const perm = permissoesDoUsuarioId(userId, cadastros);
  if (temPermissao(perm, "negociacoes", "ler")) return true;
  if (temPermissao(perm, "atendimentos", "ler")) return true;
  return temPermissao(perm, "usuarios", "criar");
}

function idsAdministracao(cadastros: Cadastros): number[] {
  return cadastros.usuarios
    .filter((item) => item.ativo !== false)
    .filter((item) => temPermissao(permissoesDoUsuarioId(item.id, cadastros), "usuarios", "criar"))
    .map((item) => item.id);
}

/**
 * Autor, carteira vigente, advogado da proposta, todos os advogados do condomínio e administração.
 * Alinhado ao escopo de listagem em `/negociacoes` para o painel do advogado.
 */
export async function destinatariosAlertaNegociacao(proposta: PropostaNegociacao): Promise<number[]> {
  const cadastros = await loadFullOperationalCadastros();
  const candidatos = new Set<number>();
  if (proposta.usuarioId) candidatos.add(proposta.usuarioId);
  if (proposta.advogadoResponsavelId) candidatos.add(proposta.advogadoResponsavelId);

  const condominio = cadastros.condominios.find((item) => item.id === proposta.condominioId);
  const usuarios = await listUsers();
  const ativos = usuarios.filter((item) => item.ativo !== false);
  for (const usuario of ativos) {
    if (condominio && condominioAtendeAdvogado(condominio, usuario.nome)) {
      candidatos.add(usuario.id);
    }
  }

  const vigente = await openAssignmentForUnit(proposta.unidadeId);
  if (vigente?.atendenteId) candidatos.add(vigente.atendenteId);

  for (const adminId of idsAdministracao(cadastros)) {
    candidatos.add(adminId);
  }

  const elegiveis: number[] = [];
  for (const id of candidatos) {
    if (!ativos.some((item) => item.id === id)) continue;
    if (!(await destinatarioPodeReceberAlertaNegociacao(id))) continue;
    if (!elegiveis.includes(id)) elegiveis.push(id);
  }
  return elegiveis;
}
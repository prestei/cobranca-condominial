import type { Condominio, Usuario } from "@/data/catalogo";

/** IDs de condomínios cujo array `advogados` contém o nome (apenas catálogo já carregado no cliente). */
export function idsCondominiosDoAdvogadoNoCadastro(condominios: Condominio[], nomeAdvogado: string): number[] {
  const alvo = nomeAdvogado.trim();
  if (!alvo) return [];
  return condominios.filter((item) => item.advogados.includes(alvo)).map((item) => item.id);
}

/** Dados de colaborador expostos pela API (sem senha). */
export type UsuarioPublico = Omit<Usuario, "senha">;

export function usuarioParaResposta(usuario: Usuario): UsuarioPublico {
  const { senha: _senha, ...publico } = usuario;
  return publico;
}

/** Mescla resposta da API com senha local (não trafegada). */
export function usuarioPublicoParaCatalogo(publico: UsuarioPublico, senhaAnterior = ""): Usuario {
  return { ...publico, senha: senhaAnterior };
}

export type ResultadoSyncUsuarios = { ok: true } | { ok: false; error: string };

/** Confirma que a API de colaboradores responde (sem espelho local de cadastro). */
export async function garantirUsuariosPersistidosNoServidor(): Promise<ResultadoSyncUsuarios> {
  const response = await fetch("/api/usuarios", { credentials: "same-origin" });
  if (!response.ok) {
    return { ok: false, error: "Não foi possível carregar os colaboradores do servidor." };
  }
  return { ok: true };
}

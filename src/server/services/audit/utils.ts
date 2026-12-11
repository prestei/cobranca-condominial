import type { Cadastros, Usuario } from "@/data/catalogo";
import { codigoReDoUsuario, identificadorColaboradorPorId } from "@/lib/colaboradores/re";

/** Rótulo de autor a partir de um snapshot de cadastros (UI ou servidor). */
export function rotuloAutorAuditoria(usuarioId: number | string, cadastros: Cadastros): string {
  const numeric = Number(usuarioId);
  if (!usuarioId || Number.isNaN(numeric)) return "—";
  return identificadorColaboradorPorId(numeric, cadastros);
}

export function usuarioCorrespondeFiltroAutor(
  usuarioId: string,
  filtro: { usuarioId?: number; reOuNome?: string },
  cadastros: Cadastros,
): boolean {
  if (filtro.usuarioId !== undefined && Number(usuarioId) === filtro.usuarioId) return true;
  const busca = filtro.reOuNome?.trim().toLocaleLowerCase("pt-BR") ?? "";
  if (!busca) return true;

  const numeric = Number(usuarioId);
  if (Number.isFinite(numeric) && String(numeric).includes(busca)) return true;

  const usuario = cadastros.usuarios.find((item: Usuario) => item.id === numeric);
  if (!usuario) return false;

  const re = codigoReDoUsuario(usuario);
  const haystack = [usuario.nome, usuario.codigo, re ?? ""].join(" ").toLocaleLowerCase("pt-BR");
  return haystack.includes(busca);
}

export function parseDataFiltro(value: string | undefined): Date | null {
  const texto = value?.trim();
  if (!texto) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  if (!match) return null;
  const [, ano, mes, dia] = match;
  const data = new Date(Number(ano), Number(mes) - 1, Number(dia));
  if (Number.isNaN(data.getTime())) return null;
  return data;
}

export function inicioDiaIso(data: Date): string {
  const copy = new Date(data);
  copy.setHours(0, 0, 0, 0);
  return copy.toISOString();
}

export function fimDiaIso(data: Date): string {
  const copy = new Date(data);
  copy.setHours(23, 59, 59, 999);
  return copy.toISOString();
}

export function registroDentroDoPeriodo(dataHora: string, dataDe?: string, dataAte?: string): boolean {
  const inicio = parseDataFiltro(dataDe);
  const fim = parseDataFiltro(dataAte);
  if (!inicio && !fim) return true;
  const instante = dataHora.trim();
  if (!instante) return false;
  if (inicio && instante < inicioDiaIso(inicio)) return false;
  if (fim && instante > fimDiaIso(fim)) return false;
  return true;
}

function normalizarNomeCampoAuditoria(campo: string): string {
  return campo.trim().toLowerCase().replaceAll(" ", "_");
}

/** Abertura/fechamento de período já consta em `unidade_periodo_inadimplencia` — não exibir em linhas do tempo nem em `/auditoria`. */
export function auditoriaSomentePeriodoInadimplencia(camposAlterados: string): boolean {
  const campos = camposAlterados
    .split(",")
    .map(normalizarNomeCampoAuditoria)
    .filter(Boolean);
  return campos.length > 0 && campos.every((campo) => campo === "periodo_inadimplencia");
}

export function auditoriaAberturaFechamentoPeriodoInadimplencia(registro: {
  entidade: string;
  acao: string;
  camposAlterados: string;
  dadosNovos?: string;
}): boolean {
  if (registro.entidade !== "unit" || registro.acao !== "UPDATE") return false;
  if (auditoriaSomentePeriodoInadimplencia(registro.camposAlterados)) return true;
  if (registro.camposAlterados.trim()) return false;
  try {
    const parsed = JSON.parse(registro.dadosNovos ?? "") as Record<string, unknown>;
    const chaves = Object.keys(parsed);
    if (chaves.length === 1 && chaves[0] === "periodoInadimplencia") return true;
    return chaves.length === 1 && chaves[0] === "fimEm";
  } catch {
    return false;
  }
}

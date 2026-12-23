import type { EstiloUnidadeComposicaoIa } from "@/lib/importacoes/inadimplencia/perfil-layout-inadimplencia-ia";
import { ESTILOS_UNIDADE_COMPOSICAO_IA } from "@/lib/importacoes/inadimplencia/perfil-layout-inadimplencia-ia";
import {
  removerRotuloEmpreendimentoPrefixoNome,
  rotuloPareceEmpreendimento,
  separarRotuloEmpreendimentoENome,
} from "@/lib/importacoes/rotulo-empreendimento-relatorio-pdf";

const REGEX_MOEDA = /-?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}/g;

export type OpcoesMatchUnidadeComposicao = {
  estilosPermitidos?: EstiloUnidadeComposicaoIa[];
};

/** Unidade simples, bloco+apto ou código alfanumérico, com traço antes do responsável. */
const REGEX_UNIDADE_CLASSICO =
  /^(?:(?:unidade|apto|apartamento|sala)\s*:?\s*)?(?:([A-Z]{1,4}-\d{2,6})|(\d{2,6})-(\d{1,4})|(\d{2,6})\s+(\d{1,4})|(\d{2,6}))\s*[-–—]\s*(.*)$/i;

/** Ex.: `0502 Central Park - Luís Carlos` (número + rótulo com letras + responsável). */
const REGEX_UNIDADE_NUMERO_ROTULO_TEXTO =
  /^(?:(?:unidade|apto|apartamento|sala|lote|quadra)\s*:?\s*)?(\d{2,6})\s+([\p{L}][\p{L}0-9\s'.()/,-]*)\s+[-–—]\s+(.+)$/iu;

/** Mesmo padrão acima quando o PDF perde o traço entre rótulo e responsável (`0701 Hyde Park EDUARDO…`). */
const REGEX_UNIDADE_NUMERO_ROTULO_RESTO =
  /^(?:(?:unidade|apto|apartamento|sala|lote|quadra)\s*:?\s*)?(\d{2,6})\s+(.+)$/iu;

/** Linha só com o código da unidade (responsável na linha seguinte, padrão comum em PDF). */
const REGEX_UNIDADE_SOMENTE_CODIGO =
  /^(?:(?:unidade|apto|apartamento|sala|lote|quadra)\s*:?\s*)?(?:([A-Z]{1,4}-\d{2,6})|(\d{2,6}))$/i;

/** Último recurso: texto à esquerda do traço que pareça identificador de unidade. */
const REGEX_UNIDADE_GENERICO_TRACO =
  /^([\p{L}0-9][\p{L}0-9\s'.()/,-]{1,58}?)\s+[-–—]\s+([\p{L}][\p{L}\s'.()-]{2,80})$/u;

function compactar(linha: string): string {
  return linha.replace(/\t+/g, " ").replace(/\s+/g, " ").trim();
}

function linhaPareceLinhaFinanceira(s: string): boolean {
  const encontrados = [...s.matchAll(REGEX_MOEDA)];
  if (encontrados.length < 4) return false;
  let inicio = s.length;
  let quantidade = 0;
  for (let i = encontrados.length - 1; i >= 0; i -= 1) {
    const item = encontrados[i];
    if (item.index == null) break;
    const fim = item.index + item[0].length;
    if (s.slice(fim, inicio).trim() !== "") break;
    inicio = item.index;
    quantidade += 1;
  }
  return quantidade >= 4;
}

function codigoUnidadeClassico(match: RegExpMatchArray): string {
  if (match[1]) return match[1].toUpperCase();
  if (match[2] && match[3]) return `${match[2]}-${match[3]}`;
  if (match[4] && match[5]) return `${match[4]}-${match[5]}`;
  if (match[6]) return match[6];
  return "";
}

/** No relatório W002C o número à esquerda (ex. 0803) é o código da unidade; o texto no meio costuma ser lote/empreendimento. */
function codigoNumericoUnidadeRelatorio(numero: string): string {
  return numero.trim();
}

function normalizarCodigoGenerico(esquerda: string): string {
  const s = esquerda.trim().replace(/\s+/g, " ");
  const numeroComNome = s.match(/^(\d{2,6})\s+(.+)$/);
  if (numeroComNome) return codigoNumericoUnidadeRelatorio(numeroComNome[1]);
  const blocoApto = s.match(/^(\d{2,6})\s+(\d{1,4})$/);
  if (blocoApto) return `${blocoApto[1]}-${blocoApto[2]}`;
  return s.replace(/\s+/g, "-");
}

function responsavelValido(responsavel: string): boolean {
  const r = responsavel.trim();
  if (r.length < 3) return false;
  if (/\d{2}\/\d{2,4}/.test(r)) return false;
  if (linhaPareceLinhaFinanceira(r)) return false;
  return true;
}

function separarRotuloEmpreendimentoEResponsavel(resto: string): { rotulo: string; responsavel: string } | null {
  const separado = separarRotuloEmpreendimentoENome(resto, responsavelValido);
  if (!separado) return null;
  return { rotulo: separado.rotulo, responsavel: separado.nome };
}

/** Remove prefixo de empreendimento (família composição Superlógica — ex. Moradas do Parque II). */
export function extrairResponsavelDeLinhaComRotuloEmpreendimento(linha: string): string {
  return removerRotuloEmpreendimentoPrefixoNome(linha, responsavelValido);
}

function rotuloGenericoRejeitado(esquerda: string): boolean {
  const s = compactar(esquerda);
  if (!s || s.length > 70) return true;
  if (/^(emitido|inadimpl|valores|venc|comp|descri|condom[ií]nio|total|p[áa]gina|tipo|status|composi)/i.test(s)) {
    return true;
  }
  if (/\b(ltda|www\.|@|data\s+base)\b/i.test(s)) return true;
  if (/^\d{2}\/\d{2}(\/\d{2,4})?/.test(s)) return true;
  if (linhaPareceLinhaFinanceira(s)) return true;
  if (/^[A-Z]{1,4}\d[A-Z0-9]{0,8}\s+CONDOM/i.test(s)) return true;
  return false;
}

export function linhaPareceCabecalhoUnidadeComposicao(
  linha: string,
  opcoes?: OpcoesMatchUnidadeComposicao,
): boolean {
  return matchUnidadeRelatorioComposicao(linha, opcoes) !== null;
}

function permiteEstilo(estilo: EstiloUnidadeComposicaoIa, opcoes?: OpcoesMatchUnidadeComposicao): boolean {
  const lista = opcoes?.estilosPermitidos;
  if (!lista?.length) return true;
  return lista.includes(estilo);
}

function matchClassico(s: string): { codigo: string; responsavel: string } | null {
  const classico = s.match(REGEX_UNIDADE_CLASSICO);
  if (!classico) return null;
  const responsavel = (classico[7] ?? "").trim();
  if (!responsavelValido(responsavel) && responsavel.length > 0) return null;
  const codigo = codigoUnidadeClassico(classico);
  if (!codigo) return null;
  if (responsavel.length >= 3) return { codigo, responsavel };
  return { codigo, responsavel: "" };
}

function matchNumeroRotulo(s: string): { codigo: string; responsavel: string } | null {
  const nomeado = s.match(REGEX_UNIDADE_NUMERO_ROTULO_TEXTO);
  if (nomeado) {
    const responsavel = (nomeado[3] ?? "").trim();
    if (!responsavelValido(responsavel)) return null;
    const rotulo = (nomeado[2] ?? "").trim();
    if (!/\p{L}/u.test(rotulo)) return null;
    return { codigo: codigoNumericoUnidadeRelatorio(nomeado[1]), responsavel };
  }

  const semTraco = s.match(REGEX_UNIDADE_NUMERO_ROTULO_RESTO);
  if (!semTraco) return null;
  const separado = separarRotuloEmpreendimentoEResponsavel(semTraco[2] ?? "");
  if (!separado) return null;
  return { codigo: codigoNumericoUnidadeRelatorio(semTraco[1]), responsavel: separado.responsavel };
}

function matchSomenteCodigo(s: string): { codigo: string; responsavel: string } | null {
  const somenteCodigo = s.match(REGEX_UNIDADE_SOMENTE_CODIGO);
  if (!somenteCodigo) return null;
  const codigo = somenteCodigo[1] ? somenteCodigo[1].toUpperCase() : somenteCodigo[2];
  if (!codigo) return null;
  return { codigo, responsavel: "" };
}

function matchGenerico(s: string): { codigo: string; responsavel: string } | null {
  const generico = s.match(REGEX_UNIDADE_GENERICO_TRACO);
  if (!generico) return null;
  const esquerda = (generico[1] ?? "").trim();
  const responsavel = (generico[2] ?? "").trim();
  if (rotuloPareceEmpreendimento(esquerda) && !/\d/.test(esquerda)) return null;
  if (rotuloGenericoRejeitado(esquerda) || !responsavelValido(responsavel)) return null;
  const codigo = normalizarCodigoGenerico(esquerda);
  if (!codigo || codigo.length < 2) return null;
  return { codigo, responsavel };
}

const MATCHERS_ESTILO: Record<
  EstiloUnidadeComposicaoIa,
  (s: string) => { codigo: string; responsavel: string } | null
> = {
  classico_traco: matchClassico,
  numero_rotulo_traco: matchNumeroRotulo,
  somente_codigo: matchSomenteCodigo,
  generico_traco: matchGenerico,
};

export function matchUnidadeRelatorioComposicao(
  linha: string,
  opcoes?: OpcoesMatchUnidadeComposicao,
): { codigo: string; responsavel: string } | null {
  const s = compactar(linha);
  if (!s || linhaPareceLinhaFinanceira(s)) return null;

  const ordem = opcoes?.estilosPermitidos?.length
    ? opcoes.estilosPermitidos
    : [...ESTILOS_UNIDADE_COMPOSICAO_IA];

  for (const estilo of ordem) {
    if (!permiteEstilo(estilo, opcoes)) continue;
    const resultado = MATCHERS_ESTILO[estilo](s);
    if (resultado) return resultado;
  }

  return null;
}
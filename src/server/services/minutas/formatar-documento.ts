import { formatarMoeda } from "@/data/catalogo";
import { formatarCpfCnpjInput } from "@/lib/documento-input";

/** Moeda nas cláusulas (a)/(b): R$ colado ao valor, com milhar (ex.: R$1.151,56). */
export function formatarMoedaMinuta(valor: string): string {
  const formatado = formatarMoeda(valor);
  if (formatado === "—") return formatado;
  return formatado.replace(/\u00a0/g, " ").replace(/^R\$\s+/, "R$");
}

function segmentoNomeArquivoMinuta(valor: string): string {
  const normalizado = valor
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (!normalizado) return "sem-nome";
  return normalizado.length > 50 ? normalizado.slice(0, 50) : normalizado;
}

/** Nome base no Drive/download: termo-acordo_condominio_unidade_AAAA-MM-DD */
export function montarTituloBaseArquivoMinuta(
  variaveis: Record<string, string | undefined>,
  dataIso: string,
): string {
  const condominio = segmentoNomeArquivoMinuta(variaveis.CREDOR_NOME?.trim() ?? "");
  const unidade = segmentoNomeArquivoMinuta(variaveis.UNIDADE?.trim() ?? "");
  const data = /^\d{4}-\d{2}-\d{2}$/.test(dataIso.trim()) ? dataIso.trim().slice(0, 10) : "sem-data";
  return `termo-acordo_${condominio}_${unidade}_${data}`;
}

/** CPF com máscara 000.000.000-00; devolve o valor original se não tiver 11 dígitos. */
export function formatarCpfExibicao(valor: string): string {
  const digitos = valor.replace(/\D/g, "");
  if (digitos.length !== 11) return valor.trim();
  return formatarCpfCnpjInput(digitos);
}
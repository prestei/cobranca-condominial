import { formatarMoeda } from "@/data/catalogo";
import { formatarCpfCnpjInput } from "@/lib/documento-input";

/** Moeda nas cláusulas (a)/(b): R$ colado ao valor, com milhar (ex.: R$1.151,56). */
export function formatarMoedaMinuta(valor: string): string {
  const formatado = formatarMoeda(valor);
  if (formatado === "—") return formatado;
  return formatado.replace(/\u00a0/g, " ").replace(/^R\$\s+/, "R$");
}

/** CPF com máscara 000.000.000-00; devolve o valor original se não tiver 11 dígitos. */
export function formatarCpfExibicao(valor: string): string {
  const digitos = valor.replace(/\D/g, "");
  if (digitos.length !== 11) return valor.trim();
  return formatarCpfCnpjInput(digitos);
}
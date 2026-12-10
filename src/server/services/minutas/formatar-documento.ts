/** CPF com máscara 000.000.000-00; devolve o valor original se não tiver 11 dígitos. */
export function formatarCpfExibicao(valor: string): string {
  const digitos = valor.replace(/\D/g, "");
  if (digitos.length !== 11) return valor.trim();
  return `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9)}`;
}
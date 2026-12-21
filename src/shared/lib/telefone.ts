/** Dígitos do telefone BR (máx. 11: DDD + número). Aceita E.164 com DDI 55. */
export function digitosTelefone(valor: string) {
  let digitos = valor.replace(/\D/g, "");
  if (digitos.startsWith("55") && digitos.length >= 12) {
    const semDdi = digitos.slice(2);
    if (semDdi.length >= 10 && semDdi.length <= 11) {
      digitos = semDdi;
    }
  }
  while (digitos.length > 11 && digitos.startsWith("0")) {
    digitos = digitos.slice(1);
  }
  // Celular antigo (DDD + 8 dígitos começando em 6–9) ou E.164 da Meta sem o 9 extra.
  if (digitos.length === 10) {
    const primeiroAssinante = digitos[2];
    if (primeiroAssinante >= "6" && primeiroAssinante <= "9") {
      digitos = `${digitos.slice(0, 2)}9${digitos.slice(2)}`;
    }
  }
  return digitos.slice(0, 11);
}

/**
 * Máscara de entrada: `(00) 0000-0000` (10) ou `(00) 00000-0000` (11).
 * Aceita valor já formatado ou só dígitos.
 */
export function formatarTelefone(valor: string) {
  const digitos = digitosTelefone(valor);
  if (!digitos) return "";
  if (digitos.length <= 2) return `(${digitos}`;
  if (digitos.length <= 6) return `(${digitos.slice(0, 2)}) ${digitos.slice(2)}`;
  if (digitos.length <= 10) {
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`;
  }
  return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
}

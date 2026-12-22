/**
 * Só os dígitos nacionais (máx. 11), sem completar o 9º do celular.
 * Usado na máscara de digitação — completar no 10º dígito impede o 11º e
 * acumula 9 ao apagar.
 */
function extrairDigitosTelefone(valor: string) {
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
  return digitos.slice(0, 11);
}

/** Dígitos do telefone BR (máx. 11: DDD + número). Aceita E.164 com DDI 55. */
export function digitosTelefone(valor: string) {
  let digitos = extrairDigitosTelefone(valor);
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
 * Aceita valor já formatado ou só dígitos. Não insere dígito extra.
 */
export function formatarTelefone(valor: string) {
  const digitos = extrairDigitosTelefone(valor);
  if (!digitos) return "";
  if (digitos.length <= 2) return `(${digitos}`;
  if (digitos.length <= 6) return `(${digitos.slice(0, 2)}) ${digitos.slice(2)}`;
  if (digitos.length <= 10) {
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`;
  }
  return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
}

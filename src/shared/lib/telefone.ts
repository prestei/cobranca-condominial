/**
 * Só os dígitos nacionais (máx. 11), sem completar o 9º do celular.
 * Usado na máscara de digitação — completar no 10º dígito impede o 11º e
 * acumula 9 ao apagar.
 */
function extrairDigitosTelefone(valor: string) {
  let digitos = valor.replace(/\D/g, "");
  while (digitos.startsWith("55") && digitos.length > 11) {
    digitos = digitos.slice(2);
  }
  while (digitos.length > 11 && digitos.startsWith("0")) {
    digitos = digitos.slice(1);
  }
  return digitos.slice(0, 11);
}

/** Celular BR (9 no 11º dígito ou assinante legado 6–9 sem o 9 extra). */
function usarMascaraCelular(digitos: string) {
  if (digitos.length >= 11) return true;
  if (digitos.length < 3) return false;
  const primeiroAssinante = digitos[2];
  return primeiroAssinante >= "6" && primeiroAssinante <= "9";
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
  const ddd = digitos.slice(0, 2);
  const resto = digitos.slice(2);
  if (digitos.length <= 2) return `(${digitos}`;
  if (digitos.length <= 6) return `(${ddd}) ${resto}`;
  if (usarMascaraCelular(digitos)) {
    if (resto.length <= 5) return `(${ddd}) ${resto}`;
    return `(${ddd}) ${resto.slice(0, 5)}-${resto.slice(5)}`;
  }
  if (resto.length <= 4) return `(${ddd}) ${resto}`;
  return `(${ddd}) ${resto.slice(0, 4)}-${resto.slice(4)}`;
}

/** Lista/carga de formulário — mesmo critério de normalização usado ao salvar. */
export function formatarTelefoneParaExibicao(valor: string) {
  const digitos = digitosTelefone(valor);
  if (!digitos) return "";
  return formatarTelefone(digitos);
}

function indiceCursorPorQuantidadeDigitos(valorFormatado: string, quantidadeDigitos: number) {
  if (quantidadeDigitos <= 0) return 0;
  let count = 0;
  for (let i = 0; i < valorFormatado.length; i++) {
    if (/\d/.test(valorFormatado[i]!)) {
      count++;
      if (count === quantidadeDigitos) return i + 1;
    }
  }
  return valorFormatado.length;
}

/** Aplica a máscara mantendo o cursor no mesmo índice lógico (contagem de dígitos). */
export function formatarTelefoneComCursor(valor: string, cursor: number | null) {
  const inicio = cursor == null ? null : Math.max(0, Math.min(cursor, valor.length));
  const digitosAntes =
    inicio == null ? null : valor.slice(0, inicio).replace(/\D/g, "").length;
  const formatado = formatarTelefone(valor);
  if (digitosAntes == null) {
    return { valor: formatado, cursor: formatado.length };
  }
  return {
    valor: formatado,
    cursor: indiceCursorPorQuantidadeDigitos(formatado, digitosAntes),
  };
}

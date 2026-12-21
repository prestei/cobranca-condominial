function formatarCpfParcial(digitos: string): string {
  if (digitos.length <= 3) return digitos;
  if (digitos.length <= 6) return `${digitos.slice(0, 3)}.${digitos.slice(3)}`;
  if (digitos.length <= 9) return `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6)}`;
  return `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9, 11)}`;
}

function formatarCnpjParcial(digitos: string): string {
  if (digitos.length <= 2) return digitos;
  if (digitos.length <= 5) return `${digitos.slice(0, 2)}.${digitos.slice(2)}`;
  if (digitos.length <= 8) return `${digitos.slice(0, 2)}.${digitos.slice(2, 5)}.${digitos.slice(5)}`;
  if (digitos.length <= 12) {
    return `${digitos.slice(0, 2)}.${digitos.slice(2, 5)}.${digitos.slice(5, 8)}/${digitos.slice(8)}`;
  }
  return `${digitos.slice(0, 2)}.${digitos.slice(2, 5)}.${digitos.slice(5, 8)}/${digitos.slice(8, 12)}-${digitos.slice(12, 14)}`;
}

/** Máscara de digitação: CPF até 11 dígitos; acima disso, CNPJ (14). */
export function formatarCpfCnpjInput(valor: string): string {
  const digitos = valor.replace(/\D/g, "").slice(0, 14);
  if (!digitos) return "";
  if (digitos.length <= 11) return formatarCpfParcial(digitos);
  return formatarCnpjParcial(digitos);
}

/** CNPJ (14 dígitos) com máscara. */
export function formatarCnpjInput(valor: string): string {
  const digitos = valor.replace(/\D/g, "").slice(0, 14);
  if (!digitos) return "";
  return formatarCnpjParcial(digitos);
}

function dataValida(ano: number, mes: number, dia: number): boolean {
  if (mes < 1 || mes > 12 || dia < 1) return false;
  const ultimoDia = new Date(ano, mes, 0).getDate();
  return dia <= ultimoDia;
}

/** ISO `AAAA-MM-DD` → exibição `DD/MM/AAAA`. */
export function isoParaExibicaoDataPtBr(iso: string | undefined | null): string {
  const parte = (iso ?? "").trim().split("T")[0] ?? "";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(parte);
  if (!match) return "";
  const [, ano, mes, dia] = match;
  return `${dia}/${mes}/${ano}`;
}

/** Máscara de digitação `DD/MM/AAAA` (somente números, até 8 dígitos). */
export function aplicarMascaraDataPtBr(valor: string): string {
  const digitos = valor.replace(/\D/g, "").slice(0, 8);
  if (digitos.length <= 2) return digitos;
  if (digitos.length <= 4) return `${digitos.slice(0, 2)}/${digitos.slice(2)}`;
  return `${digitos.slice(0, 2)}/${digitos.slice(2, 4)}/${digitos.slice(4)}`;
}

/**
 * Converte texto mascarado em ISO.
 * - vazio → `""`
 * - incompleto/inválido → `null`
 */
export function parseDataPtBrParaIso(texto: string): string | null {
  const trimmed = texto.trim();
  if (!trimmed) return "";

  const mascarado = aplicarMascaraDataPtBr(trimmed);
  const partes = mascarado.split("/");
  if (partes.length !== 3 || partes[0].length !== 2 || partes[1].length !== 2 || partes[2].length !== 4) {
    return null;
  }

  const dia = Number(partes[0]);
  const mes = Number(partes[1]);
  const ano = Number(partes[2]);
  if (!dataValida(ano, mes, dia)) return null;

  return `${String(ano).padStart(4, "0")}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}
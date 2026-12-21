const UNIDADES = [
  "zero",
  "um",
  "dois",
  "três",
  "quatro",
  "cinco",
  "seis",
  "sete",
  "oito",
  "nove",
  "dez",
  "onze",
  "doze",
  "treze",
  "quatorze",
  "quinze",
  "dezesseis",
  "dezessete",
  "dezoito",
  "dezenove",
];
const DEZENAS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const CENTENAS = [
  "",
  "cento",
  "duzentos",
  "trezentos",
  "quatrocentos",
  "quinhentos",
  "seiscentos",
  "setecentos",
  "oitocentos",
  "novecentos",
];

function centenasPorExtenso(n: number): string {
  if (n === 0) return "";
  if (n === 100) return "cem";
  if (n < 20) return UNIDADES[n] ?? "";
  if (n < 100) {
    const d = Math.floor(n / 10);
    const u = n % 10;
    const dezena = DEZENAS[d] ?? "";
    return u === 0 ? dezena : `${dezena} e ${UNIDADES[u]}`;
  }
  const c = Math.floor(n / 100);
  const resto = n % 100;
  const base = CENTENAS[c] ?? "";
  if (resto === 0) return base;
  return `${base} e ${centenasPorExtenso(resto)}`;
}

function grupoMilhar(n: number): string {
  if (n === 0) return "";
  if (n < 1000) return centenasPorExtenso(n);
  const mil = Math.floor(n / 1000);
  const resto = n % 1000;
  const milTxt = mil === 1 ? "mil" : `${centenasPorExtenso(mil)} mil`;
  if (resto === 0) return milTxt;
  const conector = resto < 100 ? " e " : " ";
  return `${milTxt}${conector}${centenasPorExtenso(resto)}`;
}

/** Inteiro não negativo → cardinal em pt-BR (ex.: 16 → dezesseis). */
export function inteiroPorExtenso(valor: number): string {
  if (!Number.isFinite(valor) || valor < 0) return "";
  if (valor === 0) return UNIDADES[0] ?? "zero";
  return grupoMilhar(Math.floor(valor));
}

/** Valor monetário em reais (string decimal) → extenso simplificado em pt-BR. */
export function valorMonetarioPorExtenso(valor: string): string {
  const numero = Number(String(valor).replace(",", "."));
  if (!Number.isFinite(numero)) return "";
  const centavosTotais = Math.round(numero * 100);
  const reais = Math.floor(centavosTotais / 100);
  const centavos = centavosTotais % 100;
  const parteReais = reais === 0 ? "zero real" : `${grupoMilhar(reais)} ${reais === 1 ? "real" : "reais"}`;
  if (centavos === 0) return parteReais;
  const parteCentavos = `${centenasPorExtenso(centavos)} ${centavos === 1 ? "centavo" : "centavos"}`;
  return `${parteReais} e ${parteCentavos}`;
}

/** Cláusulas (a)/(b): extenso terminando em ponto dentro dos parênteses. */
export function valorMonetarioPorExtensoClausula(valor: string): string {
  const t = valorMonetarioPorExtenso(valor).trim();
  if (!t) return "";
  return t.endsWith(".") ? t : `${t}.`;
}
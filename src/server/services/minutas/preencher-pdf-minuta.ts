import "server-only";

/** Substitui marcadores literais [CHAVE] no binário do PDF (texto não comprimido no arquivo). */
export function preencherMarcadoresNoPdf(pdf: Buffer, variaveis: Record<string, string>): Buffer {
  let texto = pdf.toString("latin1");
  let alterou = false;
  for (const [chave, valor] of Object.entries(variaveis)) {
    const token = `[${chave}]`;
    if (!texto.includes(token)) continue;
    const seguro = valor.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
    texto = texto.split(token).join(seguro);
    alterou = true;
  }
  if (!alterou) return pdf;
  return Buffer.from(texto, "latin1");
}
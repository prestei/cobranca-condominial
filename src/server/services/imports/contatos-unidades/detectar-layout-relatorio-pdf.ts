/** Reconhece o relatório PDF "Contatos das unidades" (Gestão Condominial / administradoras no mesmo modelo). */

export function textoPareceRelatorioContatosUnidades(texto: string): boolean {
  const compacto = texto.replace(/\s+/g, " ");
  if (/contatos\s+das\s+unidades/i.test(compacto)) return true;
  if (/nome\/telefone\/celular/i.test(compacto) && /\bunidade\b/i.test(compacto) && /\btipo\b/i.test(compacto)) {
    return /propriet[aá]rio|dependente|residente/i.test(compacto);
  }
  return false;
}

/** Contatos tabulares com coluna de lote/bloco entre unidade e nome (ex. 0101 + Central Park + proprietário). */
export function textoPareceContatosComRotuloEmpreendimentoAposUnidade(texto: string): boolean {
  if (!textoPareceRelatorioContatosUnidades(texto)) return false;
  const linhas = texto.split(/\r?\n/);
  let ocorrencias = 0;
  for (const bruta of linhas) {
    const linha = bruta.trim();
    if (!linha || linha.length > 140) continue;
    if (
      /^\d{4}\s+[\p{L}][\p{L}\s'.]{0,34}?\s{2,}[\p{L}]/u.test(linha) &&
      /\b(Propriet[aá]ri[oaó]|Dependente|Residente|Empregado|Imobili[aá]ria)\b/i.test(linha)
    ) {
      ocorrencias += 1;
      if (ocorrencias >= 2) return true;
    }
  }
  return false;
}
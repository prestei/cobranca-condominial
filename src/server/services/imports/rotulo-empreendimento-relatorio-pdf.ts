/** Rótulos de lote/bloco em relatórios (composição Superlógica, contatos Moradas, etc.) — não confundir com o nome da pessoa. */

function compactar(linha: string): string {
  return linha.replace(/\t+/g, " ").replace(/\s+/g, " ").trim();
}

export function rotuloPareceEmpreendimento(rotulo: string): boolean {
  const r = rotulo.trim();
  if (!r || r.length > 48) return false;
  if (/\b(park|tower|torre|bloco|lote|quadra|edif[ií]cio|village|garden|plaza|place|residencial)\b/i.test(r)) {
    return true;
  }
  if (/^[\p{L}][\p{L}']*\s+Park$/iu.test(r)) return true;
  return false;
}

export type SeparacaoRotuloEmpreendimentoNome = { rotulo: string; nome: string };

export function separarRotuloEmpreendimentoENome(
  resto: string,
  nomeValido: (nome: string) => boolean = (nome) => nome.trim().length >= 3,
): SeparacaoRotuloEmpreendimentoNome | null {
  const s = compactar(resto);
  if (!s) return null;

  const comTraco = s.match(/^([\p{L}][\p{L}0-9\s'.()/,-]{0,46}?)\s+[-–—]\s+(.+)$/u);
  if (comTraco) {
    const rotulo = (comTraco[1] ?? "").trim();
    const nome = (comTraco[2] ?? "").trim();
    if (rotuloPareceEmpreendimento(rotulo) && nomeValido(nome)) {
      return { rotulo, nome };
    }
  }

  const palavras = s.split(/\s+/);
  if (palavras.length < 3) return null;
  for (let qtdRotulo = 1; qtdRotulo <= 4; qtdRotulo += 1) {
    if (palavras.length <= qtdRotulo + 1) break;
    const rotulo = palavras.slice(0, qtdRotulo).join(" ");
    const nome = palavras.slice(qtdRotulo).join(" ");
    if (!rotuloPareceEmpreendimento(rotulo) || !nomeValido(nome)) continue;
    return { rotulo, nome };
  }
  return null;
}

/** Remove prefixo de empreendimento quando o PDF cola lote/bloco ao nome. */
export function removerRotuloEmpreendimentoPrefixoNome(
  linha: string,
  nomeValido?: (nome: string) => boolean,
): string {
  const s = compactar(linha);
  if (!s) return s;
  const separado = separarRotuloEmpreendimentoENome(s, nomeValido);
  return separado ? separado.nome : s;
}
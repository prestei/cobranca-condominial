/** Passo “bonito” para eixos de contagem (gráficos do painel de inadimplência). */
function passoBonito(intervalo: number, arredondarParaCima: boolean): number {
  if (intervalo <= 0) return 1;
  const expoente = Math.floor(Math.log10(intervalo));
  const fracao = intervalo / 10 ** expoente;

  let fracaoBonita: number;
  if (arredondarParaCima) {
    if (fracao < 1.5) fracaoBonita = 1;
    else if (fracao < 3) fracaoBonita = 2;
    else if (fracao < 7) fracaoBonita = 5;
    else fracaoBonita = 10;
  } else if (fracao <= 1) fracaoBonita = 1;
  else if (fracao <= 2) fracaoBonita = 2;
  else if (fracao <= 5) fracaoBonita = 5;
  else fracaoBonita = 10;

  return fracaoBonita * 10 ** expoente;
}

/** Teto e marcas inteiras para eixo Y (ex.: 0, 100, 200, 300 em vez de 124, 249, 373). */
export function escalaEixoYContagem(valorMaximoDados: number, quantidadeMarcas = 4): { teto: number; marcas: number[] } {
  if (valorMaximoDados <= 0) return { teto: 0, marcas: [0] };
  if (quantidadeMarcas < 2) return { teto: Math.ceil(valorMaximoDados), marcas: [Math.ceil(valorMaximoDados)] };

  const intervaloAlvo = passoBonito((valorMaximoDados * 1.05) / (quantidadeMarcas - 1), false);
  const passo = passoBonito(intervaloAlvo, true);
  const teto = Math.ceil((valorMaximoDados * 1.02) / passo) * passo;
  const marcas: number[] = [];
  for (let indice = quantidadeMarcas - 1; indice >= 0; indice -= 1) {
    const valor = Math.round((teto * indice) / (quantidadeMarcas - 1));
    if (!marcas.includes(valor)) marcas.push(valor);
  }
  return { teto, marcas };
}

/** Teto e marcas para eixo Y em percentual (ex.: 0%, 5%, 10%, 15% ou 0–100%). */
export function escalaEixoYPercentagem(valorMaximoDados: number, quantidadeMarcas = 4): { teto: number; marcas: number[] } {
  if (valorMaximoDados <= 0) return { teto: 0, marcas: [0] };
  if (quantidadeMarcas < 2) {
    const teto = Math.ceil(valorMaximoDados);
    return { teto, marcas: [teto, 0] };
  }

  // Taxas de participação: eixo 0–100% para a altura do ponto corresponder ao valor real.
  if (valorMaximoDados > 30) {
    const passo = 25;
    const marcas: number[] = [];
    for (let valor = 100; valor >= 0; valor -= passo) marcas.push(valor);
    return { teto: 100, marcas };
  }

  const passo = valorMaximoDados <= 30 ? 5 : 10;
  const teto = Math.ceil((valorMaximoDados * 1.02) / passo) * passo;
  const marcas: number[] = [];
  for (let indice = quantidadeMarcas - 1; indice >= 0; indice -= 1) {
    const valor = Math.round((teto * indice) / (quantidadeMarcas - 1));
    if (!marcas.includes(valor)) marcas.push(valor);
  }
  return { teto, marcas };
}
import {
  normalizarDataImportacao,
  normalizarValorMonetarioImportacao,
} from "@/lib/importacao-centro/normalizacao-campos";
import type { InconsistenciaValidacao } from "@/lib/importacao-centro/motor-validacao/types";
import { criarInconsistencia } from "@/lib/importacao-centro/motor-validacao/registro";
import { textoPareceRelatorioInadimplenciaComposicao } from "@/lib/importacoes/inadimplencia/detectar-layout-relatorio-pdf";
import {
  extrairDataBaseRelatorioInadimplencia,
  type LinhaRelatorioInadimplencia,
  type ResultadoInterpretacaoRelatorioInadimplencia,
  type SubtotalUnidadeRelatorio,
} from "@/lib/importacoes/inadimplencia/interpretar-relatorio-gestao-condominial";
import {
  extrairResponsavelDeLinhaComRotuloEmpreendimento,
  linhaPareceCabecalhoUnidadeComposicao,
  matchUnidadeRelatorioComposicao,
  type OpcoesMatchUnidadeComposicao,
} from "@/lib/importacoes/inadimplencia/match-unidade-relatorio-composicao";
import type { PerfilLayoutInadimplenciaIa } from "@/lib/importacoes/inadimplencia/perfil-layout-inadimplencia-ia";

export { textoPareceRelatorioInadimplenciaComposicao };

export const FORMATO_IMPORTACAO_RELATORIO_INADIMPLENCIA_COMPOSICAO_V1 = "relatorio-inadimplencia-composicao-v1";

const CABECALHO_COMPOSICAO_PREFIXO = [
  "Condomínio",
  "Unidade",
  "Responsável",
  "Categoria",
  "Referência",
] as const;

const CABECALHO_COMPOSICAO_SUFIXO = [
  "Vencimento",
  "Valor original",
  "Juros",
  "Multa",
  "Correção",
  "Honorários",
  "Total",
  "Página",
  "Linha relatório",
  "Interpretação segura",
] as const;

function montarCabecalhoMatrizComposicao(temColunaCod: boolean): string[] {
  if (!temColunaCod) {
    return [...CABECALHO_COMPOSICAO_PREFIXO, ...CABECALHO_COMPOSICAO_SUFIXO];
  }
  return [...CABECALHO_COMPOSICAO_PREFIXO, "Identificador externo", ...CABECALHO_COMPOSICAO_SUFIXO];
}

type ColunaValor = "valor" | "juros" | "multa" | "correcao" | "honorarios" | "total";

type ValoresLinha = Record<ColunaValor, string>;

type LinhaComposicao = LinhaRelatorioInadimplencia & { honorarios: string };

type SubtotalComposicao = SubtotalUnidadeRelatorio & { honorarios: string };

const COLUNAS_PADRAO_SEIS: ColunaValor[] = ["valor", "juros", "multa", "correcao", "honorarios", "total"];
const COLUNAS_PADRAO_CINCO: ColunaValor[] = ["valor", "juros", "multa", "correcao", "total"];
const COLUNAS_PADRAO_QUATRO: ColunaValor[] = ["valor", "juros", "multa", "total"];

const REGEX_MOEDA = /-?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}/g;
const REGEX_PAGINA = /p[áa]gina\s+(\d+)\s+de\s+(\d+)/i;

function compactar(linha: string): string {
  return linha.replace(/\t+/g, " ").replace(/\s+/g, " ").trim();
}

function normalizarMoedaRelatorio(raw: string): { valor?: string; seguro: boolean } {
  const resultado = normalizarValorMonetarioImportacao(raw.replace(/\s/g, ""), { obrigatorio: true });
  if (resultado.erro || !resultado.normalizado) return { seguro: false };
  return { valor: resultado.normalizado, seguro: !resultado.ambiguo && !resultado.erro };
}

function dataParaCelula(raw: string): string {
  const normalizada = normalizarDataImportacao(raw);
  if (!normalizada.normalizado) return raw.trim();
  const [ano, mes, dia] = normalizada.normalizado.split("-");
  return `${dia}/${mes}/${ano}`;
}

function competenciaParaCelula(raw: string): string {
  const match = raw.trim().match(/^(\d{2})\/(\d{2}|\d{4})$/);
  if (!match) return raw.trim();
  if (match[2].length === 4) return `${match[1]}/${match[2]}`;
  return `${match[1]}/${String(2000 + Number(match[2]))}`;
}

function centavos(valor: string): number {
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return 0;
  return Math.round(numero * 100);
}

function colunasDoCabecalho(linha: string): ColunaValor[] | null {
  const compacta = compactar(linha);
  if (!/\bvenc/i.test(compacta) || !/\bvalor\b/i.test(compacta)) return null;
  if (!/descri|hist[oó]rico/i.test(compacta)) return null;
  const colunas: ColunaValor[] = [];
  for (const token of compacta.split(/\s+/)) {
    const rotulo = token.toLocaleLowerCase("pt-BR").replace(/\.$/, "");
    if (rotulo === "valor") colunas.push("valor");
    else if (rotulo === "juros") colunas.push("juros");
    else if (rotulo === "multa") colunas.push("multa");
    else if (rotulo.startsWith("atualiz") || rotulo.startsWith("corre")) colunas.push("correcao");
    else if (rotulo.startsWith("honor")) colunas.push("honorarios");
    else if (rotulo === "total" || rotulo.startsWith("proj")) colunas.push("total");
  }
  if (!colunas.includes("valor") || !colunas.includes("total")) return null;
  return colunas;
}

function cabecalhoTabelaComposicao(linha: string): { colunas: ColunaValor[]; temColunaCod: boolean } | null {
  const colunas = colunasDoCabecalho(linha);
  if (!colunas) return null;
  const compacta = compactar(linha);
  const temColunaCod = /\bc[oó]d\.?\b/i.test(compacta);
  return { colunas, temColunaCod };
}

function colunasParaQuantidade(quantidade: number, cabecalho: ColunaValor[] | null): ColunaValor[] {
  if (cabecalho && cabecalho.length === quantidade) return cabecalho;
  if (quantidade >= 6) return cabecalho?.length === 6 ? cabecalho : COLUNAS_PADRAO_SEIS;
  if (quantidade === 5) return COLUNAS_PADRAO_CINCO;
  return COLUNAS_PADRAO_QUATRO;
}

function moedasNoFim(resto: string): { prefixo: string; valores: string[] } | null {
  const encontrados = [...resto.matchAll(REGEX_MOEDA)];
  if (encontrados.length < 4) return null;
  let inicio = resto.length;
  let quantidade = 0;
  for (let i = encontrados.length - 1; i >= 0; i -= 1) {
    const item = encontrados[i];
    if (item.index == null) break;
    const fim = item.index + item[0].length;
    if (resto.slice(fim, inicio).trim() !== "") break;
    inicio = item.index;
    quantidade += 1;
  }
  if (quantidade < 4) return null;
  return {
    prefixo: resto.slice(0, inicio).trim(),
    valores: encontrados.slice(encontrados.length - quantidade).map((item) => item[0]),
  };
}

function extrairValoresFinais(resto: string): { descricao: string; valores: string[] } | null {
  const extraido = moedasNoFim(resto);
  if (!extraido?.prefixo) return null;
  return { descricao: extraido.prefixo, valores: extraido.valores };
}

function competenciaAproximadaDoVencimento(vencimento: string): string {
  const match = vencimento.trim().match(/^(\d{2})\/(\d{2})\/(\d{2}|\d{4})$/);
  if (!match) return vencimento.trim();
  const ano = match[3].length === 2 ? String(2000 + Number(match[3])) : match[3];
  return `${match[2]}/${ano}`;
}

function linhaPareceInicioLancamentoComposicao(linha: string): boolean {
  return /^\d{2}\/\d{2}\/\d{2,4}\s+/.test(compactar(linha));
}

function parseLancamentoComCompetencia(
  compacta: string,
  opcoes?: { extrairCodigoAdministradora?: boolean },
) {
  const matchComCompetencia = compacta.match(/^(\d{2}\/\d{2}\/\d{2,4})\s+(\d{2}\/\d{2,4})\s+(.+)$/);
  if (!matchComCompetencia) return null;
  let resto = matchComCompetencia[3];
  let codigo = "";
  if (opcoes?.extrairCodigoAdministradora) {
    const codigoMatch = resto.match(/^(\d{4,})\s+(.+)$/);
    if (codigoMatch) {
      codigo = codigoMatch[1];
      resto = codigoMatch[2];
    }
  }
  const partes = extrairValoresFinais(resto);
  if (!partes) return null;
  return {
    vencimento: matchComCompetencia[1],
    referencia: matchComCompetencia[2],
    codigo,
    descricao: partes.descricao,
    valores: partes.valores,
  };
}

/** Superlógica sem coluna Comp.: `Venc. Cód. Descrição` → `10/09/17 6880 Taxa…` */
function parseLancamentoSemColunaCompetencia(compacta: string) {
  const matchSemCompetencia = compacta.match(/^(\d{2}\/\d{2}\/\d{2,4})\s+(\d{4,})\s+(.+)$/);
  if (!matchSemCompetencia) return null;
  const partesSemComp = extrairValoresFinais(matchSemCompetencia[3]);
  if (!partesSemComp) return null;
  return {
    vencimento: matchSemCompetencia[1],
    referencia: competenciaAproximadaDoVencimento(matchSemCompetencia[1]),
    codigo: matchSemCompetencia[2],
    descricao: partesSemComp.descricao,
    valores: partesSemComp.valores,
  };
}

function analisarLancamento(
  linha: string,
  opcoes?: {
    extrairCodigoAdministradora?: boolean;
    temColunaCompetencia?: boolean | null;
  },
): {
  vencimento: string;
  referencia: string;
  codigo: string;
  descricao: string;
  valores: string[];
} | null {
  const compacta = compactar(linha);
  if (opcoes?.temColunaCompetencia === false) {
    return parseLancamentoSemColunaCompetencia(compacta);
  }
  if (opcoes?.temColunaCompetencia === true) {
    return parseLancamentoComCompetencia(compacta, opcoes);
  }
  return parseLancamentoComCompetencia(compacta, opcoes) ?? parseLancamentoSemColunaCompetencia(compacta);
}

function atribuirValores(colunas: ColunaValor[], valores: string[]): ValoresLinha {
  const saida: ValoresLinha = { valor: "", juros: "", multa: "", correcao: "", honorarios: "", total: "" };
  const usados = valores.length === colunas.length ? valores : valores.slice(-colunas.length);
  colunas.forEach((coluna, indice) => {
    saida[coluna] = usados[indice] ?? "";
  });
  return saida;
}

function linhaRuido(linha: string, opcoes?: OpcoesMatchUnidadeComposicao): boolean {
  const s = compactar(linha);
  if (!s) return true;
  if (matchUnidadeRelatorioComposicao(s, opcoes)) return false;
  if (/^emitido\s+em\b/i.test(s)) return true;
  if (/^rua\s+/i.test(s)) return true;
  if (/\b(ltda|www\.|@)\b/i.test(s)) return true;
  if (/^\(?\d{2}\)?[\s.-]?\d{4}/.test(s) && !/^\d{2}\/\d{2}\/\d{2}/.test(s)) return true;
  return false;
}

function linhaContinuacaoDescricao(linha: string): boolean {
  const s = compactar(linha);
  if (!s || s.length > 80 || /\d/.test(s)) return false;
  if (/^(total|venc|emitido|p[áa]gina|rua|unidade|condom[ií]nio)\b/i.test(s)) return false;
  return /^[\p{L}\s'.()-]+$/u.test(s);
}

function linhaPareceNomeResponsavelComposicao(linha: string): boolean {
  const s = extrairResponsavelDeLinhaComRotuloEmpreendimento(linha);
  if (s.length < 3 || s.length > 100 || /\d/.test(s)) return false;
  if (extrairValoresFinais(s) || linhaPareceCabecalhoUnidadeComposicao(s)) return false;
  if (/^(total|venc|emitido|p[áa]gina|rua|condom[ií]nio)\b/i.test(s)) return false;
  if (/^\d{2}\/\d{2}/.test(s)) return false;
  return /^[\p{L}\s'.()/\-—–]+$/u.test(s);
}

function responsavelComposicaoDeTexto(linha: string): string {
  return extrairResponsavelDeLinhaComRotuloEmpreendimento(linha);
}

function nomeCondominioComposicao(linhas: string[]): string {
  let candidato = "";
  for (const bruta of linhas) {
    const s = compactar(bruta);
    if (!s) continue;
    if (/^(emitido|inadimpl|valores|venc|total|p[áa]gina|rua)\b/i.test(s)) continue;
    if (/\b(ltda|www\.|@)\b/i.test(s)) continue;
    if (/^\d{2}\/\d{2}/.test(s) || matchUnidadeRelatorioComposicao(s)) continue;
    const rotulado = s.match(/^condom[ií]nio\s*:\s+(.+)$/i);
    if (rotulado) {
      return rotulado[1].replace(/\s*\(\d+\)\s*$/, "").replace(/\s+data\s+base:.*$/i, "").trim();
    }
    const comCodigo = s.match(/^([A-Z]{1,4}\d[A-Z0-9]{1,8})\s+(.+)$/);
    if (comCodigo) {
      const nome = comCodigo[2].replace(/\s*\(\d+\)\s*$/, "").trim();
      if (nome.length >= 3 && !/\d{2}\/\d{4}/.test(nome)) return nome;
      continue;
    }
    if (!candidato && /^[\p{L}\s'.()-]{3,80}$/u.test(s)) candidato = s;
  }
  return candidato;
}

function somarCampo(linhas: LinhaComposicao[], campo: keyof Pick<LinhaComposicao, "valorOriginal" | "juros" | "multa" | "correcao" | "honorarios" | "total">): number {
  return linhas.reduce((acc, linha) => acc + centavos(linha[campo]), 0);
}

export type OpcoesInterpretacaoComposicao = {
  perfilLayout?: PerfilLayoutInadimplenciaIa;
  /** Marca leitura após classificação de layout por IA (observação técnica). */
  origemPerfilIa?: boolean;
};

function opcoesMatchUnidade(perfil?: PerfilLayoutInadimplenciaIa): OpcoesMatchUnidadeComposicao | undefined {
  if (!perfil?.estilosUnidade.length) return undefined;
  return { estilosPermitidos: perfil.estilosUnidade };
}

export function interpretarTextoRelatorioInadimplenciaComposicao(
  textoBruto: string,
  opcoes?: OpcoesInterpretacaoComposicao,
): ResultadoInterpretacaoRelatorioInadimplencia {
  const opcoesMatch = opcoesMatchUnidade(opcoes?.perfilLayout);
  const perfilLayout = opcoes?.perfilLayout;
  const linhasTexto = textoBruto.split(/\r?\n/);
  const inconsistencias: InconsistenciaValidacao[] = [];
  const registros: LinhaComposicao[] = [];
  const subtotais: SubtotalComposicao[] = [];
  const dataBase = extrairDataBaseRelatorioInadimplencia(textoBruto);
  const condominioNome = nomeCondominioComposicao(linhasTexto);

  if (!dataBase) {
    inconsistencias.push(
      criarInconsistencia({
        categoria: "estrutural",
        severidade: "atencao",
        codigo: "estrutural.data_base_ausente",
        mensagem:
          "O relatório não informa a data-base. Os valores serão gravados sem a data a que se referem; dias de atraso usarão a data-base escolhida no painel.",
        campo: "dataBase",
      }),
    );
  }

  let paginaAtual = 1;
  let paginas = 1;
  let unidadeAtual = "";
  let responsavelAtual = "";
  let colunasCabecalho: ColunaValor[] | null = null;
  let relatorioTemColunaCod = perfilLayout?.indiciosColunaCod === true;
  let temColunaCompetencia: boolean | null = perfilLayout?.temColunaCompetencia ?? null;
  let linhaRelatorio = 0;

  const opcoesLancamento = () => ({
    extrairCodigoAdministradora: relatorioTemColunaCod,
    temColunaCompetencia,
  });

  for (let i = 0; i < linhasTexto.length; i += 1) {
    let compacta = compactar(linhasTexto[i] ?? "");
    if (!compacta || compacta === "\f") continue;

    const pagina = compacta.match(REGEX_PAGINA);
    if (pagina) {
      paginaAtual = Number(pagina[1]) + 1;
      paginas = Math.max(paginas, Number(pagina[2]));
      continue;
    }

    if (linhaRuido(compacta, opcoesMatch)) continue;

    const cabecalho = cabecalhoTabelaComposicao(compacta);
    if (cabecalho) {
      colunasCabecalho = cabecalho.colunas;
      relatorioTemColunaCod = relatorioTemColunaCod || cabecalho.temColunaCod;
      if (temColunaCompetencia === null) {
        temColunaCompetencia = /\bcomp\.?\b/i.test(compacta);
      }
      continue;
    }

    const unidade = matchUnidadeRelatorioComposicao(compacta, opcoesMatch);
    if (unidade) {
      unidadeAtual = unidade.codigo;
      if (unidade.responsavel) {
        responsavelAtual = responsavelComposicaoDeTexto(unidade.responsavel);
        continue;
      }
      const buscarProximaLinha = perfilLayout?.responsavelNaLinhaSeguinte !== false;
      if (buscarProximaLinha) {
        const proxima = compactar(linhasTexto[i + 1] ?? "");
        if (linhaPareceNomeResponsavelComposicao(proxima)) {
          responsavelAtual = responsavelComposicaoDeTexto(proxima);
          i += 1;
        } else {
          responsavelAtual = "";
        }
      } else {
        responsavelAtual = "";
      }
      continue;
    }

    if (/^total\b/i.test(compacta) && !/^total\s+(geral|de)\b/i.test(compacta)) {
      const partes = moedasNoFim(compacta.replace(/^total\b:?/i, ""));
      if (partes && unidadeAtual) {
        const colunas = colunasParaQuantidade(partes.valores.length, colunasCabecalho);
        const valores = atribuirValores(colunas, partes.valores);
        const vo = normalizarMoedaRelatorio(valores.valor);
        const ju = normalizarMoedaRelatorio(valores.juros);
        const mu = normalizarMoedaRelatorio(valores.multa);
        const co = normalizarMoedaRelatorio(valores.correcao || "0,00");
        const ho = normalizarMoedaRelatorio(valores.honorarios || "0,00");
        const to = normalizarMoedaRelatorio(valores.total);
        subtotais.push({
          unidade: unidadeAtual,
          pagina: paginaAtual,
          valorOriginal: vo.valor ?? "",
          juros: ju.valor ?? "",
          multa: mu.valor ?? "",
          correcao: co.valor ?? "",
          honorarios: ho.valor ?? "",
          total: to.valor ?? "",
        });
      }
      continue;
    }

    if (
      linhaPareceInicioLancamentoComposicao(compacta) &&
      !analisarLancamento(compacta, opcoesLancamento())
    ) {
      let unidos = 0;
      while (i + 1 < linhasTexto.length && unidos < 3) {
        const proxima = compactar(linhasTexto[i + 1] ?? "");
        if (
          !proxima ||
          linhaRuido(proxima, opcoesMatch) ||
          matchUnidadeRelatorioComposicao(proxima, opcoesMatch) ||
          /^total\b/i.test(proxima) ||
          REGEX_PAGINA.test(proxima)
        ) {
          break;
        }
        compacta = `${compacta} ${proxima}`;
        i += 1;
        unidos += 1;
        if (analisarLancamento(compacta, opcoesLancamento())) break;
      }
    }

    const lancamento = analisarLancamento(compacta, opcoesLancamento());
    if (lancamento && unidadeAtual) {
      while (i + 1 < linhasTexto.length && linhaContinuacaoDescricao(linhasTexto[i + 1] ?? "")) {
        lancamento.descricao = `${lancamento.descricao} ${compactar(linhasTexto[i + 1] ?? "")}`;
        i += 1;
      }
      const colunas = colunasParaQuantidade(lancamento.valores.length, colunasCabecalho);
      const valores = atribuirValores(colunas, lancamento.valores);
      const vo = normalizarMoedaRelatorio(valores.valor);
      const ju = normalizarMoedaRelatorio(valores.juros || "0,00");
      const mu = normalizarMoedaRelatorio(valores.multa || "0,00");
      const co = normalizarMoedaRelatorio(valores.correcao || "0,00");
      const ho = normalizarMoedaRelatorio(valores.honorarios || "0,00");
      const to = normalizarMoedaRelatorio(valores.total);
      const interpretacaoSegura = Boolean(vo.valor && to.valor) && vo.seguro && ju.seguro && mu.seguro && co.seguro && ho.seguro && to.seguro;
      linhaRelatorio += 1;
      if (!interpretacaoSegura) {
        inconsistencias.push(
          criarInconsistencia({
            categoria: "financeira",
            severidade: "atencao",
            codigo: "financeira.interpretacao_insegura",
            mensagem: `Linha ${linhaRelatorio} (unidade ${unidadeAtual}): valores não interpretados com segurança.`,
            campo: "valorAtualizado",
          }),
        );
      }
      registros.push({
        pagina: Math.min(paginaAtual, paginas),
        linhaRelatorio,
        condominioNome: condominioNome || "—",
        unidade: unidadeAtual,
        responsavel: responsavelAtual,
        categoria: lancamento.descricao,
        referencia: competenciaParaCelula(lancamento.referencia),
        identificadorExterno:
          relatorioTemColunaCod && lancamento.codigo.trim() ? lancamento.codigo.trim() : undefined,
        vencimento: dataParaCelula(lancamento.vencimento),
        valorOriginal: vo.valor ?? "",
        juros: ju.valor ?? "",
        multa: mu.valor ?? "",
        correcao: co.valor ?? "",
        honorarios: ho.valor ?? "",
        total: to.valor ?? "",
        interpretacaoSegura,
      });
      continue;
    }
  }

  for (const sub of subtotais) {
    const debitosUnidade = registros.filter((item) => item.unidade === sub.unidade);
    if (debitosUnidade.length === 0) continue;
    const campos = ["valorOriginal", "juros", "multa", "correcao", "honorarios", "total"] as const;
    const esperado = {
      valorOriginal: sub.valorOriginal,
      juros: sub.juros,
      multa: sub.multa,
      correcao: sub.correcao,
      honorarios: sub.honorarios,
      total: sub.total,
    };
    const diverge = campos.some((campo) => Math.abs(somarCampo(debitosUnidade, campo) - centavos(esperado[campo])) > 5);
    if (diverge) {
      inconsistencias.push(
        criarInconsistencia({
          categoria: "financeira",
          severidade: "atencao",
          codigo: "financeira.subtotal_unidade_divergente",
          mensagem: `Subtotal da unidade ${sub.unidade} (pág. ${sub.pagina}) difere da soma das linhas extraídas.`,
          campo: "valorAtualizado",
        }),
      );
    }
  }

  if (!condominioNome) {
    inconsistencias.push(
      criarInconsistencia({
        categoria: "estrutural",
        severidade: "erro",
        codigo: "estrutural.condominio_ausente",
        mensagem: "Não foi possível identificar o condomínio no relatório.",
      }),
    );
  }

  if (registros.length === 0) {
    inconsistencias.push(
      criarInconsistencia({
        categoria: "estrutural",
        severidade: "erro",
        codigo: "estrutural.sem_registros",
        mensagem: "Nenhum débito foi extraído do relatório.",
      }),
    );
  }

  const matriz: string[][] = [montarCabecalhoMatrizComposicao(relatorioTemColunaCod)];
  for (const registro of registros) {
    const camposComuns = [
      registro.condominioNome,
      registro.unidade,
      registro.responsavel,
      registro.categoria,
      registro.referencia,
    ];
    const camposFinais = [
      registro.vencimento,
      registro.valorOriginal,
      registro.juros,
      registro.multa,
      registro.correcao,
      registro.honorarios,
      registro.total,
      String(registro.pagina),
      String(registro.linhaRelatorio),
      registro.interpretacaoSegura ? "sim" : "nao",
    ];
    matriz.push(
      relatorioTemColunaCod
        ? [...camposComuns, registro.identificadorExterno ?? "", ...camposFinais]
        : [...camposComuns, ...camposFinais],
    );
  }

  if (opcoes?.origemPerfilIa) {
    inconsistencias.push(
      criarInconsistencia({
        categoria: "estrutural",
        severidade: "atencao",
        codigo: "estrutural.perfil_layout_ia",
        mensagem:
          "Layout classificado por IA (amostra do início do PDF); leitura integral com parsers determinísticos. Confira na conferência.",
      }),
    );
  }

  const formato = opcoes?.origemPerfilIa
    ? FORMATO_IMPORTACAO_RELATORIO_INADIMPLENCIA_IA_ESTRUTURA_V1
    : FORMATO_IMPORTACAO_RELATORIO_INADIMPLENCIA_COMPOSICAO_V1;

  return {
    formato,
    condominioNome,
    dataBase,
    linhas: registros,
    subtotaisUnidade: subtotais,
    paginas,
    inconsistencias,
    matriz,
  };
}

export const FORMATO_IMPORTACAO_RELATORIO_INADIMPLENCIA_IA_ESTRUTURA_V1 =
  "relatorio-inadimplencia-ia-estrutura-v1";

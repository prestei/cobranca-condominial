import {
  normalizarDataImportacao,
  normalizarValorMonetarioImportacao,
} from "@/lib/importacao-centro/normalizacao-campos";
import { textoPareceRelatorioInadimplenciaGestao } from "@/lib/importacoes/inadimplencia/detectar-layout-relatorio-pdf";
import { extrairTextoLegivelPdf } from "@/lib/importacoes/inadimplencia/extrair-texto-pdf";

export { textoPareceRelatorioInadimplenciaGestao };
import type { InconsistenciaValidacao } from "@/lib/importacao-centro/motor-validacao/types";
import { criarInconsistencia } from "@/lib/importacao-centro/motor-validacao/registro";

export const FORMATO_IMPORTACAO_RELATORIO_INADIMPLENCIA_GESTAO_V1 = "relatorio-inadimplencia-gestao-v1";

export const CABECALHO_MATRIZ_RELATORIO_INADIMPLENCIA = [
  "Condomínio",
  "Unidade",
  "Responsável",
  "Categoria",
  "Referência",
  "Vencimento",
  "Valor original",
  "Juros",
  "Multa",
  "Correção",
  "Total",
  "Página",
  "Linha relatório",
  "Interpretação segura",
] as const;

export type LinhaRelatorioInadimplencia = {
  pagina: number;
  linhaRelatorio: number;
  condominioNome: string;
  unidade: string;
  responsavel: string;
  categoria: string;
  referencia: string;
  /** Código do lançamento na administradora (coluna Cód.), quando o PDF traz. */
  identificadorExterno?: string;
  vencimento: string;
  valorOriginal: string;
  juros: string;
  multa: string;
  correcao: string;
  total: string;
  interpretacaoSegura: boolean;
};

export type SubtotalUnidadeRelatorio = {
  unidade: string;
  pagina: number;
  valorOriginal: string;
  juros: string;
  multa: string;
  correcao: string;
  total: string;
};

export type TotaisGeraisRelatorio = {
  valorOriginal: string;
  total: string;
};

export type ResultadoInterpretacaoRelatorioInadimplencia = {
  formato: string;
  condominioNome: string;
  /** Data a que se referem os valores do relatório (`AAAA-MM-DD`). */
  dataBase?: string;
  linhas: LinhaRelatorioInadimplencia[];
  subtotaisUnidade: SubtotalUnidadeRelatorio[];
  totaisGerais?: TotaisGeraisRelatorio;
  paginas: number;
  inconsistencias: InconsistenciaValidacao[];
  matriz: string[][];
};

const REGEX_PAGINA = /Pág:\s*(\d+)\s*\/\s*(\d+)/i;
/** `CONDOMINIO: Nome` / `Condomínio: Nome` — exige `:` para não confundir com rodapé `Condomínio21`. */
const REGEX_CONDOMINIO_COM_DOIS_PONTOS =
  /^condom[ií]nio\s*:\s*(.+?)(?:\s+Data\s*Base\s*:.*)?$/i;
/** Cabeçalho `Condomínio Residencial …` sem dois-pontos (ex.: Residencial do Mar). */
const REGEX_CONDOMINIO_PREFIXO_NOME = /^condom[ií]nio\s+(?!21\b)(.+)$/i;
const REGEX_ROTULO_CONDOMINIO_VAZIO = /^condom[ií]nio\s*:\s*$/i;

function limparNomeCondominioExtraido(nome: string): string {
  const compacta = normalizarLinhaLayout(nome).replace(/\s+Data\s*Base:.*$/i, "").trim();
  const semPrefixo = compacta.match(REGEX_CONDOMINIO_PREFIXO_NOME);
  if (semPrefixo?.[1]?.trim()) return semPrefixo[1].trim();
  return compacta;
}
const REGEX_DATA_BASE_RELATORIO = /Data\s*Base\s*:\s*(\d{1,2}\/\d{1,2}\/\d{2,4})/i;
const REGEX_INADIMPLENCIA_ATE = /Inadimpl[eê]ncia\s+at[eé]\s*:?\s*(\d{1,2}\/\d{1,2}\/\d{2,4})/i;
const REGEX_ATUALIZADOS_ATE = /valores\s+atualizados\s+at[eé]\s*:?\s*(\d{1,2}\/\d{1,2}\/\d{2,4})/i;

function linhaEhRodapeSoftwareGestao(compacta: string): boolean {
  return (
    /condom[ií]nio\s*21\b/i.test(compacta) ||
    /group\s+software/i.test(compacta) ||
    /\(\s*sql\s+server\s*\)/i.test(compacta)
  );
}

function linhaPareceNomeCondominioCabecalho(compacta: string): boolean {
  if (compacta.length < 3 || compacta.length > 120) return false;
  if (!/^[\p{L}]/u.test(compacta)) return false;
  if (/\d{2}\/\d{2}\/\d{2,4}/.test(compacta)) return false;
  if (
    /^(Logo|UNIDADES|Pág|Mês|Corre[cç][aã]o|Juros|Multa|Obs|Data Base|Crit[eé]rio|Total|Classe|Honor)/i.test(
      compacta,
    ) ||
    /^Inadimpl[eê]ncia\b/i.test(compacta) ||
    REGEX_CONDOMINIO_COM_DOIS_PONTOS.test(compacta) ||
    linhaEhRodapeSoftwareGestao(compacta)
  ) {
    return false;
  }
  return true;
}

function extrairNomeCondominioAntesInadimplencia(linhas: string[]): string {
  for (let i = 0; i < linhas.length; i += 1) {
    const compacta = normalizarLinhaLayout(linhas[i]!);
    if (!compacta || !/^Inadimpl[eê]ncia\b/i.test(compacta)) continue;
    for (let j = i - 1; j >= 0; j -= 1) {
      const anterior = normalizarLinhaLayout(linhas[j]!);
      if (!anterior) continue;
      if (linhaPareceNomeCondominioCabecalho(anterior)) {
        return limparNomeCondominioExtraido(anterior);
      }
      if (!linhaEhRodapeSoftwareGestao(anterior) && !/^(Logo|UNIDADES)/i.test(anterior)) break;
    }
    break;
  }
  return "";
}

function condominioNomeAusenteNaLinhaRelatorio(nome: string | undefined): boolean {
  const atual = nome?.trim() ?? "";
  return !atual || atual === "—" || atual === "-" || atual === "–";
}

/** Nome já identificado no cabeçalho deve ir em cada linha da matriz (evita “—” na conferência). */
function propagarCondominioNomeNasLinhasRelatorio(
  registros: LinhaRelatorioInadimplencia[],
  condominioNome: string,
): void {
  const nome = condominioNome.trim();
  if (!nome) return;
  for (const registro of registros) {
    if (condominioNomeAusenteNaLinhaRelatorio(registro.condominioNome)) {
      registro.condominioNome = nome;
    }
  }
}

/** Data-base do relatório: data a que se referem os valores (juros, multa, correção, honorários, proj. rec.). */
/** Nome do condomínio no cabeçalho (inclui rótulo `CONDOMINIO:` em linha separada do nome). */
export function extrairCondominioNomeRelatorioGestao(textoBruto: string): string {
  const linhas = textoBruto.split(/\r?\n/);
  for (let i = 0; i < linhas.length; i += 1) {
    const compacta = normalizarLinhaLayout(linhas[i]!);
    if (!compacta || linhaEhRodapeSoftwareGestao(compacta)) continue;
    if (REGEX_ROTULO_CONDOMINIO_VAZIO.test(compacta)) {
      const proxima = normalizarLinhaLayout(linhas[i + 1] ?? "");
      if (
        proxima &&
        proxima.length >= 3 &&
        !REGEX_ROTULO_CONDOMINIO_VAZIO.test(proxima) &&
        !/^crit[eé]rio\b/i.test(proxima) &&
        !/^\d{2}\/\d{2}\/\d{4}$/.test(proxima) &&
        !linhaEhRodapeSoftwareGestao(proxima)
      ) {
        return limparNomeCondominioExtraido(proxima);
      }
      continue;
    }
    const inline = compacta.match(REGEX_CONDOMINIO_COM_DOIS_PONTOS);
    if (inline?.[1]?.trim()) {
      return limparNomeCondominioExtraido(inline[1]);
    }
    const prefixoNome = compacta.match(REGEX_CONDOMINIO_PREFIXO_NOME);
    if (prefixoNome?.[1]?.trim() && linhaPareceNomeCondominioCabecalho(compacta)) {
      return limparNomeCondominioExtraido(compacta);
    }
  }
  const antesInadimplencia = extrairNomeCondominioAntesInadimplencia(linhas);
  if (antesInadimplencia) return antesInadimplencia;

  const compacto = textoBruto.replace(/\s+/g, " ");
  const global = compacto.match(
    /condom[ií]nio\s*:\s*([^:]+?)(?=\s+(?:Crit[eé]rio|Inadimpl[eê]ncia|M[eê]s\s*:|Corre[cç][aã]o:|Juros:|Multa:|UNIDADES)\b)/i,
  );
  if (global?.[1]?.trim() && !/^\s*21\b/i.test(global[1])) {
    return limparNomeCondominioExtraido(global[1]);
  }
  return "";
}

export function extrairDataBaseRelatorioInadimplencia(texto: string): string | undefined {
  const compacta = texto.replace(/\s+/g, " ");
  const bruto =
    compacta.match(REGEX_DATA_BASE_RELATORIO)?.[1] ??
    compacta.match(REGEX_INADIMPLENCIA_ATE)?.[1] ??
    compacta.match(REGEX_ATUALIZADOS_ATE)?.[1];
  if (!bruto) return undefined;
  return normalizarDataImportacao(bruto).normalizado ?? undefined;
}
/** Código de unidade no relatório Daniel Jorge / Gestão (ex.: MB-0102, A-0104, T1-0402). */
const REGEX_CODIGO_UNIDADE_RELATORIO = "[A-Z][A-Z0-9]{0,3}-\\d{3,5}";
const REGEX_UNIDADE = new RegExp(`^\\s*(${REGEX_CODIGO_UNIDADE_RELATORIO})\\s*$`, "i");
const REGEX_UNIDADE_COM_RESPONSAVEL = new RegExp(
  `^Unidade:\\s*(${REGEX_CODIGO_UNIDADE_RELATORIO})\\s*(?:[—–-]\\s*(.+)|\\s*-\\s*(.+))?`,
  "i",
);
const REGEX_DEBITO =
  /^(.+?)\s+(\d{2}\/\d{4})\s+(\d{2}\/\d{2}\/\d{4})\s+([\d.]+,\d{2})\s+([\d.]+,\d{2})\s+([\d.]+,\d{2})\s+([\d.]+,\d{2})\s+([\d.]+,\d{2})\s*$/;

/**
 * Tabela “ACORDOS” no fim do relatório Gestão (parcelas futuras): só valor principal, sem juros/multa.
 * Ex.: `ACORDOS 0 08/15 01/2027 02/01/2027 2 226,32`
 */
const REGEX_DEBITO_ACORDO_TABELA_PARCELAS =
  /^ACORDOS\s+\d+\s+(\d{2}\/\d{2})\s+(\d{2}\/\d{4})\s+(\d{2}\/\d{2}\/\d{4})\s+\d+\s+([\d.]+,\d{2})\s*$/i;

/** Resumo por classe de conta (não é lançamento por unidade). */
const REGEX_RESUMO_CLASSE_CONTA_ACORDOS =
  /^ACORDOS\s*\(\d{2}\/\d{2}\)\s+[\d.]+,\d{2}\s+[\d.]+,\d{2}\s*$/i;

const REGEX_TOTAL_DETALHADO =
  /^Total:\s*([\d.]+,\d{2})\s+([\d.]+,\d{2})\s+([\d.]+,\d{2})\s+([\d.]+,\d{2})\s+([\d.]+,\d{2})/i;
/** TOTAL GERAL ACUMULADO (layout Daniel Jorge / Solar) — 5 colunas monetárias. */
const REGEX_TOTAL_GERAL_ACUMULADO =
  /TOTAL\s+GERAL\s+ACUMULADO\s+([\d.]+,\d{2})\s+([\d.]+,\d{2})\s+([\d.]+,\d{2})\s+([\d.]+,\d{2})\s+([\d.]+,\d{2})/i;

function categoriaDebitoReconhecida(categoria: string): boolean {
  const c = categoria.trim().toLocaleUpperCase("pt-BR");
  return (
    c.startsWith("TAXA") ||
    c.startsWith("ACORDO") ||
    c.startsWith("MULTA") ||
    c.startsWith("SERVI") ||
    c.startsWith("SERVIÇO") ||
    c.startsWith("OBRA") ||
    c.startsWith("RESERVA") ||
    c.startsWith("FUNDO") ||
    c.startsWith("CONSUMO") ||
    c.startsWith("RATEIO") ||
    c.startsWith("CHAMADA")
  );
}

function normalizarLinhaLayout(linha: string): string {
  return linha
    .replace(/\t+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
const REGEX_SUBTOTAL =
  /Total\s+'([^']+)':\s*([\d.]+,\d{2})\s+([\d.]+,\d{2})\s+([\d.]+,\d{2})\s+([\d.]+,\d{2})\s+([\d.]+,\d{2})/i;
const REGEX_TOTAL_GERAL = /([\d.]+,\d{2})\s+([\d.]+,\d{2})\s*$/;

function normalizarMoedaRelatorio(raw: string): { valor?: string; seguro: boolean } {
  const resultado = normalizarValorMonetarioImportacao(raw.replace(/\s/g, ""), { obrigatorio: true });
  if (resultado.erro || !resultado.normalizado) {
    return { seguro: false };
  }
  return { valor: resultado.normalizado, seguro: !resultado.ambiguo && !resultado.erro };
}

function somaValores(linhas: LinhaRelatorioInadimplencia[], campo: keyof Pick<
  LinhaRelatorioInadimplencia,
  "valorOriginal" | "juros" | "multa" | "correcao" | "total"
>): number {
  return linhas.reduce((acc, linha) => {
    const n = Number(linha[campo]);
    return acc + (Number.isFinite(n) ? n : 0);
  }, 0);
}

function divergenciaMonetaria(a: number, b: number, tolerancia = 0.05): boolean {
  return Math.abs(a - b) > tolerancia;
}

function debitosComEncargosProjetadosRelatorio(debitos: LinhaRelatorioInadimplencia[]): LinhaRelatorioInadimplencia[] {
  return debitos.filter((item) => {
    const juros = Number(item.juros);
    const multa = Number(item.multa);
    const correcao = Number(item.correcao);
    const original = Number(item.valorOriginal);
    const total = Number(item.total);
    return (
      (Number.isFinite(juros) && juros > 0.001) ||
      (Number.isFinite(multa) && multa > 0.001) ||
      (Number.isFinite(correcao) && correcao > 0.001) ||
      (Number.isFinite(original) && Number.isFinite(total) && Math.abs(total - original) > 0.05)
    );
  });
}

function subtotalUnidadeDivergeDosDebitos(
  sub: SubtotalUnidadeRelatorio,
  debitosUnidade: LinhaRelatorioInadimplencia[],
): boolean {
  const soma = {
    valorOriginal: somaValores(debitosUnidade, "valorOriginal"),
    juros: somaValores(debitosUnidade, "juros"),
    multa: somaValores(debitosUnidade, "multa"),
    correcao: somaValores(debitosUnidade, "correcao"),
    total: somaValores(debitosUnidade, "total"),
  };
  const esperado = {
    valorOriginal: Number(sub.valorOriginal),
    juros: Number(sub.juros),
    multa: Number(sub.multa),
    correcao: Number(sub.correcao),
    total: Number(sub.total),
  };
  return (
    divergenciaMonetaria(soma.valorOriginal, esperado.valorOriginal) ||
    divergenciaMonetaria(soma.juros, esperado.juros) ||
    divergenciaMonetaria(soma.multa, esperado.multa) ||
    divergenciaMonetaria(soma.correcao, esperado.correcao) ||
    divergenciaMonetaria(soma.total, esperado.total)
  );
}

/** Layout Gestão Condominial: código da unidade em uma linha e nome do responsável na seguinte. */
function linhaPareceNomeResponsavel(linha: string): boolean {
  const compacta = normalizarLinhaLayout(linha);
  if (compacta.length < 3 || compacta.length > 100) return false;
  if (/\d/.test(compacta)) return false;
  if (REGEX_UNIDADE.test(compacta) || /^Unidade:/i.test(compacta)) return false;
  if (categoriaDebitoReconhecida(compacta) || REGEX_DEBITO.test(compacta)) return false;
  if (
    /^(Total|Mês|Proj\.|Juros|Correção|Data Base|UNIDADES|Inadimplência)/i.test(compacta) ||
    /^condom[ií]nio\b/i.test(compacta)
  ) {
    return false;
  }
  return /^[\p{L}\s&'.-]+$/u.test(compacta);
}

/** Continuação de categoria partida em duas linhas (ex.: CHAMADA DE CAPA (PINTURA + 01/05)). */
function linhaPareceContinuacaoCategoriaDebito(linha: string): boolean {
  const compacta = normalizarLinhaLayout(linha);
  if (!compacta || REGEX_DEBITO.test(compacta)) return false;
  if (linhaPareceNomeResponsavel(compacta)) return false;
  if (REGEX_UNIDADE.test(compacta) || /^Unidade:/i.test(compacta)) return false;
  if (/\([^)]*$/.test(compacta)) return true;
  const prefixo = compacta.split(/\s+\d{2}\/\d{4}\b/)[0]?.trim() ?? compacta;
  if (categoriaDebitoReconhecida(prefixo)) return false;
  if (/^[A-ZÀ-Ü0-9][A-ZÀ-Ü0-9\s()./&-]{2,}$/.test(compacta) && compacta === compacta.toUpperCase()) {
    return true;
  }
  return false;
}

function proximaLinhaPareceDebitoCompleto(linha: string): boolean {
  const compacta = normalizarLinhaLayout(linha);
  if (REGEX_DEBITO.test(compacta)) return true;
  const prefixo = compacta.split(/\s+\d{2}\/\d{4}\b/)[0]?.trim() ?? "";
  return Boolean(prefixo) && categoriaDebitoReconhecida(prefixo) && /\d{2}\/\d{4}\s+\d{2}\/\d{2}\/\d{4}/.test(compacta);
}

/** PDFs do Daniel Jorge às vezes quebram a descrição do lançamento em duas linhas antes dos valores. */
function unirLinhasDebitoQuebradas(linhasTexto: string[]): string[] {
  const resultado: string[] = [];
  for (let i = 0; i < linhasTexto.length; i += 1) {
    let atual = linhasTexto[i];
    while (i + 1 < linhasTexto.length) {
      const compacta = normalizarLinhaLayout(atual);
      if (REGEX_DEBITO.test(compacta)) break;
      if (
        /^Unidade:/i.test(compacta) ||
        /^Total\b/i.test(compacta) ||
        REGEX_PAGINA.test(compacta) ||
        compacta.includes("UNIDADES INADIMPLENTES") ||
        /^condom[ií]nio\b/i.test(compacta) ||
        compacta.includes("TOTAL GERAL")
      ) {
        break;
      }
      if (linhaPareceNomeResponsavel(compacta)) break;
      const proxima = normalizarLinhaLayout(linhasTexto[i + 1]);
      const proximaPareceContinuacaoDebito =
        linhaPareceContinuacaoCategoriaDebito(compacta) &&
        proximaLinhaPareceDebitoCompleto(proxima) &&
        !REGEX_DEBITO.test(compacta) &&
        !/^Unidade:/i.test(proxima);
      if (!proximaPareceContinuacaoDebito) break;
      atual = `${atual.trimEnd()} ${linhasTexto[i + 1].trimStart()}`;
      i += 1;
    }
    resultado.push(atual);
  }
  return resultado;
}

export function interpretarTextoRelatorioInadimplenciaGestao(textoBruto: string): ResultadoInterpretacaoRelatorioInadimplencia {
  const linhasTexto = unirLinhasDebitoQuebradas(textoBruto.split(/\r?\n/));
  const inconsistencias: InconsistenciaValidacao[] = [];
  const registros: LinhaRelatorioInadimplencia[] = [];
  const subtotais: SubtotalUnidadeRelatorio[] = [];
  const dataBase = extrairDataBaseRelatorioInadimplencia(textoBruto);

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
  let condominioNome = "";
  let unidadeAtual = "";
  let responsavelAtual = "";
  let linhaRelatorio = 0;
  let totaisGerais: TotaisGeraisRelatorio | undefined;

  for (let indiceLinha = 0; indiceLinha < linhasTexto.length; indiceLinha += 1) {
    const linhaBruta = linhasTexto[indiceLinha]!;
    const linha = linhaBruta.trimEnd();
    if (!linha.trim()) continue;
    const compacta = normalizarLinhaLayout(linha);

    const pagina = compacta.match(REGEX_PAGINA);
    if (pagina) {
      paginaAtual = Number(pagina[1]);
      paginas = Number(pagina[2]);
      continue;
    }

    if (REGEX_ROTULO_CONDOMINIO_VAZIO.test(compacta)) {
      const proxima = normalizarLinhaLayout(linhasTexto[indiceLinha + 1] ?? "");
      if (proxima && proxima.length >= 3 && !/^crit[eé]rio\b/i.test(proxima)) {
        condominioNome = proxima.replace(/\s+Data\s*Base:.*$/i, "").trim();
      }
      continue;
    }
    if (linhaEhRodapeSoftwareGestao(compacta)) continue;

    const cond = compacta.match(REGEX_CONDOMINIO_COM_DOIS_PONTOS);
    if (cond?.[1]?.trim()) {
      condominioNome = limparNomeCondominioExtraido(cond[1]);
      continue;
    }
    const prefixoCondominio = compacta.match(REGEX_CONDOMINIO_PREFIXO_NOME);
    if (prefixoCondominio?.[1]?.trim() && linhaPareceNomeCondominioCabecalho(compacta)) {
      condominioNome = limparNomeCondominioExtraido(compacta);
      continue;
    }
    if (linhaPareceNomeCondominioCabecalho(compacta)) {
      const proxima = normalizarLinhaLayout(linhasTexto[indiceLinha + 1] ?? "");
      if (/^Inadimpl[eê]ncia\b/i.test(proxima)) {
        condominioNome = limparNomeCondominioExtraido(compacta);
        continue;
      }
    }

    const subtotal = compacta.match(REGEX_SUBTOTAL);
    if (subtotal) {
      const [, unidade, valor, juros, multa, correcao, total] = subtotal;
      const vo = normalizarMoedaRelatorio(valor);
      const ju = normalizarMoedaRelatorio(juros);
      const mu = normalizarMoedaRelatorio(multa);
      const co = normalizarMoedaRelatorio(correcao);
      const to = normalizarMoedaRelatorio(total);
      subtotais.push({
        unidade,
        pagina: paginaAtual,
        valorOriginal: vo.valor ?? "",
        juros: ju.valor ?? "",
        multa: mu.valor ?? "",
        correcao: co.valor ?? "",
        total: to.valor ?? "",
      });
      continue;
    }

    const unidadeComResponsavel = compacta.match(REGEX_UNIDADE_COM_RESPONSAVEL);
    if (unidadeComResponsavel) {
      unidadeAtual = unidadeComResponsavel[1].toUpperCase();
      responsavelAtual = (unidadeComResponsavel[2] ?? unidadeComResponsavel[3] ?? "").trim();
      continue;
    }

    const unidade = compacta.match(REGEX_UNIDADE);
    if (unidade) {
      unidadeAtual = unidade[1];
      responsavelAtual = "";
      continue;
    }

    const totalGeralAcumulado = compacta.match(REGEX_TOTAL_GERAL_ACUMULADO);
    if (totalGeralAcumulado) {
      const vo = normalizarMoedaRelatorio(totalGeralAcumulado[1]);
      const to = normalizarMoedaRelatorio(totalGeralAcumulado[5]);
      if (vo.valor && to.valor) {
        totaisGerais = { valorOriginal: vo.valor, total: to.valor };
      }
      continue;
    }

    const totalDetalhado = compacta.match(REGEX_TOTAL_DETALHADO);
    if (totalDetalhado) {
      const vo = normalizarMoedaRelatorio(totalDetalhado[1]);
      const to = normalizarMoedaRelatorio(totalDetalhado[5]);
      if (vo.valor && to.valor) {
        totaisGerais = { valorOriginal: vo.valor, total: to.valor };
      }
      continue;
    }

    if (REGEX_RESUMO_CLASSE_CONTA_ACORDOS.test(compacta)) {
      continue;
    }

    const debitoAcordoTabela = compacta.match(REGEX_DEBITO_ACORDO_TABELA_PARCELAS);
    if (debitoAcordoTabela && unidadeAtual) {
      linhaRelatorio += 1;
      const [, parcela, referencia, vencimento, valor] = debitoAcordoTabela;
      const vo = normalizarMoedaRelatorio(valor);
      const categoria = `ACORDOS (${parcela})`;
      const zero = normalizarMoedaRelatorio("0,00");
      const interpretacaoSegura = Boolean(vo.valor) && vo.seguro;

      if (!interpretacaoSegura) {
        inconsistencias.push(
          criarInconsistencia({
            categoria: "financeira",
            severidade: "atencao",
            codigo: "financeira.interpretacao_insegura",
            mensagem: `Linha ${linhaRelatorio} (unidade ${unidadeAtual}): parcela de acordo ${parcela} não interpretada com segurança.`,
            campo: "valorAtualizado",
          }),
        );
      }

      registros.push({
        pagina: paginaAtual,
        linhaRelatorio,
        condominioNome: condominioNome || "—",
        unidade: unidadeAtual,
        responsavel: responsavelAtual,
        categoria,
        referencia,
        vencimento,
        valorOriginal: vo.valor ?? "",
        juros: zero.valor ?? "0",
        multa: zero.valor ?? "0",
        correcao: zero.valor ?? "0",
        total: vo.valor ?? "",
        interpretacaoSegura,
      });
      continue;
    }

    const debito = compacta.match(REGEX_DEBITO);
    if (debito && unidadeAtual && categoriaDebitoReconhecida(debito[1])) {
      linhaRelatorio += 1;
      const [, categoria, referencia, vencimento, valor, juros, multa, correcao, total] = debito;
      const vo = normalizarMoedaRelatorio(valor);
      const ju = normalizarMoedaRelatorio(juros);
      const mu = normalizarMoedaRelatorio(multa);
      const co = normalizarMoedaRelatorio(correcao);
      const to = normalizarMoedaRelatorio(total);
      const interpretacaoSegura =
        Boolean(vo.valor && ju.valor && mu.valor && co.valor && to.valor) &&
        vo.seguro &&
        ju.seguro &&
        mu.seguro &&
        co.seguro &&
        to.seguro;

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
        pagina: paginaAtual,
        linhaRelatorio,
        condominioNome: condominioNome || "—",
        unidade: unidadeAtual,
        responsavel: responsavelAtual,
        categoria: categoria.trim(),
        referencia,
        vencimento,
        valorOriginal: vo.valor ?? "",
        juros: ju.valor ?? "",
        multa: mu.valor ?? "",
        correcao: co.valor ?? "",
        total: to.valor ?? "",
        interpretacaoSegura,
      });
      continue;
    }

    if (
      unidadeAtual &&
      !responsavelAtual &&
      !categoriaDebitoReconhecida(compacta) &&
      !compacta.includes("Total") &&
      !compacta.includes("Logo") &&
      !compacta.includes("UNIDADES") &&
      !compacta.includes("Mês Ref") &&
      !/M[eê]s\s*Ref/i.test(compacta) &&
      !compacta.includes("Mês:") &&
      !compacta.includes("Proj. Rec") &&
      !compacta.includes("Correção:") &&
      !compacta.includes("Juros:") &&
      !compacta.includes("Data Base") &&
      !/^condom[ií]nio\b/i.test(compacta) &&
      !compacta.includes("Inadimplência") &&
      !REGEX_PAGINA.test(compacta) &&
      !REGEX_DEBITO.test(compacta) &&
      !/\d{2}\/\d{4}/.test(compacta) &&
      compacta.length > 2 &&
      compacta.length < 120
    ) {
      responsavelAtual = compacta;
    }
  }

  if (!condominioNome.trim()) {
    condominioNome = extrairCondominioNomeRelatorioGestao(textoBruto);
  }
  if (condominioNome.trim()) {
    propagarCondominioNomeNasLinhasRelatorio(registros, condominioNome);
  }

  if (!totaisGerais) {
    const resumoAcumulado = [...linhasTexto]
      .reverse()
      .map((item) => normalizarLinhaLayout(item))
      .find((item) => REGEX_TOTAL_GERAL_ACUMULADO.test(item));
    if (resumoAcumulado) {
      const match = resumoAcumulado.match(REGEX_TOTAL_GERAL_ACUMULADO);
      if (match) {
        const vo = normalizarMoedaRelatorio(match[1]);
        const to = normalizarMoedaRelatorio(match[5]);
        if (vo.valor && to.valor) {
          totaisGerais = { valorOriginal: vo.valor, total: to.valor };
        }
      }
    }
  }

  if (!totaisGerais) {
    const resumoFinal = [...linhasTexto]
      .reverse()
      .map((item) => normalizarLinhaLayout(item))
      .find(
        (item) =>
          /^Total(\s|:)/i.test(item) &&
          REGEX_TOTAL_GERAL.test(item) &&
          item.includes(",") &&
          !/Total\s+'/i.test(item) &&
          !/Total\s+de\s+/i.test(item) &&
          !/Total\s+Lan[cç]/i.test(item),
      );
    if (resumoFinal) {
      const match = resumoFinal.match(REGEX_TOTAL_GERAL);
      if (match) {
        const vo = normalizarMoedaRelatorio(match[1]);
        const to = normalizarMoedaRelatorio(match[2]);
        if (vo.valor && to.valor) {
          totaisGerais = { valorOriginal: vo.valor, total: to.valor };
        }
      }
    }
  }

  const subtotaisPorUnidade = new Map<string, SubtotalUnidadeRelatorio[]>();
  for (const sub of subtotais) {
    const lista = subtotaisPorUnidade.get(sub.unidade) ?? [];
    lista.push(sub);
    subtotaisPorUnidade.set(sub.unidade, lista);
  }

  for (const [unidade, subs] of subtotaisPorUnidade) {
    const debitosUnidade = registros.filter((item) => item.unidade === unidade);
    if (debitosUnidade.length === 0) continue;

    if (subs.length === 1) {
      const sub = subs[0]!;
      let alvo = debitosUnidade;
      if (subtotalUnidadeDivergeDosDebitos(sub, alvo)) {
        const comEncargos = debitosComEncargosProjetadosRelatorio(debitosUnidade);
        if (comEncargos.length > 0 && comEncargos.length < debitosUnidade.length) {
          alvo = comEncargos;
        }
      }
      if (subtotalUnidadeDivergeDosDebitos(sub, alvo)) {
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
      continue;
    }

    const somaSubs = subs.reduce(
      (acc, sub) => ({
        valorOriginal: acc.valorOriginal + (Number(sub.valorOriginal) || 0),
        juros: acc.juros + (Number(sub.juros) || 0),
        multa: acc.multa + (Number(sub.multa) || 0),
        correcao: acc.correcao + (Number(sub.correcao) || 0),
        total: acc.total + (Number(sub.total) || 0),
      }),
      { valorOriginal: 0, juros: 0, multa: 0, correcao: 0, total: 0 },
    );
    const somaDebitos = {
      valorOriginal: somaValores(debitosUnidade, "valorOriginal"),
      juros: somaValores(debitosUnidade, "juros"),
      multa: somaValores(debitosUnidade, "multa"),
      correcao: somaValores(debitosUnidade, "correcao"),
      total: somaValores(debitosUnidade, "total"),
    };
    const divergeAgregado =
      divergenciaMonetaria(somaDebitos.valorOriginal, somaSubs.valorOriginal) ||
      divergenciaMonetaria(somaDebitos.juros, somaSubs.juros) ||
      divergenciaMonetaria(somaDebitos.multa, somaSubs.multa) ||
      divergenciaMonetaria(somaDebitos.correcao, somaSubs.correcao) ||
      divergenciaMonetaria(somaDebitos.total, somaSubs.total);

    if (divergeAgregado) {
      for (const sub of subs) {
        if (subtotalUnidadeDivergeDosDebitos(sub, debitosUnidade)) {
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
    }
  }

  if (totaisGerais) {
    const somaGeralOriginal = somaValores(registros, "valorOriginal");
    const somaGeralTotal = somaValores(registros, "total");
    if (
      divergenciaMonetaria(somaGeralOriginal, Number(totaisGerais.valorOriginal)) ||
      divergenciaMonetaria(somaGeralTotal, Number(totaisGerais.total))
    ) {
      inconsistencias.push(
        criarInconsistencia({
          categoria: "financeira",
          severidade: "atencao",
          codigo: "financeira.total_geral_divergente",
          mensagem: "Total geral do relatório difere da soma dos registros extraídos.",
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

  const matriz: string[][] = [CABECALHO_MATRIZ_RELATORIO_INADIMPLENCIA as unknown as string[]];
  for (const registro of registros) {
    matriz.push([
      registro.condominioNome,
      registro.unidade,
      registro.responsavel,
      registro.categoria,
      registro.referencia,
      registro.vencimento,
      registro.valorOriginal,
      registro.juros,
      registro.multa,
      registro.correcao,
      registro.total,
      String(registro.pagina),
      String(registro.linhaRelatorio),
      registro.interpretacaoSegura ? "sim" : "nao",
    ]);
  }

  return {
    formato: FORMATO_IMPORTACAO_RELATORIO_INADIMPLENCIA_GESTAO_V1,
    condominioNome,
    dataBase,
    linhas: registros,
    subtotaisUnidade: subtotais,
    totaisGerais,
    paginas,
    inconsistencias,
    matriz,
  };
}

export async function interpretarPdfInadimplencia(
  buffer: Buffer,
): Promise<ResultadoInterpretacaoRelatorioInadimplencia | null> {
  const { texto } = await extrairTextoLegivelPdf(buffer);
  if (textoPareceRelatorioInadimplenciaGestao(texto)) {
    return interpretarTextoRelatorioInadimplenciaGestao(texto);
  }
  const composicao = await import("@/lib/importacoes/inadimplencia/interpretar-relatorio-composicao");
  if (composicao.textoPareceRelatorioInadimplenciaComposicao(texto)) {
    return composicao.interpretarTextoRelatorioInadimplenciaComposicao(texto);
  }
  return null;
}

import {
  debitoEmAbertoOperacional,
  hojeIso,
  type Cadastros,
  type Debito,
  type PropostaNegociacao,
} from "@/data/catalogo";

export type LinhaAnexoComposicaoDebito = {
  vencimento: string;
  comp: string;
  cod: string;
  descricao: string;
  valor: string;
  juros: string;
  multa: string;
  atualiz: string;
  honor: string;
  total: string;
};

export type TotaisAnexoComposicaoDebito = {
  valor: string;
  juros: string;
  multa: string;
  atualiz: string;
  honor: string;
  total: string;
};

export type AnexoComposicaoDebitos = {
  tituloUnidade: string;
  linhas: LinhaAnexoComposicaoDebito[];
  totais: TotaisAnexoComposicaoDebito;
};

/** Colunas do Anexo I (mesma ordem do relatório de composição da unidade). */
const CABECALHO_COLUNAS = [
  "Venc.",
  "Comp.",
  "Cód.",
  "Descrição",
  "Valor",
  "Juros",
  "Multa",
  "Atualiz.",
  "Honor.",
  "Total",
] as const;

export const COLUNAS_ANEXO_COMPOSICAO_DEBITOS = CABECALHO_COLUNAS;

/** Pesos relativos (Descrição mais larga; colunas monetárias uniformes). */
export const PESOS_LARGURA_COLUNAS_ANEXO: readonly number[] = [7, 7, 8, 24, 8, 8, 8, 8, 8, 9];

const SOMA_PESOS_LARGURA_COLUNAS_ANEXO = PESOS_LARGURA_COLUNAS_ANEXO.reduce((acc, n) => acc + n, 0);

/** Larguras em % para `<col>` / relatório (soma ≈ 100). */
export function largurasPercentuaisColunasAnexo(): string[] {
  return PESOS_LARGURA_COLUNAS_ANEXO.map(
    (peso) => `${((peso / SOMA_PESOS_LARGURA_COLUNAS_ANEXO) * 100).toFixed(4)}%`,
  );
}

function numeroDebito(valor: string | undefined): number {
  const t = valor?.trim();
  if (!t) return 0;
  const n = Number(t);
  return Number.isFinite(n) ? n : 0;
}

/** Valores monetários sem prefixo R$ (ex.: 265,00). */
function numeroMoedaPt(valor: number): string {
  return valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function compDebito(debito: Debito): string {
  const ref = debito.referencia?.trim() ?? "";
  if (/^\d{2}\/\d{4}$/.test(ref)) return ref;
  const parte = debito.dataVencimento.trim().split("T")[0] ?? "";
  const [ano, mes] = parte.split("-");
  if (ano && mes) return `${mes}/${ano}`;
  return ref || "—";
}

function vencimentoAnexo(debito: Debito): string {
  const parte = debito.dataVencimento.trim().split("T")[0] ?? "";
  const [ano, mes, dia] = parte.split("-");
  if (!ano || !mes || !dia) return "—";
  return `${dia.padStart(2, "0")}/${mes.padStart(2, "0")}/${ano.slice(-2)}`;
}

/** Mesmos formatos do Anexo I — reutilizados na listagem por unidade. */
export function vencimentoComposicaoDebito(debito: Debito): string {
  return vencimentoAnexo(debito);
}

export function competenciaComposicaoDebito(debito: Debito): string {
  return compDebito(debito);
}

export function codigoComposicaoDebito(debito: Debito): string {
  return debito.identificadorExterno?.trim() || "";
}

export function componentesComposicaoDebito(debito: Debito) {
  const valor = numeroDebito(debito.valorOriginal) || numeroDebito(debito.valor);
  const juros = numeroDebito(debito.juros);
  const multa = numeroDebito(debito.multa);
  const atualiz = numeroDebito(debito.correcao);
  const honor = numeroDebito(debito.honorarios);
  return { valor, juros, multa, atualiz, honor, total: valor + juros + multa + atualiz + honor };
}

function montarLinha(debito: Debito): LinhaAnexoComposicaoDebito {
  const { valor, juros, multa, atualiz, honor, total } = componentesComposicaoDebito(debito);
  return {
    vencimento: vencimentoAnexo(debito),
    comp: compDebito(debito),
    cod: codigoComposicaoDebito(debito),
    descricao: debito.descricao?.trim() || "—",
    valor: numeroMoedaPt(valor),
    juros: numeroMoedaPt(juros),
    multa: numeroMoedaPt(multa),
    atualiz: numeroMoedaPt(atualiz),
    honor: numeroMoedaPt(honor),
    total: numeroMoedaPt(total),
  };
}

function somarTotaisDeDebitos(debitos: Debito[]): TotaisAnexoComposicaoDebito {
  const acc = { valor: 0, juros: 0, multa: 0, atualiz: 0, honor: 0, total: 0 };
  for (const debito of debitos) {
    const { valor, juros, multa, atualiz, honor, total } = componentesComposicaoDebito(debito);
    acc.valor += valor;
    acc.juros += juros;
    acc.multa += multa;
    acc.atualiz += atualiz;
    acc.honor += honor;
    acc.total += total;
  }
  return {
    valor: numeroMoedaPt(acc.valor),
    juros: numeroMoedaPt(acc.juros),
    multa: numeroMoedaPt(acc.multa),
    atualiz: numeroMoedaPt(acc.atualiz),
    honor: numeroMoedaPt(acc.honor),
    total: numeroMoedaPt(acc.total),
  };
}

const TOTAIS_VAZIOS: TotaisAnexoComposicaoDebito = {
  valor: numeroMoedaPt(0),
  juros: numeroMoedaPt(0),
  multa: numeroMoedaPt(0),
  atualiz: numeroMoedaPt(0),
  honor: numeroMoedaPt(0),
  total: numeroMoedaPt(0),
};

function compararLinhasAnexo(a: Debito, b: Debito): number {
  const da = a.dataVencimento.localeCompare(b.dataVencimento);
  if (da !== 0) return da;
  const desc = a.descricao.localeCompare(b.descricao, "pt-BR");
  if (desc !== 0) return desc;
  return a.id - b.id;
}

/** IDs vinculados na proposta (JSON ou linha em `proposta_negociacao_debito`), na ordem de preferência. */
export function resolverDebitoIdsVinculadosProposta(
  proposta: Pick<PropostaNegociacao, "debitoIds">,
  debitoIdsTabela?: number[],
): number[] {
  const fromJson = (proposta.debitoIds ?? []).filter((id) => Number.isFinite(id) && id > 0);
  if (fromJson.length > 0) return [...new Set(fromJson)];
  const fromTable = (debitoIdsTabela ?? []).filter((id) => Number.isFinite(id) && id > 0);
  if (fromTable.length > 0) return [...new Set(fromTable)];
  return [];
}

/** Monta o Anexo I com os débitos vinculados à proposta (selecionados), no formato do relatório. */
export function montarAnexoComposicaoDebitos(
  proposta: PropostaNegociacao,
  cadastros: Cadastros,
  tituloUnidade: string,
  _dataBase = hojeIso(),
  debitoIdsEfetivos?: number[],
): AnexoComposicaoDebitos {
  const candidatos =
    debitoIdsEfetivos !== undefined
      ? debitoIdsEfetivos
      : resolverDebitoIdsVinculadosProposta(proposta);
  const idsSelecionados = new Set(candidatos.filter((id) => Number.isFinite(id) && id > 0));
  const daUnidade = cadastros.debitos.filter((item) => item.unidadeId === proposta.unidadeId);
  const debitos = (
    idsSelecionados.size > 0
      ? daUnidade.filter((item) => idsSelecionados.has(item.id))
      : daUnidade.filter((item) => debitoEmAbertoOperacional(item))
  ).sort(compararLinhasAnexo);

  const linhas = debitos.map((debito) => montarLinha(debito));
  const totais = debitos.length > 0 ? somarTotaisDeDebitos(debitos) : TOTAIS_VAZIOS;

  return {
    tituloUnidade: tituloUnidade.trim() || "—",
    linhas,
    totais,
  };
}
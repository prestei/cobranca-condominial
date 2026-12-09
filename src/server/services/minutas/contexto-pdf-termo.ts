import {
  formatarData,
  formatarMoeda,
  type Cadastros,
  type Debito,
  type PropostaNegociacao,
} from "@/data/catalogo";
import {
  montarMapaVariaveisMinuta,
  type ContextoPreenchimentoMinuta,
} from "@/lib/minutas/preencher-variaveis";

export type LinhaTabelaComposicao = [
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
];

export type ContextoPdfTermoAcordo = ContextoPreenchimentoMinuta & {
  variaveis: Record<string, string>;
  linhasComposicao: LinhaTabelaComposicao[];
  totaisComposicao: LinhaTabelaComposicao;
  periodoDebitos: string;
};

function moedaTermo(value: string): string {
  if (!value.trim()) return "—";
  return formatarMoeda(value).replace(/\u00a0/g, "").replace(/ /g, "");
}

function parseValor(value: string): number {
  const n = Number(String(value).replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

function honorariosLinha(item: Debito): number {
  const total = parseValor(item.valorAtualizado || item.valor || item.valorOriginal);
  const soma =
    parseValor(item.valorOriginal || item.valor) +
    parseValor(item.juros) +
    parseValor(item.multa) +
    parseValor(item.correcao);
  const honor = total - soma;
  return honor > 0.005 ? honor : 0;
}

function codigoDebito(item: Debito): string {
  const ext = item.identificadorExterno?.trim();
  if (ext) return ext;
  const match = /^\s*(\d+)/.exec(item.descricao ?? "");
  return match?.[1] ?? "—";
}

function linhaDebito(item: Debito): LinhaTabelaComposicao {
  const valor = item.valorOriginal?.trim() || item.valor?.trim() || "0";
  const total = item.valorAtualizado?.trim() || valor;
  const honor = honorariosLinha(item);
  return [
    formatarData(item.dataVencimento),
    item.referencia?.trim() || "—",
    codigoDebito(item),
    item.descricao?.trim() || "—",
    moedaTermo(valor),
    moedaTermo(item.juros || "0"),
    moedaTermo(item.multa || "0"),
    moedaTermo(item.correcao || "0"),
    moedaTermo(String(honor)),
    moedaTermo(total),
  ];
}

function referenciaParaOrdenacao(ref: string): number {
  const partes = ref.trim().split("/");
  if (partes.length !== 2) return 0;
  const mes = Number(partes[0]);
  const ano = Number(partes[1]);
  if (!mes || !ano) return 0;
  return ano * 100 + mes;
}

function periodoDosDebitos(debitos: Debito[]): string {
  if (debitos.length === 0) return "—";
  const refs = debitos
    .map((item) => item.referencia?.trim())
    .filter((ref): ref is string => Boolean(ref));
  if (refs.length === 0) return "—";
  const ordenadas = [...refs].sort((a, b) => referenciaParaOrdenacao(a) - referenciaParaOrdenacao(b));
  const primeiro = ordenadas[0];
  const ultimo = ordenadas[ordenadas.length - 1];
  if (primeiro === ultimo) return `do mês de ${primeiro}`;
  return `dos meses de ${primeiro} a ${ultimo}`;
}

function totaisDasLinhas(debitos: Debito[]): LinhaTabelaComposicao {
  let valor = 0;
  let juros = 0;
  let multa = 0;
  let correcao = 0;
  let honor = 0;
  let total = 0;
  for (const item of debitos) {
    valor += parseValor(item.valorOriginal || item.valor);
    juros += parseValor(item.juros);
    multa += parseValor(item.multa);
    correcao += parseValor(item.correcao);
    honor += honorariosLinha(item);
    total += parseValor(item.valorAtualizado || item.valor);
  }
  const fmt = (n: number) => moedaTermo(n.toFixed(2));
  return ["", "", "", "Total", fmt(valor), fmt(juros), fmt(multa), fmt(correcao), fmt(honor), fmt(total)];
}

export function montarContextoPdfTermoAcordo(ctx: ContextoPreenchimentoMinuta): ContextoPdfTermoAcordo {
  const variaveis = montarMapaVariaveisMinuta(ctx);
  const ids = new Set(ctx.proposta.debitoIds ?? []);
  const debitos = ctx.cadastros.debitos
    .filter((item) => ids.has(item.id))
    .sort((a, b) => referenciaParaOrdenacao(a.referencia ?? "") - referenciaParaOrdenacao(b.referencia ?? ""));
  const linhasComposicao = debitos.map(linhaDebito);
  const totaisComposicao =
    debitos.length > 0
      ? totaisDasLinhas(debitos)
      : (["", "", "", "Total", "—", "—", "—", "—", "—", "—"] as LinhaTabelaComposicao);

  for (const chave of ["VALOR_NEGOCIADO", "VALOR_ENTRADA", "VALOR_PARCELA", "VALOR_DIVIDA_ORIGINAL"] as const) {
    const bruto = variaveis[chave];
    if (bruto && bruto !== "—") {
      variaveis[chave] = bruto.replace(/\u00a0/g, "").replace(/ /g, "");
    }
  }
  variaveis.PERIODO_DEBITOS = periodoDosDebitos(debitos);

  return {
    ...ctx,
    variaveis,
    linhasComposicao,
    totaisComposicao,
    periodoDebitos: periodoDosDebitos(debitos),
  };
}
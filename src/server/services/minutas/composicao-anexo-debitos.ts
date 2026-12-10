import {
  formatarData,
  persistedDebtBalanceAmount,
  type Cadastros,
  type Debito,
  type PropostaNegociacao,
} from "@/data/catalogo";
export type LinhaAnexoComposicaoDebito = {
  venc: string;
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

/** Mesmo cabeçalho do relatório de inadimplência com composição (Superlógica). */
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

function numeroDebito(valor: string | undefined): number {
  const t = valor?.trim();
  if (!t) return 0;
  const n = Number(t);
  return Number.isFinite(n) ? n : 0;
}

function arredondarMoeda(valor: number): number {
  return Math.round(valor * 100) / 100;
}

/** Valores sem símbolo R$ — como no PDF da administradora. */
function numeroCelula(valor: number): string {
  return valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function vencimentoCurto(dataVencimento: string): string {
  const completa = formatarData(dataVencimento);
  const partes = completa.match(/^(\d{2}\/\d{2})\/(\d{4})$/);
  if (partes) return `${partes[1]}/${partes[2].slice(-2)}`;
  return completa || "—";
}

function mesRefDebito(debito: Debito): string {
  const ref = debito.referencia?.trim() ?? "";
  if (/^\d{2}\/\d{4}$/.test(ref)) return ref;
  const parte = debito.dataVencimento.trim().split("T")[0] ?? "";
  const [ano, mes] = parte.split("-");
  if (ano && mes) return `${mes}/${ano}`;
  return ref || "—";
}

function codigoCobranca(debito: Debito): string {
  const cod = debito.identificadorExterno?.trim();
  return cod || "—";
}

function honorariosDebito(debito: Debito): number {
  const total = persistedDebtBalanceAmount(debito);
  const valor = numeroDebito(debito.valorOriginal) || numeroDebito(debito.valor);
  const encargos =
    valor +
    numeroDebito(debito.juros) +
    numeroDebito(debito.multa) +
    numeroDebito(debito.correcao);
  return Math.max(0, arredondarMoeda(total - encargos));
}

function montarLinha(debito: Debito): LinhaAnexoComposicaoDebito {
  const valor = numeroDebito(debito.valorOriginal) || numeroDebito(debito.valor);
  const juros = numeroDebito(debito.juros);
  const multa = numeroDebito(debito.multa);
  const atualiz = numeroDebito(debito.correcao);
  const honor = honorariosDebito(debito);
  const total = persistedDebtBalanceAmount(debito);
  return {
    venc: vencimentoCurto(debito.dataVencimento),
    comp: mesRefDebito(debito),
    cod: codigoCobranca(debito),
    descricao: debito.descricao?.trim() || "—",
    valor: numeroCelula(valor),
    juros: numeroCelula(juros),
    multa: numeroCelula(multa),
    atualiz: numeroCelula(atualiz),
    honor: numeroCelula(honor),
    total: numeroCelula(total),
  };
}

function somarTotaisDeDebitos(debitos: Debito[]): TotaisAnexoComposicaoDebito {
  const acc = { valor: 0, juros: 0, multa: 0, atualiz: 0, honor: 0, total: 0 };
  for (const debito of debitos) {
    acc.valor += numeroDebito(debito.valorOriginal) || numeroDebito(debito.valor);
    acc.juros += numeroDebito(debito.juros);
    acc.multa += numeroDebito(debito.multa);
    acc.atualiz += numeroDebito(debito.correcao);
    acc.honor += honorariosDebito(debito);
    acc.total += persistedDebtBalanceAmount(debito);
  }
  return {
    valor: numeroCelula(acc.valor),
    juros: numeroCelula(acc.juros),
    multa: numeroCelula(acc.multa),
    atualiz: numeroCelula(acc.atualiz),
    honor: numeroCelula(acc.honor),
    total: numeroCelula(acc.total),
  };
}

const TOTAIS_VAZIOS: TotaisAnexoComposicaoDebito = {
  valor: numeroCelula(0),
  juros: numeroCelula(0),
  multa: numeroCelula(0),
  atualiz: numeroCelula(0),
  honor: numeroCelula(0),
  total: numeroCelula(0),
};

function compararLinhasAnexo(a: Debito, b: Debito): number {
  const da = a.dataVencimento.localeCompare(b.dataVencimento);
  if (da !== 0) return da;
  const desc = a.descricao.localeCompare(b.descricao, "pt-BR");
  if (desc !== 0) return desc;
  return a.id - b.id;
}

/** Monta o Anexo I (composição do débito no formato do relatório com encargos). */
export function montarAnexoComposicaoDebitos(
  proposta: PropostaNegociacao,
  cadastros: Cadastros,
  tituloUnidade: string,
): AnexoComposicaoDebitos {
  const ids = new Set(proposta.debitoIds ?? []);
  const debitos = cadastros.debitos.filter((item) => ids.has(item.id)).sort(compararLinhasAnexo);

  const linhas = debitos.map((debito) => montarLinha(debito));
  const totais = debitos.length > 0 ? somarTotaisDeDebitos(debitos) : TOTAIS_VAZIOS;

  return {
    tituloUnidade: tituloUnidade.trim() || "—",
    linhas,
    totais,
  };
}
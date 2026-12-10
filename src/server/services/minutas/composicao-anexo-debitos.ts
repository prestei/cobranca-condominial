import {
  debitoEmAbertoOperacional,
  formatarData,
  formatarMoeda,
  hojeIso,
  persistedDebtBalanceAmount,
  type Cadastros,
  type Debito,
  type PropostaNegociacao,
} from "@/data/catalogo";
import { diasAtrasoDebito } from "@/lib/debitos/recorte-listagem-operacional";

export type LinhaAnexoComposicaoDebito = {
  lancamento: string;
  mesRef: string;
  vencimento: string;
  valor: string;
  juros: string;
  multa: string;
  correcao: string;
  procRec: string;
  dias: string;
};

export type TotaisAnexoComposicaoDebito = {
  valor: string;
  juros: string;
  multa: string;
  correcao: string;
  procRec: string;
  dias: string;
};

export type AnexoComposicaoDebitos = {
  tituloUnidade: string;
  linhas: LinhaAnexoComposicaoDebito[];
  totais: TotaisAnexoComposicaoDebito;
};

/** Mesmas colunas do relatório de inadimplência da unidade. */
const CABECALHO_COLUNAS = [
  "Lançamento",
  "Mês ref.",
  "Venc.",
  "Valor",
  "Juros",
  "Multa",
  "Correção",
  "Proc. / rec.",
  "Dias",
] as const;

export const COLUNAS_ANEXO_COMPOSICAO_DEBITOS = CABECALHO_COLUNAS;

function numeroDebito(valor: string | undefined): number {
  const t = valor?.trim();
  if (!t) return 0;
  const n = Number(t);
  return Number.isFinite(n) ? n : 0;
}

function moedaCelula(valor: number): string {
  return formatarMoeda(valor.toFixed(2));
}

function mesRefDebito(debito: Debito): string {
  const ref = debito.referencia?.trim() ?? "";
  if (/^\d{2}\/\d{4}$/.test(ref)) return ref;
  const parte = debito.dataVencimento.trim().split("T")[0] ?? "";
  const [ano, mes] = parte.split("-");
  if (ano && mes) return `${mes}/${ano}`;
  return ref || "—";
}

function montarLinha(debito: Debito, dataBase: string): LinhaAnexoComposicaoDebito {
  const valor = numeroDebito(debito.valorOriginal) || numeroDebito(debito.valor);
  const juros = numeroDebito(debito.juros);
  const multa = numeroDebito(debito.multa);
  const correcao = numeroDebito(debito.correcao);
  const procRec = persistedDebtBalanceAmount(debito);
  const dias = diasAtrasoDebito(debito, dataBase);
  return {
    lancamento: debito.descricao?.trim() || "—",
    mesRef: mesRefDebito(debito),
    vencimento: formatarData(debito.dataVencimento) || "—",
    valor: moedaCelula(valor),
    juros: moedaCelula(juros),
    multa: moedaCelula(multa),
    correcao: moedaCelula(correcao),
    procRec: moedaCelula(procRec),
    dias: dias === null ? "—" : String(dias),
  };
}

function somarTotaisDeDebitos(debitos: Debito[]): TotaisAnexoComposicaoDebito {
  const acc = { valor: 0, juros: 0, multa: 0, correcao: 0, procRec: 0 };
  for (const debito of debitos) {
    acc.valor += numeroDebito(debito.valorOriginal) || numeroDebito(debito.valor);
    acc.juros += numeroDebito(debito.juros);
    acc.multa += numeroDebito(debito.multa);
    acc.correcao += numeroDebito(debito.correcao);
    acc.procRec += persistedDebtBalanceAmount(debito);
  }
  return {
    valor: moedaCelula(acc.valor),
    juros: moedaCelula(acc.juros),
    multa: moedaCelula(acc.multa),
    correcao: moedaCelula(acc.correcao),
    procRec: moedaCelula(acc.procRec),
    dias: "—",
  };
}

const TOTAIS_VAZIOS: TotaisAnexoComposicaoDebito = {
  valor: moedaCelula(0),
  juros: moedaCelula(0),
  multa: moedaCelula(0),
  correcao: moedaCelula(0),
  procRec: moedaCelula(0),
  dias: "—",
};

function compararLinhasAnexo(a: Debito, b: Debito): number {
  const da = a.dataVencimento.localeCompare(b.dataVencimento);
  if (da !== 0) return da;
  const desc = a.descricao.localeCompare(b.descricao, "pt-BR");
  if (desc !== 0) return desc;
  return a.id - b.id;
}

/** Monta o Anexo I com a inadimplência em aberto da unidade, no formato do relatório. */
export function montarAnexoComposicaoDebitos(
  proposta: PropostaNegociacao,
  cadastros: Cadastros,
  tituloUnidade: string,
  dataBase = hojeIso(),
): AnexoComposicaoDebitos {
  const debitos = cadastros.debitos
    .filter((item) => item.unidadeId === proposta.unidadeId && debitoEmAbertoOperacional(item))
    .sort(compararLinhasAnexo);

  const linhas = debitos.map((debito) => montarLinha(debito, dataBase));
  const totais = debitos.length > 0 ? somarTotaisDeDebitos(debitos) : TOTAIS_VAZIOS;

  return {
    tituloUnidade: tituloUnidade.trim() || "—",
    linhas,
    totais,
  };
}
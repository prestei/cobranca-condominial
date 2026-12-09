import type { Cadastros, Debito, PropostaNegociacao } from "@/data/catalogo";

export type LinhaAnexoComposicaoDebito = {
  vencimento: string;
  competencia: string;
  codigo: string;
  descricao: string;
  valor: string;
  juros: string;
  multa: string;
  atualizacao: string;
  honorarios: string;
  total: string;
};

export type TotaisAnexoComposicaoDebito = {
  valor: string;
  juros: string;
  multa: string;
  atualizacao: string;
  honorarios: string;
  total: string;
};

export type AnexoComposicaoDebitos = {
  tituloUnidade: string;
  linhas: LinhaAnexoComposicaoDebito[];
  totais: TotaisAnexoComposicaoDebito;
};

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

function moedaCelula(valor: number): string {
  return valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatarVencimentoCurto(dataIso: string): string {
  const parte = dataIso.trim().split("T")[0] ?? "";
  const [ano, mes, dia] = parte.split("-");
  if (!ano || !mes || !dia) return "";
  return `${dia.padStart(2, "0")}/${mes.padStart(2, "0")}/${ano.slice(-2)}`;
}

function formatarCompetencia(debito: Debito): string {
  const ref = debito.referencia?.trim() ?? "";
  if (/^\d{2}\/\d{4}$/.test(ref)) return ref;
  const parte = debito.dataVencimento.trim().split("T")[0] ?? "";
  const [ano, mes] = parte.split("-");
  if (ano && mes) return `${mes}/${ano}`;
  return ref || "—";
}

function honorariosLinha(debito: Debito): number {
  const total =
    numeroDebito(debito.valorAtualizado) || numeroDebito(debito.valor) || numeroDebito(debito.valorOriginal);
  const base = numeroDebito(debito.valorOriginal) || numeroDebito(debito.valor);
  const somaComponentes =
    base + numeroDebito(debito.juros) + numeroDebito(debito.multa) + numeroDebito(debito.correcao);
  const honor = total - somaComponentes;
  return honor > 0.005 ? honor : 0;
}

function totalLinha(debito: Debito): number {
  const total = numeroDebito(debito.valorAtualizado);
  if (total > 0) return total;
  const base = numeroDebito(debito.valorOriginal) || numeroDebito(debito.valor);
  return (
    base +
    numeroDebito(debito.juros) +
    numeroDebito(debito.multa) +
    numeroDebito(debito.correcao) +
    honorariosLinha(debito)
  );
}

function montarLinha(debito: Debito): LinhaAnexoComposicaoDebito {
  const base = numeroDebito(debito.valorOriginal) || numeroDebito(debito.valor);
  const juros = numeroDebito(debito.juros);
  const multa = numeroDebito(debito.multa);
  const atualizacao = numeroDebito(debito.correcao);
  const honorarios = honorariosLinha(debito);
  const total = totalLinha(debito);

  return {
    vencimento: formatarVencimentoCurto(debito.dataVencimento),
    competencia: formatarCompetencia(debito),
    codigo: debito.identificadorExterno?.trim() || "—",
    descricao: debito.descricao?.trim() || "—",
    valor: moedaCelula(base),
    juros: moedaCelula(juros),
    multa: moedaCelula(multa),
    atualizacao: moedaCelula(atualizacao),
    honorarios: moedaCelula(honorarios),
    total: moedaCelula(total),
  };
}

function somarTotaisDeDebitos(debitos: Debito[]): TotaisAnexoComposicaoDebito {
  const acc = { valor: 0, juros: 0, multa: 0, atualizacao: 0, honorarios: 0, total: 0 };
  for (const debito of debitos) {
    const base = numeroDebito(debito.valorOriginal) || numeroDebito(debito.valor);
    acc.valor += base;
    acc.juros += numeroDebito(debito.juros);
    acc.multa += numeroDebito(debito.multa);
    acc.atualizacao += numeroDebito(debito.correcao);
    acc.honorarios += honorariosLinha(debito);
    acc.total += totalLinha(debito);
  }
  return {
    valor: moedaCelula(acc.valor),
    juros: moedaCelula(acc.juros),
    multa: moedaCelula(acc.multa),
    atualizacao: moedaCelula(acc.atualizacao),
    honorarios: moedaCelula(acc.honorarios),
    total: moedaCelula(acc.total),
  };
}

/** Monta o Anexo I (tabela de composição) para o Google Docs. */
export function montarAnexoComposicaoDebitos(
  proposta: PropostaNegociacao,
  cadastros: Cadastros,
  tituloUnidade: string,
): AnexoComposicaoDebitos {
  const ids = new Set(proposta.debitoIds ?? []);
  const debitos = cadastros.debitos
    .filter((item) => ids.has(item.id))
    .sort((a, b) => {
      const da = a.dataVencimento.localeCompare(b.dataVencimento);
      return da !== 0 ? da : a.id - b.id;
    });

  const linhas = debitos.map(montarLinha);
  const totais =
    debitos.length > 0
      ? somarTotaisDeDebitos(debitos)
      : {
          valor: moedaCelula(0),
          juros: moedaCelula(0),
          multa: moedaCelula(0),
          atualizacao: moedaCelula(0),
          honorarios: moedaCelula(0),
          total: moedaCelula(0),
        };

  return {
    tituloUnidade: tituloUnidade.trim() || "—",
    linhas,
    totais,
  };
}
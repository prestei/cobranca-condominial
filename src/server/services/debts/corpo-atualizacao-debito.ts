import { situacaoInadimplenciaDebito, type Debito } from "@/data/catalogo";

function canon(value: string) {
  return (value ?? "").trim().replace(",", ".");
}

export function corpoAtualizacaoDebito(
  item: Debito,
  extra?: { situacaoInadimplencia?: string; justificativaPrescricao?: string },
) {
  return {
    condominioId: item.condominioId,
    unidadeId: item.unidadeId,
    referencia: item.referencia,
    descricao: item.descricao ?? "",
    dataVencimento: item.dataVencimento,
    valor: canon(item.valor),
    valorOriginal: canon(item.valorOriginal),
    multa: canon(item.multa),
    juros: canon(item.juros),
    correcao: canon(item.correcao),
    honorarios: canon(item.honorarios),
    valorAtualizado: canon(item.valorAtualizado),
    status: item.status,
    dataPagamento: item.dataPagamento ?? "",
    valorPago: canon(item.valorPago),
    origem: item.origem ?? "",
    identificadorExterno: item.identificadorExterno ?? "",
    situacaoInadimplencia: extra?.situacaoInadimplencia ?? situacaoInadimplenciaDebito(item),
    justificativaPrescricao: extra?.justificativaPrescricao ?? item.justificativaPrescricao ?? "",
  };
}
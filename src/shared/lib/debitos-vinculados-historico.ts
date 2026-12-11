import { formatarData, formatarMoeda } from "@/data/catalogo";

export type DebitoHistoricoResumo = {
  id: number;
  referencia: string;
  dataVencimento?: string;
  valorAtualizado?: string;
};

export function debitoParaHistoricoResumo(debito: {
  id: number;
  referencia: string;
  dataVencimento?: string;
  valorAtualizado?: string;
}): DebitoHistoricoResumo {
  return {
    id: debito.id,
    referencia: debito.referencia,
    dataVencimento: debito.dataVencimento,
    valorAtualizado: debito.valorAtualizado,
  };
}

export function mapDebitosHistoricoResumo(
  debitos: Array<{
    id: number;
    referencia: string;
    dataVencimento?: string;
    valorAtualizado?: string;
  }>,
): Map<number, DebitoHistoricoResumo> {
  return new Map(debitos.map((item) => [item.id, debitoParaHistoricoResumo(item)]));
}

/** Valor após ":" quando o conteúdo é só IDs separados por vírgula/espaço. */
export function parseListaIdsDebitos(valor: string): number[] | null {
  const texto = valor.trim();
  if (!texto || !/^[\d\s,]+$/.test(texto)) return null;
  const ids = texto
    .split(/[\s,]+/)
    .map((parte) => Number.parseInt(parte, 10))
    .filter((id) => Number.isFinite(id) && id > 0);
  return ids.length > 0 ? ids : null;
}

export function formatarItemDebitoVinculado(item: DebitoHistoricoResumo): string {
  const referencia = item.referencia.trim() || `Débito ${item.id}`;
  const partes = [referencia];
  const valor = item.valorAtualizado?.trim();
  if (valor) partes.push(formatarMoeda(valor));
  const vencimento = item.dataVencimento?.trim();
  if (vencimento) partes.push(`venc. ${formatarData(vencimento)}`);
  return partes.join(" · ");
}

export function linhaTextoDebitosVinculados(
  debitoIds: number[],
  porId: Map<number, DebitoHistoricoResumo>,
): string {
  if (debitoIds.length === 0) return "";

  const formatados: string[] = [];
  let naoEncontrados = 0;
  for (const id of debitoIds) {
    const debito = porId.get(id);
    if (debito) formatados.push(formatarItemDebitoVinculado(debito));
    else naoEncontrados += 1;
  }

  if (formatados.length === 0) {
    return `${debitoIds.length} débito(s)`;
  }

  let corpo = formatados.join("; ");
  if (naoEncontrados > 0) {
    corpo += `; +${naoEncontrados} não localizado(s)`;
  }
  if (debitoIds.length > 1) {
    return `${debitoIds.length} débitos: ${corpo}`;
  }
  return corpo;
}

export function parteDebitosVinculadosObservacao(
  debitoIds: number[],
  porId: Map<number, DebitoHistoricoResumo>,
): string {
  const corpo = linhaTextoDebitosVinculados(debitoIds, porId);
  return corpo ? `Débitos vinculados: ${corpo}` : "";
}

const ROTULOS_DEBITOS_VINCULADOS = /^débitos(\s+vinculados)?$/i;

export function rotuloEhDebitosVinculados(rotulo: string): boolean {
  return ROTULOS_DEBITOS_VINCULADOS.test(rotulo.trim());
}

/** Converte valor legado (só IDs) ou texto já formatado em itens para exibição. */
export function itensExibicaoDebitosVinculados(
  valor: string,
  porId: Map<number, DebitoHistoricoResumo>,
): string[] {
  const ids = parseListaIdsDebitos(valor);
  if (ids) {
    return ids.map((id) => {
      const debito = porId.get(id);
      return debito ? formatarItemDebitoVinculado(debito) : `Débito ${id}`;
    });
  }

  const semContagem = valor.replace(/^\d+\s+débitos:\s*/i, "").trim();
  if (semContagem.includes(";")) {
    return semContagem
      .split(";")
      .map((parte) => parte.trim())
      .filter(Boolean);
  }

  return valor.trim() ? [valor.trim()] : [];
}

/** Remove linhas «Débitos vinculados: …» — o detalhe fica nos formulários e no painel de débitos. */
export function textoSemDebitosVinculados(texto: string | undefined): string | undefined {
  if (!texto?.trim()) return undefined;
  const linhas = texto
    .split("\n")
    .map((linha) => linha.trim())
    .filter(Boolean)
    .filter((linha) => {
      const indice = linha.indexOf(":");
      if (indice <= 0) return true;
      return !rotuloEhDebitosVinculados(linha.slice(0, indice).trim());
    });
  const junto = linhas.join("\n").trim();
  return junto || undefined;
}
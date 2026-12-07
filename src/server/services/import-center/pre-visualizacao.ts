import { situacaoParaAcaoConflito } from "@/lib/importacao-centro/detecao-duplicidades/aplicar-decisoes";
import type { AcaoConflitoImportacao } from "@/lib/importacao-centro/detecao-duplicidades/types";
import type { LinhaConferencia, SituacaoLinhaImportacao } from "@/lib/importacao-centro/types";
export type {
  ContagensPreVisualizacaoImportacao,
  CorrecaoPreviaSerializada,
  IndicadorPreVisualizacaoImportacao,
  LinhaPreVisualizacaoSerializada,
} from "@/shared/types/import-preview";
import type {
  ContagensPreVisualizacaoImportacao,
  IndicadorPreVisualizacaoImportacao,
  LinhaPreVisualizacaoSerializada,
} from "@/shared/types/import-preview";
export {
  indicadorLinhaPreVisualizacao,
  mensagensLinhaPreVisualizacao,
  situacaoPermiteIgnorarNaPrevia,
  valoresEditadosDaLinha,
} from "@/shared/lib/importacao";
import { indicadorLinhaPreVisualizacao } from "@/shared/lib/importacao";

export function situacaoPermiteIgnorar(situacao: SituacaoLinhaImportacao): boolean {
  return situacao === "duplicado" || situacao === "manual_protegido" || situacao === "atualizacao" || situacao === "novo";
}

export function contarPreVisualizacao(
  linhas: Array<Pick<LinhaConferencia, "linha" | "situacao" | "validacao">>,
  linhasIgnoradas?: ReadonlySet<number>,
): ContagensPreVisualizacaoImportacao {
  let validos = 0;
  let atencao = 0;
  let erros = 0;
  let duplicidades = 0;

  for (const item of linhas) {
    if (linhasIgnoradas?.has(item.linha)) continue;
    const indicador = indicadorLinhaPreVisualizacao(item);
    if (item.situacao === "duplicado") duplicidades += 1;
    if (indicador === "erro") erros += 1;
    else if (indicador === "atencao") atencao += 1;
    else validos += 1;
  }

  return { validos, atencao, erros, duplicidades };
}

export function situacaoEfetivaPreVisualizacao(
  item: Pick<LinhaConferencia, "linha" | "situacao">,
  opts?: {
    linhasIgnoradas?: ReadonlySet<number>;
    decisoes?: ReadonlyMap<number, AcaoConflitoImportacao>;
  },
): SituacaoLinhaImportacao {
  if (opts?.linhasIgnoradas?.has(item.linha)) return "ignorado";
  const decisao = opts?.decisoes?.get(item.linha);
  if (decisao) return situacaoParaAcaoConflito(decisao);
  return item.situacao;
}

export function linhaSeraGravada(
  item: Pick<LinhaConferencia, "linha" | "situacao" | "validacao">,
  linhasIgnoradas?: ReadonlySet<number>,
  decisoes?: ReadonlyMap<number, AcaoConflitoImportacao>,
): boolean {
  const situacao = situacaoEfetivaPreVisualizacao(item, { linhasIgnoradas, decisoes });
  if (
    situacao === "erro" ||
    situacao === "duplicado" ||
    situacao === "manual_protegido" ||
    situacao === "revisao" ||
    situacao === "ignorado"
  ) {
    return false;
  }
  if (item.validacao?.resultado === "erro") return false;
  return situacao === "novo" || situacao === "atualizacao";
}

export function serializarDecisoesLinha(
  decisoes: ReadonlyMap<number, AcaoConflitoImportacao>,
): import("@/lib/importacao-centro/detecao-duplicidades/types").DecisaoLinhaImportacao[] {
  return [...decisoes.entries()]
    .sort(([a], [b]) => a - b)
    .map(([linha, acao]) => ({ linha, acao }));
}

export function serializarLinhasPreVisualizacao(
  linhas: LinhaConferencia[],
  correcoesPorLinha?: Map<number, Record<string, { original: string; corrigido: string }>>,
): LinhaPreVisualizacaoSerializada[] {
  return linhas.map((item) => {
    const correcoesMap = correcoesPorLinha?.get(item.linha);
    const correcoes = correcoesMap
      ? Object.entries(correcoesMap).map(([campo, valores]) => ({
          campo,
          valorOriginal: valores.original,
          valorCorrigido: valores.corrigido,
        }))
      : undefined;
    return {
      linha: item.linha,
      situacao: item.situacao,
      mensagem: item.mensagem,
      resumo: item.resumo,
      conflito: item.conflito,
      validacao: item.validacao,
      correcoes: correcoes?.length ? correcoes : undefined,
    };
  });
}


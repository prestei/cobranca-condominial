import { mesclarResumoLinhaImportacao } from "@/lib/importacao-centro/adaptadores/debitos-resumo";
import type { ColunaPreVisualizacaoImportacao, LinhaPreVisualizacaoImportacaoUi } from "@/components/importacao-pre-visualizacao/types";

/** Código da unidade no resumo (aceita legado "Condomínio · MB-0102"). */
function codigoUnidadeResumo(resumo: Record<string, string>): string {
  const bruto = resumo.unidade?.trim();
  if (!bruto || bruto === "—") return "";
  const separador = bruto.lastIndexOf(" · ");
  if (separador >= 0) {
    const codigo = bruto.slice(separador + 3).trim();
    if (codigo) return codigo;
  }
  return bruto;
}

/** Valor em texto para o formulário de correção (sem máscara de moeda). */
export function valorBrutoCorrecaoColunaPrevia(
  linha: LinhaPreVisualizacaoImportacaoUi,
  coluna: ColunaPreVisualizacaoImportacao,
): string {
  const campo = coluna.campoNormalizado;
  if (!campo) return "";
  const resumo = mesclarResumoLinhaImportacao(linha.resumo, linha.validacao?.dadosOriginais);
  const corrigido = linha.valoresEditados?.[campo]?.trim();
  const corrigidoLegadoIdNumerico =
    corrigido &&
    /^\d+$/.test(corrigido) &&
    (campo === "unidadeIdentificacao" || campo === "condominioNome");
  if (corrigido && !corrigidoLegadoIdNumerico) return corrigido;
  if (campo === "valorAtualizado") {
    const total = resumo.total ?? resumo.valorAtualizado;
    return total && total !== "—" ? total : "";
  }
  if (campo === "unidadeIdentificacao") {
    return codigoUnidadeResumo(resumo);
  }
  const doResumo = resumo[coluna.id] ?? resumo[campo];
  return doResumo && doResumo !== "—" ? doResumo : "";
}
import { diasDeAtraso } from "@/data/catalogo";
import type { LinhaPreVisualizacaoImportacaoUi } from "@/components/importacao-pre-visualizacao/types";
import { isoDataBaseValida } from "@/lib/importacoes/data-base";

/** Vencimento normalizado (`AAAA-MM-DD`) para cálculo na prévia de importação. */
export function vencimentoIsoLinhaPrevia(linha: LinhaPreVisualizacaoImportacaoUi): string | undefined {
  const editado = linha.valoresEditados?.dataVencimento?.trim();
  if (editado && /^\d{4}-\d{2}-\d{2}$/.test(editado)) return editado;

  const normalizado = linha.validacao?.camposNormalizados?.dataVencimento?.normalizado?.trim();
  if (normalizado && /^\d{4}-\d{2}-\d{2}$/.test(normalizado)) return normalizado;

  const bruto = linha.resumo?.vencimento?.trim();
  if (!bruto || bruto === "—") return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(bruto)) return bruto;

  const br = bruto.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;

  return undefined;
}

/** Dias em atraso na data-base da conferência (data-base menos vencimento). */
export function diasAtrasoLinhaPrevia(linha: LinhaPreVisualizacaoImportacaoUi, dataBase: string | undefined): string {
  const base = isoDataBaseValida(dataBase);
  const vencimento = vencimentoIsoLinhaPrevia(linha);
  if (!base || !vencimento || vencimento > base) return "—";
  return String(diasDeAtraso(vencimento, base));
}
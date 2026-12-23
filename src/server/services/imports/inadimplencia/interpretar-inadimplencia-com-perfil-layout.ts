import { interpretarTextoRelatorioInadimplenciaComposicao } from "@/lib/importacoes/inadimplencia/interpretar-relatorio-composicao";
import { interpretarTextoRelatorioInadimplenciaGestao } from "@/lib/importacoes/inadimplencia/interpretar-relatorio-gestao-condominial";
import type { ResultadoInterpretacaoRelatorioInadimplencia } from "@/lib/importacoes/inadimplencia/interpretar-relatorio-gestao-condominial";
import type { PerfilLayoutInadimplenciaIa } from "@/lib/importacoes/inadimplencia/perfil-layout-inadimplencia-ia";

/** Aplica perfil de layout em TODO o texto do PDF (sem mapa linha a linha). */
export function interpretarTextoInadimplenciaComPerfilLayout(
  textoBruto: string,
  perfil: PerfilLayoutInadimplenciaIa,
): ResultadoInterpretacaoRelatorioInadimplencia {
  if (perfil.familia === "gestao") {
    return interpretarTextoRelatorioInadimplenciaGestao(textoBruto);
  }
  return interpretarTextoRelatorioInadimplenciaComposicao(textoBruto, {
    perfilLayout: perfil,
    origemPerfilIa: true,
  });
}
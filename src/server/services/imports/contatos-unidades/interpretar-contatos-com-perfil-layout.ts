import {
  interpretarTextoRelatorioContatosUnidades,
  type ResultadoInterpretacaoContatosUnidades,
} from "@/lib/importacoes/contatos-unidades/interpretar-relatorio-contatos";
import type { PerfilLayoutContatosUnidadesIa } from "@/lib/importacoes/contatos-unidades/perfil-layout-contatos-unidades-ia";

export function interpretarTextoContatosUnidadesComPerfilLayout(
  texto: string,
  perfil: PerfilLayoutContatosUnidadesIa,
  paginas = 1,
): ResultadoInterpretacaoContatosUnidades {
  return interpretarTextoRelatorioContatosUnidades(texto, paginas, {
    perfilLayout: perfil,
    origemPerfilIa: true,
  });
}
import type { PerfilLayoutInadimplenciaIa } from "@/lib/importacoes/inadimplencia/perfil-layout-inadimplencia-ia";

const ROTULO_ESTILO_UNIDADE: Record<string, string> = {
  classico_traco: "código da unidade com traço e nome (ex.: 118 - Responsável ou 002-01 - Nome)",
  numero_rotulo_traco: "número + rótulo do empreendimento + traço + responsável (ex.: 0502 Central Park - Nome)",
  somente_codigo: "só o código na linha, responsável na linha seguinte",
  generico_traco: "texto identificador - responsável (ex.: CJTO 091 - Empresa)",
};

function textoColunaCompetencia(tem: boolean | null): string {
  if (tem === true) return "com coluna de competência (Venc. + Comp. + Cód. + Descrição)";
  if (tem === false) return "sem coluna de competência (Venc. + Cód. + Descrição; referência derivada do vencimento)";
  return "competência detectada automaticamente (cabeçalho ou amostra)";
}

/** Texto para operador: estrutura que a importação tentará seguir após classificação por IA. */
export function resumirEstruturaPerfilInadimplencia(perfil: PerfilLayoutInadimplenciaIa): string {
  if (perfil.familia === "gestao") {
    return "Relatório Gestão Condominial / UNIDADES INADIMPLENTES — leitura pelo layout de gestão (não composição tabular).";
  }

  const estilos = perfil.estilosUnidade
    .map((id) => ROTULO_ESTILO_UNIDADE[id] ?? id)
    .join("; depois ");
  const responsavel = perfil.responsavelNaLinhaSeguinte
    ? "Responsável pode vir na linha abaixo do código da unidade."
    : "Responsável na mesma linha da unidade.";
  const codigo =
    perfil.indiciosColunaCod === true
      ? "Tabela com coluna Cód. da administradora."
      : perfil.indiciosColunaCod === false
        ? "Tabela sem coluna Cód."
        : "Coluna Cód. inferida pelo cabeçalho.";
  const lancamentos = textoColunaCompetencia(perfil.temColunaCompetencia);

  return [
    "Composição Superlógica (tabela de lançamentos).",
    lancamentos,
    `Unidade: ${estilos}.`,
    responsavel,
    codigo,
  ].join(" ");
}
/** Perfis fechados — a IA só escolhe entre opções conhecidas (sem regex nem mapa de linhas). */

export const ESTILOS_UNIDADE_COMPOSICAO_IA = [
  /** `12 -`, `002 01 -`, `001-05 -`, `A-0104 -` */
  "classico_traco",
  /** `0803 Central Park - Nome` (código numérico da unidade + rótulo + traço) */
  "numero_rotulo_traco",
  /** só `0803` na linha (responsável na linha seguinte) */
  "somente_codigo",
  /** fallback: `identificador - Responsável` */
  "generico_traco",
] as const;

export type EstiloUnidadeComposicaoIa = (typeof ESTILOS_UNIDADE_COMPOSICAO_IA)[number];

export type FamiliaRelatorioInadimplenciaIa = "composicao" | "gestao";

export type PerfilLayoutInadimplenciaIa = {
  familia: FamiliaRelatorioInadimplenciaIa;
  /** Ordem de tentativa na leitura do PDF completo. */
  estilosUnidade: EstiloUnidadeComposicaoIa[];
  responsavelNaLinhaSeguinte: boolean;
  /** `null` = detectar pelo cabeçalho da tabela no texto. */
  indiciosColunaCod: boolean | null;
  /** `null` = tentar venc.+comp. e venc.+código; `false` = só venc.+código (sem Comp.). */
  temColunaCompetencia: boolean | null;
};

export const PERFIL_COMPOSICAO_PADRAO: PerfilLayoutInadimplenciaIa = {
  familia: "composicao",
  estilosUnidade: [...ESTILOS_UNIDADE_COMPOSICAO_IA],
  responsavelNaLinhaSeguinte: true,
  indiciosColunaCod: null,
  temColunaCompetencia: null,
};

export const PAGINAS_AMOSTRA_IA_PADRAO = 6;

function estiloValido(valor: string): valor is EstiloUnidadeComposicaoIa {
  return (ESTILOS_UNIDADE_COMPOSICAO_IA as readonly string[]).includes(valor);
}

export function normalizarPerfilLayoutInadimplenciaIa(raw: unknown): PerfilLayoutInadimplenciaIa | null {
  if (!raw || typeof raw !== "object") return null;
  const objeto = raw as Record<string, unknown>;
  const familia = objeto.familia === "gestao" ? "gestao" : objeto.familia === "composicao" ? "composicao" : null;
  if (!familia) return null;

  const estilosRaw = Array.isArray(objeto.estilosUnidade) ? objeto.estilosUnidade : [];
  const estilosUnidade = estilosRaw
    .filter((item): item is string => typeof item === "string")
    .filter(estiloValido);
  const estilos =
    estilosUnidade.length > 0 ? estilosUnidade : [...PERFIL_COMPOSICAO_PADRAO.estilosUnidade];

  const responsavelNaLinhaSeguinte =
    typeof objeto.responsavelNaLinhaSeguinte === "boolean" ? objeto.responsavelNaLinhaSeguinte : true;

  let indiciosColunaCod: boolean | null = null;
  if (typeof objeto.indiciosColunaCod === "boolean") indiciosColunaCod = objeto.indiciosColunaCod;

  let temColunaCompetencia: boolean | null = null;
  if (typeof objeto.temColunaCompetencia === "boolean") temColunaCompetencia = objeto.temColunaCompetencia;

  return {
    familia,
    estilosUnidade: familia === "gestao" ? [] : estilos,
    responsavelNaLinhaSeguinte,
    indiciosColunaCod,
    temColunaCompetencia,
  };
}
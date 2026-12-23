/** Perfis fechados — IA só escolhe opções; leitura integral continua determinística. */

export const ESTILOS_UNIDADE_CONTATOS_IA = [
  /** `001 01 Nome …` */
  "bloco_apto",
  /** `130.1 Nome …` */
  "pontuada",
  /** `001 Nome …` */
  "simples",
] as const;

export type EstiloUnidadeContatosIa = (typeof ESTILOS_UNIDADE_CONTATOS_IA)[number];

export type PerfilLayoutContatosUnidadesIa = {
  estilosUnidadeInicioNome: EstiloUnidadeContatosIa[];
  /** Linhas mais indentadas que isso são tratadas como continuação de endereço (padrão 40). */
  indentacaoContinuacaoEndereco: number;
  /** Fragmentos de nome ignorados se a indentação exceder este valor (padrão 40). */
  indentacaoMaxFragmentoNome: number;
};

export const PERFIL_CONTATOS_PADRAO: PerfilLayoutContatosUnidadesIa = {
  estilosUnidadeInicioNome: [...ESTILOS_UNIDADE_CONTATOS_IA],
  indentacaoContinuacaoEndereco: 40,
  indentacaoMaxFragmentoNome: 40,
};

function estiloValido(valor: string): valor is EstiloUnidadeContatosIa {
  return (ESTILOS_UNIDADE_CONTATOS_IA as readonly string[]).includes(valor);
}

export function normalizarPerfilLayoutContatosUnidadesIa(raw: unknown): PerfilLayoutContatosUnidadesIa | null {
  if (!raw || typeof raw !== "object") return null;
  const objeto = raw as Record<string, unknown>;

  const estilosRaw = Array.isArray(objeto.estilosUnidadeInicioNome) ? objeto.estilosUnidadeInicioNome : [];
  const estilosUnidadeInicioNome = estilosRaw
    .filter((item): item is string => typeof item === "string")
    .filter(estiloValido);

  const indentacaoContinuacaoEndereco =
    typeof objeto.indentacaoContinuacaoEndereco === "number" && objeto.indentacaoContinuacaoEndereco >= 0
      ? Math.round(objeto.indentacaoContinuacaoEndereco)
      : PERFIL_CONTATOS_PADRAO.indentacaoContinuacaoEndereco;

  const indentacaoMaxFragmentoNome =
    typeof objeto.indentacaoMaxFragmentoNome === "number" && objeto.indentacaoMaxFragmentoNome >= 0
      ? Math.round(objeto.indentacaoMaxFragmentoNome)
      : PERFIL_CONTATOS_PADRAO.indentacaoMaxFragmentoNome;

  return {
    estilosUnidadeInicioNome:
      estilosUnidadeInicioNome.length > 0
        ? estilosUnidadeInicioNome
        : [...PERFIL_CONTATOS_PADRAO.estilosUnidadeInicioNome],
    indentacaoContinuacaoEndereco,
    indentacaoMaxFragmentoNome,
  };
}
import { formatarData, type Atendimento } from "@/data/catalogo";

type RotulosUnidade = {
  condominioNome: string;
  unidadeIdentificacao: string;
};

export function segmentosDescricaoLembrete(segments: Array<string | null | undefined>): string {
  return segments
    .map((parte) => parte?.trim())
    .filter((parte): parte is string => Boolean(parte))
    .join(" · ");
}

export async function rotulosUnidadeEstruturados(
  unidadeId: number,
  resolver: (id: number) => Promise<{ condominioNome: string; identificacao: string } | null>,
): Promise<RotulosUnidade> {
  const unidade = await resolver(unidadeId);
  return {
    condominioNome: unidade?.condominioNome ?? "—",
    unidadeIdentificacao: unidade?.identificacao ?? "—",
  };
}

export function montarDescricaoNotificacaoRetorno(
  rotulos: RotulosUnidade,
  atendimento: Pick<Atendimento, "dataProximaAcao" | "proximaAcao" | "assunto" | "canal">,
  opts?: { lembreteHoje?: boolean },
): string {
  const quando = formatarData(atendimento.dataProximaAcao);
  const acao = atendimento.proximaAcao?.trim() || atendimento.assunto?.trim() || "Retorno pendente";
  const canal = atendimento.canal?.trim();

  return segmentosDescricaoLembrete([
    `Condomínio: ${rotulos.condominioNome}`,
    `Unidade: ${rotulos.unidadeIdentificacao}`,
    `Próxima ação: ${acao}`,
    opts?.lembreteHoje ? `Lembrete: hoje${quando.includes(":") ? ` às ${quando.split(" ").slice(-1)[0]}` : ""}` : `Previsto para: ${quando}`,
    canal ? `Canal: ${canal}` : null,
  ]);
}

export function tituloNotificacaoRetornoAgendado(rotulos: RotulosUnidade): string {
  return `Retorno agendado · ${rotulos.unidadeIdentificacao}`;
}

export function tituloNotificacaoRetornoLembreteHoje(rotulos: RotulosUnidade): string {
  return `Lembrete: retorno hoje · ${rotulos.unidadeIdentificacao}`;
}

export function montarDescricaoCobrancaAtribuida(
  rotulos: RotulosUnidade,
  motivo: string,
): string {
  return segmentosDescricaoLembrete([
    `Condomínio: ${rotulos.condominioNome}`,
    `Unidade: ${rotulos.unidadeIdentificacao}`,
    `Motivo: ${motivo || "Nova atribuição"}`,
    "Ação sugerida: conferir a unidade na fila de atendimentos",
  ]);
}

export function tituloCobrancaAtribuida(unidadeIdentificacao: string): string {
  return `Nova cobrança na carteira · ${unidadeIdentificacao}`;
}

export function montarDescricaoCobrancaAtribuidaLote(qtd: number, motivo?: string): string {
  return segmentosDescricaoLembrete([
    `Unidades: ${qtd} novas atribuições`,
    motivo ? `Motivo: ${motivo}` : null,
    "Ação sugerida: revisar a fila de atendimentos",
  ]);
}

export function montarDescricaoEtapaAcordoPendente(
  rotulos: RotulosUnidade,
  etapaLabel: string,
  etapaDescricao: string,
  opts?: { lembrete?: boolean },
): string {
  return segmentosDescricaoLembrete([
    `Condomínio: ${rotulos.condominioNome}`,
    `Unidade: ${rotulos.unidadeIdentificacao}`,
    `Etapa: ${etapaLabel}`,
    `Pendência: ${etapaDescricao}`,
    opts?.lembrete ? "Lembrete: etapa ainda em aberto hoje" : null,
  ]);
}

export function montarDescricaoPropostaNegociacaoAtualizada(
  rotulos: RotulosUnidade,
  status: string,
  detalhe?: string,
): string {
  return segmentosDescricaoLembrete([
    `Condomínio: ${rotulos.condominioNome}`,
    `Unidade: ${rotulos.unidadeIdentificacao}`,
    `Status: ${status}`,
    detalhe?.trim() || "Valores ou condições do acordo foram ajustados.",
    "Ação sugerida: revisar a proposta em Negociações",
  ]);
}
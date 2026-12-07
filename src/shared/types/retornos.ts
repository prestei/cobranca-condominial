export type RetornoAgendaItem = {
  atendimentoId: string;
  unidadeId: number;
  condominioId: number;
  condominioNome: string;
  unidadeLabel: string;
  codigoRe: string | null;
  atendenteCarteiraId: number | null;
  dataPrevista: string;
  situacaoAgenda: "atrasado" | "hoje" | "semana" | "agendado" | "concluido";
  dataHoraAtendimento: string;
  atendimentoAutorId: number;
  atendimentoAutorNome: string;
  proximaAcao: string;
  observacao: string;
  retornoConcluidoEm: string | null;
  retornoConcluidoPorId: number | null;
  retornoConcluidoPorNome: string | null;
};

export type RetornoAgendaFiltros = {
  estado?: "pendente" | "concluido" | "todos";
  situacao?: "atrasado" | "hoje" | "semana" | "agendado" | "todos";
  de?: string;
  ate?: string;
  condominioId?: number;
  atendenteId?: number;
  codigoRe?: string;
  busca?: string;
};
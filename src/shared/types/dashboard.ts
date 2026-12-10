import type {
  CategoriaPendenciaId,
  FaixaAtrasoDashboardId,
  TipoPendenciaId,
} from "@/lib/dashboard/labels";

export type { FaixaAtrasoDashboardId } from "@/lib/dashboard/labels";

export type DashboardPerfil = "administradora" | "atendente" | "advogado";

export type MetaPainelIndicadores = {
  geradoEm: string;
  filtros: string[];
};

export type DebitoIndicadores = {
  totalOriginal: number;
  totalAtualizado: number;
  ateLimite: number;
  acimaLimite: number;
  unidadesDevedoras: number;
  percentualUnidades: number | null;
  percentualValor: number | null;
  valorVencidoNaoPagoPeriodo: number;
  valorTotalEmitidoPeriodo: number | null;
  quantidadeEmAberto: number;
};

export type DashboardRetornoSituacaoAgenda = "atrasado" | "hoje" | "semana" | "agendado" | "concluido";

export type DashboardRetornoResumo = {
  atrasados: number;
  hoje: number;
  proximos: number;
  concluidos: number;
};

export type DashboardRetornoLinha = {
  atendimentoId: string;
  unidadeId: number;
  dataPrevista: string;
  unidadeLabel: string;
  codigoRe: string | null;
  proximaAcao: string;
  situacaoAgenda: DashboardRetornoSituacaoAgenda;
  retornosAdicionais?: number;
};

export type DashboardRankingCondominio = {
  condominioId: number;
  nome: string;
  valor: number;
  unidadesDevedoras: number;
  unidadesTotal: number;
  percentualUnidades: number | null;
  percentualValor: number | null;
};

export type DashboardSerieDia = {
  dia: string;
  quantidade: number;
  respostas: number;
};

export type DashboardDistribuicaoValor = {
  nome: string;
  valor: number;
  percentual: number | null;
};

export type DashboardAdvogadoBarra = {
  nome: string;
  valor: number;
  ateLimite: number;
  acimaLimite: number;
};

export type DashboardColaboradorOperacao = {
  usuarioId: number;
  nome: string;
  iniciais: string;
  atendimentos: number;
  respostas: number;
  resolvidos: number;
  taxaResposta: number | null;
};

export type DashboardOperacaoSemana = {
  periodo: { inicio: string; fim: string };
  contatos: number;
  responderam: number;
  taxaResposta: number | null;
  unidadesContatadas: number;
  retornosPendentes: number;
  serie: DashboardSerieDia[];
  colaboradores: DashboardColaboradorOperacao[];
};

export type IndicadorOperacionalAtendenteId =
  | "pendentes"
  | "aguardando_retorno"
  | "resolvidos_periodo"
  | "atencao";

export type IndicadorOperacionalAtendenteContagem = {
  id: IndicadorOperacionalAtendenteId;
  total: number;
  requerAtencaoVisual: boolean;
};

export type IndicadoresOperacionaisAtendente = {
  periodo: { inicio: string; fim: string };
  itens: IndicadorOperacionalAtendenteContagem[];
};

export type GraficoDistribuicaoValor = {
  id: string;
  nome: string;
  valor: number;
  quantidade: number;
  percentual: number | null;
};

export type GraficoCondominioLinha = {
  condominioId: number;
  nome: string;
  unidadesInadimplentes: number;
  unidadesTotal: number;
  percentualUnidades: number | null;
  percentualValor: number | null;
  valorOriginal: number;
  valorAtualizado: number;
};

export type GraficoEvolucaoMes = {
  mes: string;
  mesRotulo: string;
  dataBaseMes: string;
  saldoAberto: number;
  recuperacaoFinanceira: number;
  variacaoSaldo: number | null;
};

export type SituacaoCarteiraId =
  | "aguardando_atendimento"
  | "em_negociacao"
  | "aguardando_retorno"
  | "em_acompanhamento"
  | "encaminhado_juridico"
  | "concluido";

export type DashboardGraficosAtendente = {
  faixasAtraso: GraficoDistribuicaoValor[];
  porSituacao: GraficoDistribuicaoValor[];
  porCondominio: GraficoCondominioLinha[];
  evolucaoMensal: GraficoEvolucaoMes[];
  totais: {
    debitosConsiderados: number;
    unidadesNaFila: number;
  };
  regras: {
    faixasAtraso: string;
    situacaoCarteira: string;
    evolucao: string;
  };
};

type DashboardComum = {
  perfil: DashboardPerfil;
  dataBase: string;
  limiteDias: number;
  cargoNome: string;
  meta: MetaPainelIndicadores;
};

export type DashboardAdministradora = DashboardComum & {
  perfil: "administradora";
  indicadores: DebitoIndicadores;
  fila: { emCobranca: number; semResponsavel: number; retornosHoje: number };
  operacao: DashboardOperacaoSemana;
  retornos: { resumo: DashboardRetornoResumo; itens: DashboardRetornoLinha[] };
  rankingCondominio: DashboardRankingCondominio[];
  porGrupo: DashboardDistribuicaoValor[];
  porFaixa: DashboardDistribuicaoValor[];
  porAdvogado: DashboardAdvogadoBarra[];
  parteJuridicaPercentual: number | null;
  evolucaoMensal: GraficoEvolucaoMes[];
};

export type DashboardAtendente = DashboardComum & {
  perfil: "atendente";
  fila: { emCobranca: number; semResponsavel: number; retornosHoje: number };
  atendimentosHoje: number;
  operacao: DashboardOperacaoSemana;
  indicadoresOperacionais: IndicadoresOperacionaisAtendente;
  retornos: { resumo: DashboardRetornoResumo; itens: DashboardRetornoLinha[] };
  indicadores: DebitoIndicadores | null;
  graficos: DashboardGraficosAtendente | null;
};

export type DashboardNegociacaoPendente = {
  id: string;
  unidadeId: number;
  condominioId: number;
  criadoEm: string;
  valorProposto: string;
};

export type DashboardNegociacoesAdvogado = {
  total: number;
  emAnalise: number;
  aceitas: number;
  parcelasVencidas: number;
  acordosComDescumprimento: number;
  pendentesAnalise: DashboardNegociacaoPendente[];
};

export type DashboardAdvogado = DashboardComum & {
  perfil: "advogado";
  condominios: { total: number; itens: { id: number; nome: string; status: string }[] };
  indicadores: DebitoIndicadores | null;
  rankingCondominio: DashboardRankingCondominio[];
  juridico: {
    total: number;
    abertos: number;
    porStatus: { status: string; quantidade: number }[];
  } | null;
  negociacoes: DashboardNegociacoesAdvogado | null;
  retornos: { resumo: DashboardRetornoResumo; itens: DashboardRetornoLinha[] } | null;
};

export type DashboardPayload = DashboardAdministradora | DashboardAtendente | DashboardAdvogado;

export type PendenciaOrdenacao = "prioridade" | "data_retorno" | "ultima_movimentacao";

export type CentralPendenciaRegistro = {
  unidadeId: number;
  atendimentoId: string | null;
  codigoRe: string | null;
  condominioId: number;
  condominioNome: string;
  unidadeLabel: string;
  tipoPendencia: TipoPendenciaId;
  situacaoAtual: string;
  dataUltimaMovimentacao: string | null;
  dataProximoRetorno: string | null;
  responsavelRe: string | null;
  tempoDesdeUltimaMovimentacao: string;
  destaqueAtrasado: boolean;
};

export type CentralPendenciasResumo = Record<CategoriaPendenciaId, number>;

export type CentralPendenciasResultado = {
  hoje: string;
  fuso: string;
  resumo: CentralPendenciasResumo;
  itens: CentralPendenciaRegistro[];
  total: number;
  page: number;
  pageSize: number;
};

export type CentralPendenciasFiltros = {
  categoria?: CategoriaPendenciaId | "pendentes";
  tipo?: TipoPendenciaId;
  ordenacao?: PendenciaOrdenacao;
  ordem?: "asc" | "desc";
  page?: number;
  pageSize?: number;
};
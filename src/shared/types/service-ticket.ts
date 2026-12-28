import type { IndicadorOperacionalAtendenteId } from "@/shared/types/dashboard";

/** Payload de criação/atualização de atendimento (API e serviço). */
export type AtendimentoInput = {
  condominioId: number;
  unidadeId: number;
  responsavelId?: number | null;
  canal: string;
  respondeu: string;
  motivo?: string;
  assunto?: string;
  descricao?: string;
  status: string;
  dataProximaAcao?: string;
  proximaAcao?: string;
};

/** Filtros da listagem de atendimentos. */
export type AtendimentoFiltros = {
  unidadeId?: number;
  condominioId?: number;
  status?: string;
  canal?: string;
  busca?: string;
  operacional?: IndicadorOperacionalAtendenteId;
  de?: string;
  ate?: string;
};
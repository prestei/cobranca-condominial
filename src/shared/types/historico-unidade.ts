export type EventoHistoricoUnidade = {
  id: string;
  tipo:
    | "tentativa"
    | "retorno_concluido"
    | "redistribuicao"
    | "pagamento"
    | "pagamento_acordo"
    | "negociacao"
    | "decisao_proximo_passo_negociacao"
    | "encaminhamento_juridico"
    | "correcao_atendimento"
    | "correcao_unidade"
    | "correcao_proposta"
    | "correcao_juridico";
  origem:
    | "service_ticket"
    | "collection_assignment"
    | "debt"
    | "negotiation_proposal"
    | "negotiation_next_step_decision"
    | "agreement_payment"
    | "legal_case_referral"
    | "audit_log"
    | "unit";
  dataHora: string;
  ator: string;
  atorPerfil: "atendente" | "administradora" | "advogado" | "outro";
  titulo: string;
  meio?: string;
  resultado?: string;
  motivo?: string;
  observacao?: string;
  proximoPasso?: string;
  registroOrigemId?: string;
};

export type HistoricoUnidadeReferencia = {
  unidade: {
    id: number;
    condominioId: number;
    identificacao: string;
    bloco: string;
    tipo: string;
    status: string;
    situacao: string;
  };
  condominio: {
    id: number;
    nome: string;
  };
  cobranca: {
    situacao: string;
    reResponsavel: string | null;
    totalTentativas: number;
    ultimoContato: string | null;
    debitosAbertos: number;
    valorAberto: number;
  };
  debitos: Array<{
    id: number;
    referencia: string;
    status: string;
    dataVencimento: string;
    valorAtualizado: string;
  }>;
};

export type HistoricoUnidadeResposta = {
  referencia: HistoricoUnidadeReferencia;
  eventos: EventoHistoricoUnidade[];
};
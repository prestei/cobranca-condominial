export type VisaoOperacaoAtendimentos = "atendente" | "advogado";

export type CopyAtendimentoOperacao = {
  tituloPagina: string;
  descricaoPagina: string;
  faixaContexto: string;
  chipTodos: string;
  chipComProposta: string;
  listaAria: string;
  carregandoFila: string;
  filaVaziaTitulo: string;
  filaVaziaDescricao: string;
  filtroVazioTitulo: string;
  filtroVazioDescricao: string;
  painelVazio: string;
  statusRetornoAtrasado: string;
  statusRetornoHoje: string;
  statusRetornoAgendado: string;
  statusSemRetorno: string;
  aguardandoPrimeiroContato: string;
  rotuloFollowUp: string;
  concluirFollowUp: string;
  botaoNovaProposta: string;
  botaoJuridico: string;
  botaoRegistrar: string;
  rodapeAcoesTitulo: string;
  semPermissaoAcoes: string;
};

const ATENDENTE: CopyAtendimentoOperacao = {
  tituloPagina: "Atendimentos",
  descricaoPagina: "Fila da sua carteira: contatos, retornos e propostas em andamento.",
  faixaContexto: "",
  chipTodos: "Todos",
  chipComProposta: "Com proposta",
  listaAria: "Fila de atendimento",
  carregandoFila: "Carregando fila de cobranças",
  filaVaziaTitulo: "Fila vazia",
  filaVaziaDescricao: "Não há unidades em cobrança ativa na sua carteira.",
  filtroVazioTitulo: "Nenhuma unidade neste filtro",
  filtroVazioDescricao: "Use o chip Todos para ver toda a carteira ou ajuste o filtro Com proposta.",
  painelVazio: "Escolha uma unidade na fila para ver a linha do tempo e registrar contato.",
  statusRetornoAtrasado: "Retorno atrasado",
  statusRetornoHoje: "Retorno hoje",
  statusRetornoAgendado: "Retorno agendado",
  statusSemRetorno: "Sem contato agendado",
  aguardandoPrimeiroContato: "Aguardando primeiro contato",
  rotuloFollowUp: "Retorno",
  concluirFollowUp: "Concluir retorno",
  botaoNovaProposta: "Nova proposta",
  botaoJuridico: "Solicitar jurídico",
  botaoRegistrar: "Registrar contato",
  rodapeAcoesTitulo: "",
  semPermissaoAcoes: "Sem permissão para ações nesta unidade.",
};

const ADVOGADO: CopyAtendimentoOperacao = {
  tituloPagina: "Casos em cobrança",
  descricaoPagina:
    "Acompanhe a cobrança extrajudicial nos seus condomínios — histórico, propostas e encaminhamento para análise jurídica.",
  faixaContexto: "Visão do advogado: leitura do trabalho da equipe e intervenção quando necessário.",
  chipTodos: "Carteira",
  chipComProposta: "Decisão pendente",
  listaAria: "Casos em cobrança nos seus condomínios",
  carregandoFila: "Carregando casos do escopo",
  filaVaziaTitulo: "Nenhum caso em cobrança",
  filaVaziaDescricao: "Não há unidades em cobrança ativa nos condomínios vinculados a você.",
  filtroVazioTitulo: "Nenhum caso neste recorte",
  filtroVazioDescricao: "Use Carteira para ver todos os casos ou Decisão pendente para propostas aguardando sua análise.",
  painelVazio: "Selecione um caso para revisar o histórico extrajudicial e registrar sua intervenção.",
  statusRetornoAtrasado: "Follow-up atrasado",
  statusRetornoHoje: "Follow-up hoje",
  statusRetornoAgendado: "Follow-up da equipe",
  statusSemRetorno: "Sem follow-up agendado",
  aguardandoPrimeiroContato: "Cobrança sem contato registrado",
  rotuloFollowUp: "Follow-up",
  concluirFollowUp: "Registrar follow-up concluído",
  botaoNovaProposta: "Propor acordo",
  botaoJuridico: "Abrir análise jurídica",
  botaoRegistrar: "Registrar intervenção",
  rodapeAcoesTitulo: "Intervenção no caso",
  semPermissaoAcoes: "Sem permissão para intervir neste caso.",
};

export function copyAtendimentoOperacao(visao: VisaoOperacaoAtendimentos): CopyAtendimentoOperacao {
  return visao === "advogado" ? ADVOGADO : ATENDENTE;
}
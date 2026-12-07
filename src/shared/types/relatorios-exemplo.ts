/** Formas usadas só por dados fictícios de layout (não são contrato da API de relatórios). */

export type LinhaCruzamento = {
  unidade: string;
  condominio: string;
  contatos: number;
  resultado: string;
};

export type LinhaContagem = {
  nome: string;
  quantidade: number;
  percentual: number;
};

export type LinhaSerie = {
  nome: string;
  quantidade: number;
};

export type LinhaMeio = LinhaContagem & { resposta: number };

export type LinhaResumoCondominio = {
  nome: string;
  quantidade: number;
  resposta: number;
  unidades: number;
  ultimo: string;
};

export type LinhaPorAtendenteExemplo = {
  nome: string;
  quantidade: number;
  resposta: number;
  unidades: number;
  atrasados: number;
};

export type LinhaStatsUnidade = {
  unidadeId: number;
  nome: string;
  condominio: string;
  contatos: number;
  resposta: number;
  valorAberto: number;
  dias: number;
  cobrancas: number;
  ultimo: string;
};

export type CelulaCalor = { x: number; y: number; v: number };
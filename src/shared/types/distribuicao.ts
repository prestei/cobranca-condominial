export type CarteiraReResumo = {
  atendenteId: number;
  codigoRe: string;
  totalUnidades: number;
};

export type HistoricoAtribuicaoItem = {
  id: number;
  unidadeId: number;
  identificacaoUnidade: string;
  condominioNome: string;
  codigoReAtual: string;
  codigoReAnterior: string | null;
  codigoReAutor: string | null;
  atribuidoEm: string;
  encerradoEm: string | null;
  motivo: string;
};
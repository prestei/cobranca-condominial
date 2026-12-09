import type { Responsavel, Vinculo } from "@/data/catalogo";

export const FORMATO_IMPORTACAO_RESPONSAVEIS_V1 = "planilha-responsaveis-v1";

import type { ContextoLeituraImportacao } from "@/lib/importacao-centro/contexto-leitura-importacao";

export type ContextoImportacaoResponsaveis = {
  leitura: ContextoLeituraImportacao;
  condominios: Array<{ id: number; nome: string }>;
  unidades: Array<{ id: number; condominioId: number; identificacao: string; bloco: string }>;
  responsaveis: Responsavel[];
  vinculos: Vinculo[];
  responsaveisMutaveis: Responsavel[];
  vinculosMutaveis: Vinculo[];
  responsavelIdsNovos: Set<number>;
  vinculoIdsNovos: Set<number>;
};

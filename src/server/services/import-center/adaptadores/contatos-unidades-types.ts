import type { ContextoLeituraImportacao } from "@/lib/importacao-centro/contexto-leitura-importacao";
import type { Responsavel, Vinculo } from "@/data/catalogo";

export const FORMATO_IMPORTACAO_CONTATOS_UNIDADES_V1 = "relatorio-contatos-unidades-v1";

export type ContextoImportacaoContatosUnidades = {
  leitura: ContextoLeituraImportacao;
  condominios: Array<{ id: number; nome: string }>;
  unidades: Array<{ id: number; condominioId: number; identificacao: string; bloco: string }>;
  responsaveis: Responsavel[];
  vinculos: Vinculo[];
  responsaveisMutaveis: Responsavel[];
  vinculosMutaveis: Vinculo[];
  responsavelIdsNovos: Set<number>;
  responsavelIdsAlterados: Set<number>;
  vinculoIdsNovos: Set<number>;
};
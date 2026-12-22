import type { Responsavel } from "@/data/catalogo";

export type UnidadeInput = {
  condominioId: number;
  identificacao: string;
  bloco?: string;
  tipo: string;
  status: string;
  situacao?: string;
};

export type VinculoInput = {
  responsavelId?: number;
  responsavel?: Omit<Responsavel, "id">;
  tipoVinculo: string;
  principal?: boolean;
  observacoes?: string;
};

export type VinculoAtualizacaoInput = {
  tipoVinculo: string;
  principal?: boolean;
  observacoes?: string;
  responsavel?: Omit<Responsavel, "id">;
};
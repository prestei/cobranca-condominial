import type { DocumentoJuridico, EncaminhamentoJuridico } from "@/data/catalogo";

export type EncaminhamentoJuridicoDetalhe = EncaminhamentoJuridico & {
  documentos?: DocumentoJuridico[];
};
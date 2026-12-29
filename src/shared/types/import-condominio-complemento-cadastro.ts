/** Condomínio criado/atualizado na importação que ainda precisa de endereço (PDF não traz cidade). */
export type CondominioComplementoCadastroImportacao = {
  id: number;
  nome: string;
  administradora: string;
  cidade: string;
  estado: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string;
  cnpjCredor: string;
};

export type ConfiancaSugestaoEnderecoCondominio = "alta" | "media" | "baixa" | "indisponivel";

export type SugestaoEnderecoCondominio = {
  cidade: string;
  estado: string;
  logradouro: string;
  cep: string;
  complemento: string;
  /** CNPJ do condomínio (credor em minutas), somente dígitos quando informado. */
  cnpjCredor: string;
  confianca: ConfiancaSugestaoEnderecoCondominio;
  /** Texto curto para o operador (como a sugestão foi obtida). */
  explicacao: string;
};

export type SugestaoEnderecoCondominioPorId = Record<number, SugestaoEnderecoCondominio | null>;
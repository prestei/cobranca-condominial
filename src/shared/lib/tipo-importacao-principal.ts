import type { ModuloWizardImportacao } from "@/lib/importacoes/wizard";

export type TipoImportacaoPrincipal = "inadimplencia" | "contatos_unidades";

export const OPCOES_TIPO_IMPORTACAO_PRINCIPAL: ReadonlyArray<{
  value: TipoImportacaoPrincipal;
  label: string;
  shortLabel: string;
  modulo: ModuloWizardImportacao;
}> = [
  {
    value: "inadimplencia",
    label: "Importação de inadimplência",
    shortLabel: "Inadimplência",
    modulo: "debitos",
  },
  {
    value: "contatos_unidades",
    label: "Importação de contato das unidades",
    shortLabel: "Contatos",
    modulo: "contatos-unidades",
  },
];

export function moduloPorTipoImportacaoPrincipal(tipo: TipoImportacaoPrincipal): ModuloWizardImportacao {
  return OPCOES_TIPO_IMPORTACAO_PRINCIPAL.find((item) => item.value === tipo)?.modulo ?? "debitos";
}

export function tipoImportacaoPrincipalPorModulo(modulo: ModuloWizardImportacao): TipoImportacaoPrincipal {
  const encontrado = OPCOES_TIPO_IMPORTACAO_PRINCIPAL.find((item) => item.modulo === modulo);
  return encontrado?.value ?? "inadimplencia";
}
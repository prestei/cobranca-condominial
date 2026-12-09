export const MARCADORES_MINUTA_UI = [
  { token: "[CREDOR_NOME]", rotulo: "Credor" },
  { token: "[CREDOR_CNPJ]", rotulo: "CNPJ credor" },
  { token: "[CREDOR_ENDERECO]", rotulo: "Endereço credor" },
  { token: "[DEVEDOR_NOME]", rotulo: "Devedor" },
  { token: "[DEVEDOR_DOCUMENTO]", rotulo: "CPF/CNPJ devedor" },
  { token: "[DEVEDOR_ENDERECO]", rotulo: "Endereço devedor" },
  { token: "[UNIDADE]", rotulo: "Unidade" },
  { token: "[VALOR_DIVIDA_ORIGINAL]", rotulo: "Dívida original" },
  { token: "[VALOR_NEGOCIADO]", rotulo: "Valor negociado" },
  { token: "[VALOR_NEGOCIADO_EXTENSO]", rotulo: "Valor por extenso" },
  { token: "[VALOR_ENTRADA]", rotulo: "Entrada" },
  { token: "[VALOR_ENTRADA_EXTENSO]", rotulo: "Entrada por extenso" },
  { token: "[QTD_PARCELAS]", rotulo: "Qtd. parcelas" },
  { token: "[QTD_PARCELAS_EXTENSO]", rotulo: "Qtd. parcelas (extenso)" },
  { token: "[VALOR_PARCELA]", rotulo: "Valor parcela" },
  { token: "[VALOR_PARCELA_EXTENSO]", rotulo: "Parcela por extenso" },
  { token: "[PRIMEIRO_VENCIMENTO]", rotulo: "1º vencimento" },
  { token: "[COMPOSICAO_DEBITOS]", rotulo: "Composição débitos" },
  { token: "[PERIODO_DEBITOS]", rotulo: "Período dos débitos" },
  { token: "[DATA_ATUAL]", rotulo: "Data atual" },
] as const;

export const TIPOS_MINUTA_UI = [
  { id: "termo_acordo_extrajudicial", label: "Termo de acordo extrajudicial" },
] as const;
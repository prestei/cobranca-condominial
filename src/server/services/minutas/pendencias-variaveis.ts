import { MARCADORES_MINUTA } from "@/lib/minutas/marcadores";

/** Valores de marcador tratados como “não preenchidos” no termo. */
export function valorVariavelMinutaConsideradoVazio(valor: string | undefined): boolean {
  const t = (valor ?? "").trim();
  if (!t || t === "—" || t === "-") return true;
  if (/^IMPORT-/i.test(t)) return true;
  return false;
}

/** CNPJ do credor no termo: omitir placeholders de importação e valores vazios. */
export function identificadorExternoParaCnpjCredorMinuta(identificadorExterno: string | undefined): string {
  const t = (identificadorExterno ?? "").trim();
  if (valorVariavelMinutaConsideradoVazio(t)) return "";
  return t;
}

type CondominioCnpjCredorMinuta = {
  cnpjCredor?: string;
  identificadorExterno?: string;
};

/** CNPJ credor no termo: prioriza o campo dedicado; mantém fallback no identificador externo legado. */
export function cnpjCredorCondominioParaMinuta(condominio: CondominioCnpjCredorMinuta | undefined | null): string {
  const dedicado = identificadorExternoParaCnpjCredorMinuta(condominio?.cnpjCredor);
  if (dedicado) return dedicado;
  return identificadorExternoParaCnpjCredorMinuta(condominio?.identificadorExterno);
}

/**
 * Chaves omitidas na checagem (sempre preenchidas ou tratadas fora dos marcadores).
 * Endereço do credor = [CREDOR_ENDERECO] (cadastro do condomínio). [DEVEDOR_ENDERECO] é residência do devedor
 * e não bloqueia o download — complete no cadastro do responsável se o modelo do termo usar esse marcador.
 */
const CHAVES_IGNORADAS_VALIDACAO = new Set([
  "DATA_ATUAL",
  "ANEXO_COMPOSICAO_DEBITOS",
  "DEVEDOR_ENDERECO",
  /** Preenchido no cadastro de usuários; não exibir no sheet de complemento. */
  "ADVOGADO_CPF",
]);

/** Campos que o sheet de complemento permite ajustar antes do download. */
export const CHAVES_MINUTA_COMPLEMENTO_EDITAVEL = new Set([
  "CREDOR_CNPJ",
  "CREDOR_ENDERECO",
  "DEVEDOR_NOME",
  "DEVEDOR_DOCUMENTO",
  "PRIMEIRO_VENCIMENTO",
  "VENCIMENTO_BOLETO_HONORARIOS",
]);

export type MinutaVariavelPendente = {
  chave: string;
  rotulo: string;
  valorAtual: string;
  editavel: boolean;
  /** Quando não editável na tela, orienta onde corrigir. */
  orientacao?: string;
};

const ROTULO_POR_CHAVE = Object.fromEntries(
  MARCADORES_MINUTA.map((item) => [item.token.replace(/^\[|\]$/g, ""), item.rotulo]),
) as Record<string, string>;

const ORIENTACAO_NAO_EDITAVEL: Partial<Record<string, string>> = {
  ADVOGADO_CPF: "Cadastre o CPF do advogado em Usuários.",
  COMPOSICAO_DEBITOS: "Vincule débitos à proposta e salve antes de gerar o termo.",
  PERIODO_DEBITOS: "Vincule débitos à proposta e salve antes de gerar o termo.",
  UNIDADE: "Confira o cadastro da unidade.",
  VALOR_PARCELA: "Informe quantidade de parcelas e valores na proposta.",
  QTD_PARCELAS: "Informe a quantidade de parcelas na proposta.",
  DIA_VENCIMENTO_PARCELAS: "Informe o 1º vencimento do cronograma.",
};

export function listarPendenciasVariaveisMinuta(variaveis: Record<string, string>): MinutaVariavelPendente[] {
  const pendencias: MinutaVariavelPendente[] = [];
  for (const [chave, valorAtual] of Object.entries(variaveis)) {
    if (CHAVES_IGNORADAS_VALIDACAO.has(chave)) continue;
    if (!valorVariavelMinutaConsideradoVazio(valorAtual)) continue;
    const editavel = CHAVES_MINUTA_COMPLEMENTO_EDITAVEL.has(chave);
    const valorExibicao =
      chave === "CREDOR_CNPJ" || chave === "DEVEDOR_DOCUMENTO"
        ? identificadorExternoParaCnpjCredorMinuta(valorAtual)
        : (valorAtual?.trim() ?? "");
    pendencias.push({
      chave,
      rotulo: ROTULO_POR_CHAVE[chave] ?? chave,
      valorAtual: valorExibicao,
      editavel,
      orientacao: editavel ? undefined : (ORIENTACAO_NAO_EDITAVEL[chave] ?? "Ajuste os dados da proposta ou do cadastro."),
    });
  }
  pendencias.sort((a, b) => a.rotulo.localeCompare(b.rotulo, "pt-BR"));
  return pendencias;
}

export function pendenciasMinutaBloqueiamDownload(pendencias: MinutaVariavelPendente[]): boolean {
  return pendencias.length > 0;
}

/** Marcadores de parcelamento vazios quando o cronograma ainda não tem parcelas (fluxo permitido com aviso). */
export const CHAVES_PENDENCIA_PARCELAMENTO_SEM_CRONOGRAMA = new Set([
  "QTD_PARCELAS",
  "QTD_PARCELAS_EXTENSO",
  "VALOR_PARCELA",
  "VALOR_PARCELA_EXTENSO",
]);

export function filtrarPendenciasParcelamentoSemCronograma(
  pendencias: MinutaVariavelPendente[],
): MinutaVariavelPendente[] {
  return pendencias.filter((item) => !CHAVES_PENDENCIA_PARCELAMENTO_SEM_CRONOGRAMA.has(item.chave));
}
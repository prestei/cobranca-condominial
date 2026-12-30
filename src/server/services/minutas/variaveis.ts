import {
  formatarData,
  grupoDebito,
  type Cadastros,
  type Condominio,
  type Debito,
  type PropostaNegociacao,
} from "@/data/catalogo";
import { formatarMoeda } from "@/data/catalogo";
import { formatarCnpjInput, formatarCpfCnpjInput } from "@/lib/documento-input";
import { hojeIsoOperacional } from "@/lib/datetime/fuso-operacional";
import { montarResumoCamposProposta } from "@/lib/negociacoes/helpers";
import { distribuirValorEmParcelas, valorLiquidoParaParcelamento } from "@/lib/negociacoes/parcelamento";
import { ADVOGADO_IDENTIFICACAO_MINUTA, MARCADORES_MINUTA } from "@/lib/minutas/modelo";
import { contatoResponsavelDaUnidade } from "@/shared/lib/contato-responsavel";


/** Qualquer sequência de $ vira um só (R$$112,59 → R$112,59). */
export function colapsarCifroesDuplicados(texto: string): string {
  return texto.replace(/\$+/g, "$");
}

/**
 * Corrige «R$R$675,60» e «R$$675,60» quando o modelo e o marcador trazem cifrão em runs diferentes.
 * Espelha normalizarMoedaExibidaNoDocumento_ no Apps Script.
 */
export function colapsarSimboloRealRepetidoNoTexto(texto: string): string {
  let t = texto;
  for (let i = 0; i < 4; i++) {
    const prox = t
      .replace(/R\$\$+[\s\u00a0]*/g, "R$")
      .replace(/R\$[\s\u00a0]*R\$/gi, "R$");
    if (prox === t) break;
    t = prox;
  }
  return colapsarCifroesDuplicados(t);
}

// --- formatar-documento.ts ---
/** Moeda nas cláusulas: um único R$ + número (ex.: R$1.151,56). Nunca copia o símbolo do locale. */
export function formatarMoedaMinuta(valor: string): string {
  const formatado = formatarMoeda(valor);
  if (formatado === "—") return formatado;
  const numero = formatado.replace(/\u00a0/g, " ").match(/(\d{1,3}(?:\.\d{3})*,\d{2})/);
  if (!numero?.[1]) return colapsarCifroesDuplicados(formatado.replace(/^R\$\s+/, "R$"));
  return "R$" + numero[1];
}

/** Garante exatamente um «R$» antes do número. */
export function canonizarMoedaMarcadorMinuta(valor: string): string {
  return colapsarCifroesDuplicados(formatarMoedaMinuta(valor));
}

function segmentoNomeArquivoMinuta(valor: string): string {
  const normalizado = valor
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (!normalizado) return "sem-nome";
  return normalizado.length > 50 ? normalizado.slice(0, 50) : normalizado;
}

/** Nome base no Drive/download: termo-acordo_condominio_unidade_AAAA-MM-DD */
export function montarTituloBaseArquivoMinuta(
  variaveis: Record<string, string | undefined>,
  dataIso: string,
): string {
  const condominio = segmentoNomeArquivoMinuta(variaveis.CREDOR_NOME?.trim() ?? "");
  const unidade = segmentoNomeArquivoMinuta(variaveis.UNIDADE?.trim() ?? "");
  const data = /^\d{4}-\d{2}-\d{2}$/.test(dataIso.trim()) ? dataIso.trim().slice(0, 10) : "sem-data";
  return `termo-acordo_${condominio}_${unidade}_${data}`;
}

/** CPF com máscara 000.000.000-00; devolve o valor original se não tiver 11 dígitos. */
export function formatarCpfExibicao(valor: string): string {
  const digitos = valor.replace(/\D/g, "");
  if (digitos.length !== 11) return valor.trim();
  return formatarCpfCnpjInput(digitos);
}

// --- valor-extenso.ts ---
const UNIDADES = [
  "zero",
  "um",
  "dois",
  "três",
  "quatro",
  "cinco",
  "seis",
  "sete",
  "oito",
  "nove",
  "dez",
  "onze",
  "doze",
  "treze",
  "quatorze",
  "quinze",
  "dezesseis",
  "dezessete",
  "dezoito",
  "dezenove",
];
const DEZENAS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const CENTENAS = [
  "",
  "cento",
  "duzentos",
  "trezentos",
  "quatrocentos",
  "quinhentos",
  "seiscentos",
  "setecentos",
  "oitocentos",
  "novecentos",
];

function centenasPorExtenso(n: number): string {
  if (n === 0) return "";
  if (n === 100) return "cem";
  if (n < 20) return UNIDADES[n] ?? "";
  if (n < 100) {
    const d = Math.floor(n / 10);
    const u = n % 10;
    const dezena = DEZENAS[d] ?? "";
    return u === 0 ? dezena : `${dezena} e ${UNIDADES[u]}`;
  }
  const c = Math.floor(n / 100);
  const resto = n % 100;
  const base = CENTENAS[c] ?? "";
  if (resto === 0) return base;
  return `${base} e ${centenasPorExtenso(resto)}`;
}

function grupoMilhar(n: number): string {
  if (n === 0) return "";
  if (n < 1000) return centenasPorExtenso(n);
  const mil = Math.floor(n / 1000);
  const resto = n % 1000;
  const milTxt = mil === 1 ? "hum mil" : `${centenasPorExtenso(mil)} mil`;
  if (resto === 0) return milTxt;
  const conector = resto < 100 ? " e " : " ";
  return `${milTxt}${conector}${centenasPorExtenso(resto)}`;
}

/** Inteiro não negativo → cardinal em pt-BR (ex.: 16 → dezesseis). */
export function inteiroPorExtenso(valor: number): string {
  if (!Number.isFinite(valor) || valor < 0) return "";
  if (valor === 0) return UNIDADES[0] ?? "zero";
  return grupoMilhar(Math.floor(valor));
}

/** Valor monetário em reais (string decimal) → extenso simplificado em pt-BR. */
export function valorMonetarioPorExtenso(valor: string): string {
  const numero = Number(String(valor).replace(",", "."));
  if (!Number.isFinite(numero)) return "";
  const centavosTotais = Math.round(numero * 100);
  const reais = Math.floor(centavosTotais / 100);
  const centavos = centavosTotais % 100;
  const parteReais = reais === 0 ? "zero real" : `${grupoMilhar(reais)} ${reais === 1 ? "real" : "reais"}`;
  if (centavos === 0) return parteReais;
  const parteCentavos = `${centenasPorExtenso(centavos)} ${centavos === 1 ? "centavo" : "centavos"}`;
  return `${parteReais} e ${parteCentavos}`;
}

/** Cláusulas (a)/(b): extenso terminando em ponto dentro dos parênteses. */
export function valorMonetarioPorExtensoClausula(valor: string): string {
  const t = valorMonetarioPorExtenso(valor).trim();
  if (!t) return "";
  return t.endsWith(".") ? t : `${t}.`;
}

// --- pendencias-variaveis.ts ---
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

/** CNPJ formatado (14 dígitos); ignora identificadores que não são CNPJ. */
export function formatarCnpjCredorMinuta(valor: string | undefined): string {
  const t = (valor ?? "").trim();
  if (valorVariavelMinutaConsideradoVazio(t)) return "";
  const digitos = t.replace(/\D/g, "");
  if (digitos.length !== 14) return "";
  return formatarCnpjInput(digitos);
}

function formatarCepCredorMinuta(cep: string | undefined): string {
  const digitos = (cep ?? "").replace(/\D/g, "");
  if (digitos.length !== 8) return (cep ?? "").trim();
  return `${digitos.slice(0, 2)}.${digitos.slice(2, 5)}-${digitos.slice(5)}`;
}

function complementoEnderecoCredorMinuta(complemento: string | undefined): string {
  const t = (complemento ?? "").trim();
  if (!t) return "";
  if (/^bairro\b/i.test(t)) return t;
  return `Bairro ${t}`;
}

/** Número do imóvel no termo: ausente ou zerado → S/N (nunca vazio nem «0»). */
export function numeroEnderecoParaMinuta(numero: string | undefined): string {
  const t = (numero ?? "").trim();
  if (!t || t === "0") return "S/N";
  return t;
}

/** Garante «Condomínio …» sem repetir quando o cadastro já traz o prefixo. */
export function nomeCondominioComPrefixoMinuta(nome: string | undefined): string {
  const t = nome?.trim() ?? "";
  if (!t) return "";
  if (/^condom[ií]nio\b/i.test(t)) return t;
  return `Condomínio ${t}`;
}

/** Nome do condomínio credor no corpo do termo (maiúsculas, como no modelo). */
export function nomeCredorCondominioParaMinuta(nome: string | undefined): string {
  const t = nomeCondominioComPrefixoMinuta(nome);
  if (!t) return "";
  return t.toLocaleUpperCase("pt-BR");
}

/** Nome da condômina/condômino no qualificativo do termo. */
export function nomeDevedorParaMinuta(nome: string | undefined): string {
  const t = nome?.trim() ?? "";
  if (!t) return "";
  return t.toLocaleUpperCase("pt-BR");
}

/** CPF (11 dígitos) ou CNPJ (14) do devedor; ignora valores inválidos de importação. */
export function formatarDocumentoDevedorMinuta(valor: string | undefined): string {
  const t = (valor ?? "").trim();
  if (valorVariavelMinutaConsideradoVazio(t)) return "";
  const digitos = t.replace(/\D/g, "");
  if (digitos.length === 11 || digitos.length === 14) return formatarCpfCnpjInput(digitos);
  return "";
}

const PREPOSICOES_TITLE_CASE_PT = new Set(["de", "da", "do", "das", "dos", "e"]);

function palavraTitleCasePt(palavra: string): string {
  const lower = palavra.toLocaleLowerCase("pt-BR");
  if (PREPOSICOES_TITLE_CASE_PT.has(lower)) return lower;
  if (!lower) return lower;
  return lower.charAt(0).toLocaleUpperCase("pt-BR") + lower.slice(1);
}

function textoTitleCasePt(texto: string): string {
  return texto.split(/\s+/).filter(Boolean).map(palavraTitleCasePt).join(" ");
}

function rotuloCondominioEnderecoDevedor(nomeCondominio: string | undefined): string {
  const base = nomeCondominioComPrefixoMinuta(nomeCondominio);
  if (!base) return "";
  return textoTitleCasePt(base);
}

function rotuloUnidadeEnderecoDevedor(identificacaoUnidade: string | undefined): string {
  const t = identificacaoUnidade?.trim() ?? "";
  if (!t) return "";
  if (/^unidade\b/i.test(t)) return textoTitleCasePt(t);
  return `Unidade ${t}`;
}

function enderecoManualIncluiBairro(endereco: string, bairroFormatado: string): boolean {
  if (/\bbairro\b/i.test(endereco)) return true;
  const nucleo = bairroFormatado.replace(/^bairro\s+/i, "").trim();
  if (!nucleo) return true;
  return endereco.toLocaleLowerCase("pt-BR").includes(nucleo.toLocaleLowerCase("pt-BR"));
}

function enderecoResponsavelPareceCompleto(endereco: string, bairroFormatado: string): boolean {
  const t = endereco.trim();
  if (t.length < 25) return false;
  if (!/,\s*/.test(t) && !/\bCEP\b/i.test(t)) return false;
  if (bairroFormatado && !enderecoManualIncluiBairro(t, bairroFormatado)) return false;
  return true;
}

function localidadeCondominioParaMinuta(item: Condominio): string {
  const cidade = item.cidade?.trim() ?? "";
  const estado = item.estado?.trim() ?? "";
  let local = "";
  if (cidade && estado) local = `${cidade} - ${estado}`;
  else if (cidade) local = cidade;
  else if (estado) local = estado;
  const cep = formatarCepCredorMinuta(item.cep);
  if (cep) local = local ? `${local} - CEP ${cep}` : `CEP ${cep}`;
  return local;
}

/** Cidade-UF na linha de data do termo (ex.: Salvador-BA). */
export function cidadeUfLinhaDataMinuta(condominio: Condominio | undefined): string {
  const cidade = condominio?.cidade?.trim() ?? "";
  const uf = condominio?.estado?.trim() ?? "";
  if (cidade && uf) return `${cidade}-${uf}`;
  return cidade || uf;
}

/** Comarca/foro eleito (ex.: Salvador- BA) — cláusula de foro. */
export function comarcaForoMinuta(condominio: Condominio | undefined): string {
  const cidade = condominio?.cidade?.trim() ?? "";
  const uf = condominio?.estado?.trim() ?? "";
  if (cidade && uf) return `${cidade}- ${uf}`;
  return cidade || uf;
}

/**
 * Endereço do(a) devedor(a) para «residente e domiciliado(a) na …».
 * Monta a partir do condomínio + unidade; usa cadastro do responsável só se já estiver completo.
 */
export function enderecoDevedorParaMinuta(
  condominio: Condominio | undefined,
  unidade: { identificacao: string; bloco: string } | undefined,
  enderecoResponsavel: string | undefined,
  identificacaoUnidade: string,
): string {
  const manual = enderecoResponsavel?.trim() ?? "";
  const bairroFormatado = complementoEnderecoCredorMinuta(condominio?.complemento);
  if (enderecoResponsavelPareceCompleto(manual, bairroFormatado)) return manual;

  if (!condominio) return manual;

  const logradouro = condominio.logradouro?.trim() ?? "";
  if (!logradouro) return manual;

  const bairroSalvo = condominio.complemento?.trim() ?? "";
  if (!bairroSalvo) {
    if (manual && /\bbairro\b/i.test(manual)) return manual;
    return "";
  }

  const segmentos: string[] = [];
  segmentos.push(`${logradouro}, n.º ${numeroEnderecoParaMinuta(condominio.numero)}`);

  const nomeCond = rotuloCondominioEnderecoDevedor(condominio.nome);
  if (nomeCond) segmentos.push(nomeCond);

  const rotuloUnidade = rotuloUnidadeEnderecoDevedor(identificacaoUnidade);
  if (rotuloUnidade) segmentos.push(rotuloUnidade);

  if (bairroFormatado) segmentos.push(bairroFormatado);

  const local = localidadeCondominioParaMinuta(condominio);
  if (local) segmentos.push(local);

  return segmentos.join(", ");
}

type CondominioCnpjCredorMinuta = {
  cnpjCredor?: string;
  identificadorExterno?: string;
};

/** CNPJ credor no termo: prioriza o campo dedicado; fallback só se o identificador externo for CNPJ válido. */
export function cnpjCredorCondominioParaMinuta(condominio: CondominioCnpjCredorMinuta | undefined | null): string {
  const dedicado = formatarCnpjCredorMinuta(condominio?.cnpjCredor);
  if (dedicado) return dedicado;
  return formatarCnpjCredorMinuta(condominio?.identificadorExterno);
}

/**
 * Chaves omitidas na checagem (sempre preenchidas ou tratadas fora dos marcadores).
 * Endereço do credor = [CREDOR_ENDERECO] (cadastro do condomínio). [DEVEDOR_ENDERECO] é residência do devedor
 * e não bloqueia o download — complete no cadastro do responsável se o modelo do termo usar esse marcador.
 */
const CHAVES_IGNORADAS_VALIDACAO = new Set([
  "DATA_ATUAL",
  "COMARCA_FORO",
  "ANEXO_COMPOSICAO_DEBITOS",
  /** Preenchido no cadastro de usuários; não exibir no sheet de complemento. */
  "ADVOGADO_CPF",
  /** Vazio quando não há parcela de acordo inadimplida entre os débitos vinculados. */
  "TRECHO_PARCELAS_ACORDO_INADIMPLIDAS",
  "PERIODO_PARCELAS_ACORDO",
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
      chave === "CREDOR_CNPJ"
        ? formatarCnpjCredorMinuta(valorAtual)
        : chave === "DEVEDOR_DOCUMENTO"
          ? formatarDocumentoDevedorMinuta(valorAtual)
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

// --- preencher-variaveis.ts ---
export function resolverAdvogadoResponsavelId(
  proposta: PropostaNegociacao,
  cadastros: Cadastros,
  condominio?: Condominio,
): number | null {
  if (proposta.advogadoResponsavelId != null) return proposta.advogadoResponsavelId;
  const nomes = condominio?.advogados ?? [];
  for (const nome of nomes) {
    const alvo = nome.trim().toLocaleLowerCase("pt-BR");
    if (!alvo) continue;
    const usuario = cadastros.usuarios.find((item) => item.nome.trim().toLocaleLowerCase("pt-BR") === alvo);
    if (usuario) return usuario.id;
  }
  return null;
}

const MESES_NOME = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
] as const;

function dataAcordoPorExtenso(isoDia: string, condominio: Condominio | undefined): string {
  const parte = isoDia.trim().split("T")[0] ?? "";
  const [ano, mes, dia] = parte.split("-");
  const m = Number(mes);
  const d = Number(dia);
  const y = Number(ano);
  if (!m || !d || !y) return isoDia;
  const nomeMes = MESES_NOME[m - 1] ?? mes;
  const local = cidadeUfLinhaDataMinuta(condominio);
  const prefixo = local ? `${local}, ` : "";
  return `${prefixo}${d} de ${nomeMes} de ${y}`;
}

/**
 * Endereço do credor para «com sede à …» — logradouro, n.º, bairro, cidade - UF - CEP.
 * Exige logradouro e bairro (campo complemento) salvos no cadastro.
 */
export function enderecoCondominio(item: Condominio | undefined): string {
  if (!item) return "";
  const logradouro = item.logradouro?.trim() ?? "";
  if (!logradouro) return "";
  if (!item.complemento?.trim()) return "";

  const segmentos: string[] = [];
  segmentos.push(`${logradouro}, n.º ${numeroEnderecoParaMinuta(item.numero)}`);

  const complemento = complementoEnderecoCredorMinuta(item.complemento);
  if (complemento) segmentos.push(complemento);

  const local = localidadeCondominioParaMinuta(item);
  if (local) segmentos.push(local);

  return segmentos.join(", ");
}

function competenciaDebito(debito: Debito): string {
  const ref = debito.referencia?.trim() ?? "";
  if (/^\d{2}\/\d{4}$/.test(ref)) return ref;
  const parte = debito.dataVencimento.trim().split("T")[0] ?? "";
  const [ano, mes] = parte.split("-");
  if (ano && mes) return `${mes}/${ano}`;
  return ref;
}

/** Ex.: 06/2026 → junho/2026 (formato da cláusula da minuta). */
function competenciaLegivel(competencia: string): string {
  const match = /^(\d{2})\/(\d{4})$/.exec(competencia.trim());
  if (!match) return competencia;
  const mes = Number(match[1]);
  const ano = match[2];
  const nomeMes = MESES_NOME[mes - 1];
  if (!nomeMes) return competencia;
  return `${nomeMes}/${ano}`;
}

function debitosVinculadosProposta(proposta: PropostaNegociacao, cadastros: Cadastros): Debito[] {
  const ids = new Set(proposta.debitoIds ?? []);
  return cadastros.debitos.filter((item) => ids.has(item.id));
}

/** Parcela de acordo inadimplida (linha «Acordo» na composição), sem juros/multas/honorários do mesmo grupo. */
export function debitoEhParcelaAcordoInadimplida(debito: Debito): boolean {
  const desc = (debito.descricao ?? "").trim().toLocaleLowerCase("pt-BR");
  if (!desc) return false;
  if (/\b(juros|multas?|atualiz|honorár|honorar|correção|correcao|taxa de cobrança)\b/.test(desc)) {
    return false;
  }
  return grupoDebito(debito.descricao ?? "") === "Acordo" && /\bacordo\b/.test(desc);
}

function competenciasUnicasOrdenadas(debitos: Debito[]): string[] {
  const conjunto = new Set<string>();
  for (const debito of debitos) {
    const comp = competenciaDebito(debito).trim();
    if (comp) conjunto.add(comp);
  }
  return [...conjunto].sort((a, b) => {
    const [ma, ya] = a.split("/").map(Number);
    const [mb, yb] = b.split("/").map(Number);
    if (!ya || !yb || !ma || !mb) return a.localeCompare(b, "pt-BR");
    if (ya !== yb) return ya - yb;
    return ma - mb;
  });
}

function indiceMesCompetencia(competencia: string): number | null {
  const match = /^(\d{2})\/(\d{4})$/.exec(competencia.trim());
  if (!match) return null;
  const mes = Number(match[1]);
  const ano = Number(match[2]);
  if (mes < 1 || mes > 12 || !ano) return null;
  return ano * 12 + mes;
}

function competenciasSaoMesesContiguos(competencias: string[]): boolean {
  if (competencias.length <= 1) return true;
  const indices = competencias.map(indiceMesCompetencia);
  if (indices.some((item) => item == null)) return false;
  for (let i = 1; i < indices.length; i++) {
    if (indices[i]! - indices[i - 1]! !== 1) return false;
  }
  return true;
}

/** Meses/competências na cláusula: contíguos com «a»; demais casos com «e» (ex.: janeiro/2026 e dezembro/2026). */
export function formatarPeriodoCompetencias(competencias: string[]): string {
  const unicas = competencias
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  if (unicas.length === 0) return "—";
  const ordenadas = [...new Set(unicas)].sort((a, b) => {
    const ia = indiceMesCompetencia(a);
    const ib = indiceMesCompetencia(b);
    if (ia != null && ib != null) return ia - ib;
    return a.localeCompare(b, "pt-BR");
  });
  if (ordenadas.length === 1) return competenciaLegivel(ordenadas[0]!);
  if (competenciasSaoMesesContiguos(ordenadas)) {
    return `${competenciaLegivel(ordenadas[0]!)} a ${competenciaLegivel(ordenadas[ordenadas.length - 1]!)}`;
  }
  return ordenadas.map((item) => competenciaLegivel(item)).join(" e ");
}

function periodoCompetenciasDebitos(debitos: Debito[]): string {
  return formatarPeriodoCompetencias(competenciasUnicasOrdenadas(debitos));
}

/** Taxas condominiais (exclui parcelas de acordo inadimplidas). */
function periodoDebitos(proposta: PropostaNegociacao, cadastros: Cadastros): string {
  const debitos = debitosVinculadosProposta(proposta, cadastros).filter(
    (item) => !debitoEhParcelaAcordoInadimplida(item),
  );
  if (debitos.length === 0) return "—";
  return periodoCompetenciasDebitos(debitos);
}

function periodoParcelasAcordoInadimplidas(proposta: PropostaNegociacao, cadastros: Cadastros): string {
  const debitos = debitosVinculadosProposta(proposta, cadastros).filter((item) =>
    debitoEhParcelaAcordoInadimplida(item),
  );
  if (debitos.length === 0) return "";
  return periodoCompetenciasDebitos(debitos);
}

export function trechoParcelasAcordoInadimplidasClausula(periodoParcelasAcordo: string): string {
  if (valorVariavelMinutaConsideradoVazio(periodoParcelasAcordo)) return "";
  return `, e às parcelas de acordo inadimplidas dos meses de ${periodoParcelasAcordo.trim()}`;
}

function rotuloUnidadeMinuta(identificacao: string): string {
  const t = identificacao.trim();
  if (!t || t === "—") return "";
  if (/^unidade\b/i.test(t)) return t;
  return `UNIDADE ${t}`;
}

/** Ex.: UNIDADE 305 — cabeçalho do termo (sem bloco/torre). */
export function tituloUnidadeMinuta(unidadeIdentificacao: string | undefined): string {
  return rotuloUnidadeMinuta(unidadeIdentificacao ?? "");
}

/** Ex.: UNIDADE 305 - CONDOMÍNIO RESERVA HUMAITÁ (faixa do topo e título do Anexo I). */
export function tituloCabecalhoUnidadeCondominioMinuta(
  unidadeIdentificacao: string | undefined,
  nomeCredor: string | undefined,
): string {
  const u = tituloUnidadeMinuta(unidadeIdentificacao);
  const n = nomeCredorCondominioParaMinuta(nomeCredor);
  if (u && n) return `${u} - ${n}`;
  return u || n;
}

/** Ex.: UNIDADE 305 - CONDOMÍNIO … (somente se o anexo precisar do credor). */
export function tituloAnexoUnidadeCredorMinuta(
  unidadeIdentificacao: string | undefined,
  nomeCredor: string | undefined,
): string {
  return tituloCabecalhoUnidadeCondominioMinuta(unidadeIdentificacao, nomeCredor);
}

function identificacaoUnidadeAnexoMinuta(identificacao: string | undefined): string {
  const t = identificacao?.trim() ?? "";
  if (!t || t === "—") return "";
  return t.replace(/^unidade\s+/i, "").trim() || t;
}

/** Faixa cinza do Anexo I: 0502 - NOME DO CONDÔMINO(A) (sem prefixo «UNIDADE»). */
export function tituloAnexoUnidadeDevedorMinuta(
  unidadeIdentificacao: string | undefined,
  nomeDevedor: string | undefined,
): string {
  const u = identificacaoUnidadeAnexoMinuta(unidadeIdentificacao);
  const n = nomeDevedorParaMinuta(nomeDevedor ?? "");
  if (u && n) return `${u} - ${n}`;
  return u || n;
}

/** Ex.: UNIDADE 305 - LUCIANA DE LIMA ALMEIDA (Anexo I / qualificação). */
export function tituloUnidadeResponsavel(
  unidadeIdentificacao: string | undefined,
  nomeResponsavel: string | undefined,
): string {
  const u = rotuloUnidadeMinuta(unidadeIdentificacao ?? "");
  const n = nomeDevedorParaMinuta(nomeResponsavel ?? "");
  if (u && n) return `${u} - ${n}`;
  return u || n;
}

/** @deprecated Use {@link tituloUnidadeResponsavel}. */
export function tituloUnidadeCredor(unidadeIdentificacao: string | undefined, nomeCredor: string | undefined): string {
  return tituloUnidadeResponsavel(unidadeIdentificacao, nomeCredor);
}

/** Identificação da unidade no termo — só o número/código da unidade, sem bloco ou torre. */
function identificacaoUnidadeSemBlocoParaMinuta(
  unidade: { identificacao: string; bloco: string } | undefined,
): string {
  if (!unidade) return "";
  const id = unidade.identificacao.trim();
  if (!id || id === "—") return "";
  return id;
}

/** Dia do mês (1–31) para cláusula «todo dia N dos meses subsequentes» (item b). */
function diaVencimentoParcelasMensal(primeiroVencimentoIso: string | undefined): string {
  const parte = primeiroVencimentoIso?.trim().split("T")[0] ?? "";
  const dia = parte.split("-")[2];
  const n = Number(dia);
  if (!n || n < 1 || n > 31) return "—";
  return String(n);
}

function composicaoDebitos(proposta: PropostaNegociacao, cadastros: Cadastros): string {
  const ids = new Set(proposta.debitoIds ?? []);
  const debitos = cadastros.debitos.filter((item) => ids.has(item.id));
  if (debitos.length === 0) return "—";
  return debitos
    .map((item) => {
      const ref = item.referencia?.trim() || "—";
      const desc = item.descricao?.trim() || "—";
      const valor = formatarMoedaMinuta(item.valorAtualizado || item.valor || item.valorOriginal || "0");
      return `${ref} – ${desc} (${valor})`;
    })
    .join("; ");
}

export type ParcelaMinutaCronograma = {
  numero: number;
  valorPrevisto: string;
};

export type ContextoPreenchimentoMinuta = {
  proposta: PropostaNegociacao;
  cadastros: Cadastros;
  primeiroVencimento?: string;
  /** Vencimento do boleto de honorários advocatícios (item a do termo), AAAA-MM-DD. */
  vencimentoBoletoHonorarios?: string;
  /** Parcelas ativas do cronograma — prevalecem sobre o cálculo indicativo da proposta. */
  parcelasCronograma?: ParcelaMinutaCronograma[];
};

function parcelasCronogramaAtivasOrdenadas(
  parcelas?: ParcelaMinutaCronograma[],
): ParcelaMinutaCronograma[] {
  return (parcelas ?? [])
    .filter((item) => item.valorPrevisto?.trim())
    .sort((a, b) => a.numero - b.numero);
}

export function montarMapaVariaveisMinuta(ctx: ContextoPreenchimentoMinuta): Record<string, string> {
  const { proposta, cadastros, primeiroVencimento, vencimentoBoletoHonorarios, parcelasCronograma } = ctx;
  const condominio = cadastros.condominios.find((item) => item.id === proposta.condominioId);
  const unidade = cadastros.unidades.find((item) => item.id === proposta.unidadeId);
  const resumo = montarResumoCamposProposta(proposta, cadastros);
  const contato = contatoResponsavelDaUnidade(cadastros, proposta.unidadeId);
  const responsavel = contato.responsavelId
    ? cadastros.responsaveis.find((item) => item.id === contato.responsavelId)
    : undefined;

  const periodoParcelasAcordo = periodoParcelasAcordoInadimplidas(proposta, cadastros);
  const trechoParcelasAcordo = trechoParcelasAcordoInadimplidasClausula(periodoParcelasAcordo);

  const valorNegociado = proposta.valorProposto || "0";
  const valorOriginal = proposta.valorDividaOriginal || proposta.valorDividaAtualizada || valorNegociado;
  const entrada = proposta.valorEntrada?.trim() ? proposta.valorEntrada : "0.00";
  const qtdParcelas = proposta.quantidadeParcelas != null && proposta.quantidadeParcelas > 0 ? proposta.quantidadeParcelas : null;
  let qtd = qtdParcelas != null ? String(qtdParcelas) : "—";
  let qtdExtenso =
    qtdParcelas != null && qtdParcelas > 0 ? inteiroPorExtenso(qtdParcelas) : "—";
  let valorParcela = "—";
  let valorParcelaExtenso = "—";
  if (qtdParcelas != null) {
    try {
      const liquido = valorLiquidoParaParcelamento(proposta.valorProposto, proposta.valorEntrada);
      const parcelas = distribuirValorEmParcelas(liquido, qtdParcelas);
      const primeiraParcela = parcelas[0] ?? "0.00";
      valorParcela = formatarMoedaMinuta(primeiraParcela);
      valorParcelaExtenso = valorMonetarioPorExtenso(primeiraParcela);
    } catch {
      valorParcela = "—";
      valorParcelaExtenso = "—";
    }
  }

  const cronograma = parcelasCronogramaAtivasOrdenadas(parcelasCronograma);
  if (proposta.status === "Aceita" && cronograma.length > 0) {
    const coerenteComProposta = qtdParcelas == null || cronograma.length === qtdParcelas;
    if (coerenteComProposta) {
      const primeira = cronograma[0]!;
      valorParcela = formatarMoedaMinuta(primeira.valorPrevisto);
      valorParcelaExtenso = valorMonetarioPorExtenso(primeira.valorPrevisto);
      const qtdEfetiva = qtdParcelas ?? cronograma.length;
      if (qtdEfetiva > 0) {
        qtd = String(qtdEfetiva);
        qtdExtenso = inteiroPorExtenso(qtdEfetiva);
      }
    }
  }

  const nomeCredor = nomeCredorCondominioParaMinuta(condominio?.nome);
  const identificacaoUnidadeSemBloco = identificacaoUnidadeSemBlocoParaMinuta(unidade);
  const rotuloUnidade = rotuloUnidadeMinuta(identificacaoUnidadeSemBloco);
  const nomeDevedorBruto =
    contato.nome.trim() ||
    responsavel?.nome?.trim() ||
    (resumo.devedorNome.trim() !== "—" ? resumo.devedorNome.trim() : "");

  return {
    CREDOR_NOME: nomeCredor,
    CREDOR_CNPJ: cnpjCredorCondominioParaMinuta(condominio),
    CREDOR_ENDERECO: enderecoCondominio(condominio),
    DEVEDOR_NOME: nomeDevedorParaMinuta(nomeDevedorBruto),
    DEVEDOR_DOCUMENTO: formatarDocumentoDevedorMinuta(responsavel?.cpfCnpj),
    DEVEDOR_ENDERECO: enderecoDevedorParaMinuta(
      condominio,
      unidade,
      responsavel?.endereco,
      identificacaoUnidadeSemBloco,
    ),
    UNIDADE: rotuloUnidade,
    UNIDADE_TITULO: tituloCabecalhoUnidadeCondominioMinuta(identificacaoUnidadeSemBloco, condominio?.nome),
    VALOR_DIVIDA_ORIGINAL: formatarMoedaMinuta(valorOriginal),
    VALOR_NEGOCIADO: formatarMoedaMinuta(valorNegociado),
    VALOR_NEGOCIADO_EXTENSO: valorMonetarioPorExtenso(valorNegociado),
    VALOR_ENTRADA: formatarMoedaMinuta(entrada),
    VALOR_ENTRADA_EXTENSO: valorMonetarioPorExtenso(entrada),
    QTD_PARCELAS: qtd,
    QTD_PARCELAS_EXTENSO: qtdExtenso,
    VALOR_PARCELA: valorParcela,
    VALOR_PARCELA_EXTENSO: valorParcelaExtenso,
    PRIMEIRO_VENCIMENTO: primeiroVencimento?.trim()
      ? formatarData(primeiroVencimento)
      : "—",
    DIA_VENCIMENTO_PARCELAS: diaVencimentoParcelasMensal(primeiroVencimento),
    ADVOGADO_CPF: ADVOGADO_IDENTIFICACAO_MINUTA,
    VENCIMENTO_BOLETO_HONORARIOS: vencimentoBoletoHonorarios?.trim()
      ? formatarData(vencimentoBoletoHonorarios)
      : "—",
    COMPOSICAO_DEBITOS: composicaoDebitos(proposta, cadastros),
    PERIODO_DEBITOS: periodoDebitos(proposta, cadastros),
    PERIODO_PARCELAS_ACORDO: periodoParcelasAcordo,
    TRECHO_PARCELAS_ACORDO_INADIMPLIDAS: trechoParcelasAcordo,
    DATA_ATUAL: dataAcordoPorExtenso(hojeIsoOperacional(), condominio),
    COMARCA_FORO: comarcaForoMinuta(condominio),
  };
}

export function substituirMarcadoresMinuta(html: string, variaveis: Record<string, string>): string {
  let resultado = html;
  for (const [chave, valor] of Object.entries(variaveis)) {
    const token = `[${chave}]`;
    resultado = resultado.split(token).join(valor ?? "");
  }
  return resultado;
}

export function preencherMinutaHtml(
  conteudoHtml: string,
  ctx: ContextoPreenchimentoMinuta,
): string {
  const variaveis = montarMapaVariaveisMinuta(ctx);
  return substituirMarcadoresMinuta(conteudoHtml, variaveis);
}

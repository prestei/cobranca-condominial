import {
  formatarData,
  type Cadastros,
  type Condominio,
  type Debito,
  type PropostaNegociacao,
} from "@/data/catalogo";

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
import { hojeIsoOperacional } from "@/lib/datetime/fuso-operacional";
import { montarResumoCamposProposta } from "@/lib/negociacoes/helpers";
import { distribuirValorEmParcelas, valorLiquidoParaParcelamento } from "@/lib/negociacoes/parcelamento";
import { contatoResponsavelDaUnidade } from "@/shared/lib/contato-responsavel";
import { rotuloIdentificacaoUnidade } from "@/shared/lib/fila-helpers";
import { formatarMoedaMinuta } from "@/lib/minutas/formatar-documento";
import { ADVOGADO_IDENTIFICACAO_MINUTA } from "@/lib/minutas/advogado-termo";
import {
  cnpjCredorCondominioParaMinuta,
  identificadorExternoParaCnpjCredorMinuta,
} from "@/lib/minutas/pendencias-variaveis";
import {
  inteiroPorExtenso,
  valorMonetarioPorExtenso,
  valorMonetarioPorExtensoClausula,
} from "@/lib/minutas/valor-extenso";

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

function dataAcordoPorExtenso(isoDia: string): string {
  const parte = isoDia.trim().split("T")[0] ?? "";
  const [ano, mes, dia] = parte.split("-");
  const m = Number(mes);
  const d = Number(dia);
  const y = Number(ano);
  if (!m || !d || !y) return isoDia;
  const nomeMes = MESES_NOME[m - 1] ?? mes;
  return `Feira de Santana-BA, ${d} de ${nomeMes} de ${y}`;
}

function enderecoCondominio(item: Condominio | undefined): string {
  if (!item) return "";
  const partes = [
    [item.logradouro, item.numero].filter(Boolean).join(", "),
    item.complemento,
    item.cidade,
    item.estado,
    item.cep ? `CEP ${item.cep}` : "",
  ].filter((p) => p?.trim());
  return partes.join(" – ");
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

function periodoDebitos(proposta: PropostaNegociacao, cadastros: Cadastros): string {
  const ids = new Set(proposta.debitoIds ?? []);
  const debitos = cadastros.debitos.filter((item) => ids.has(item.id));
  if (debitos.length === 0) return "—";
  const competencias = debitos
    .map(competenciaDebito)
    .filter((item) => item.trim().length > 0)
    .sort((a, b) => {
      const [ma, ya] = a.split("/").map(Number);
      const [mb, yb] = b.split("/").map(Number);
      if (!ya || !yb || !ma || !mb) return a.localeCompare(b);
      if (ya !== yb) return ya - yb;
      return ma - mb;
    });
  if (competencias.length === 0) return "—";
  const primeiro = competenciaLegivel(competencias[0]!);
  const ultimo = competenciaLegivel(competencias[competencias.length - 1]!);
  return primeiro === ultimo ? primeiro : `${primeiro} a ${ultimo}`;
}

function rotuloUnidadeMinuta(identificacao: string): string {
  const t = identificacao.trim();
  if (!t || t === "—") return "";
  if (/^unidade\b/i.test(t)) return t;
  return `UNIDADE ${t}`;
}

function rotuloCredorMinuta(nomeCondominio: string): string {
  const t = nomeCondominio.trim();
  if (!t) return "";
  if (/^condom[ií]nio\b/i.test(t)) return t;
  return `CONDOMÍNIO ${t}`;
}

/** Ex.: UNIDADE 159 I I - CONDOMÍNIO RECANTO DOS PÁSSAROS (cabeçalho / Anexo I). */
export function tituloUnidadeCredor(unidadeIdentificacao: string | undefined, nomeCredor: string | undefined): string {
  const u = rotuloUnidadeMinuta(unidadeIdentificacao ?? "");
  const c = rotuloCredorMinuta(nomeCredor ?? "");
  if (u && c) return `${u} - ${c}`;
  return u || c;
}

function identificacaoUnidadeParaMinuta(unidade: { identificacao: string; bloco: string } | undefined): string {
  if (!unidade) return "";
  const rotulo = rotuloIdentificacaoUnidade(unidade.identificacao, unidade.bloco, { separador: " - " }).trim();
  if (!rotulo || rotulo === "—") return "";
  return rotulo;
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
      valorParcelaExtenso = valorMonetarioPorExtensoClausula(primeiraParcela);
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
      valorParcelaExtenso = valorMonetarioPorExtensoClausula(primeira.valorPrevisto);
      const qtdEfetiva = qtdParcelas ?? cronograma.length;
      if (qtdEfetiva > 0) {
        qtd = String(qtdEfetiva);
        qtdExtenso = inteiroPorExtenso(qtdEfetiva);
      }
    }
  }

  const nomeCredor = condominio?.nome?.trim() ?? "";
  const identificacaoUnidade = identificacaoUnidadeParaMinuta(unidade);

  return {
    CREDOR_NOME: nomeCredor,
    CREDOR_CNPJ: cnpjCredorCondominioParaMinuta(condominio),
    CREDOR_ENDERECO: enderecoCondominio(condominio),
    DEVEDOR_NOME:
      contato.nome.trim() ||
      responsavel?.nome?.trim() ||
      (resumo.devedorNome.trim() !== "—" ? resumo.devedorNome.trim() : ""),
    DEVEDOR_DOCUMENTO: identificadorExternoParaCnpjCredorMinuta(responsavel?.cpfCnpj),
    DEVEDOR_ENDERECO: responsavel?.endereco?.trim() ?? "",
    UNIDADE: identificacaoUnidade,
    UNIDADE_TITULO: tituloUnidadeCredor(identificacaoUnidade, nomeCredor),
    VALOR_DIVIDA_ORIGINAL: formatarMoedaMinuta(valorOriginal),
    VALOR_NEGOCIADO: formatarMoedaMinuta(valorNegociado),
    VALOR_NEGOCIADO_EXTENSO: valorMonetarioPorExtenso(valorNegociado),
    VALOR_ENTRADA: formatarMoedaMinuta(entrada),
    VALOR_ENTRADA_EXTENSO: valorMonetarioPorExtensoClausula(entrada),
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
    DATA_ATUAL: dataAcordoPorExtenso(hojeIsoOperacional()),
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
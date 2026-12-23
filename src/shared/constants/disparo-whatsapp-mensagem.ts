import { dataHoraPartesOperacional } from "@/shared/lib/fuso-operacional";

/** Processo cuja mensagem aprovada alimenta a fila em `/disparos-whatsapp`. */
export const PROCESSO_DISPARO_COBRANCA_PRAZO = "cobranca_prazo";

/** Prefixo dos nomes de template Meta criados/vinculados ao disparo por prazo. */
export const PREFIXO_TEMPLATE_META_COBRANCA_PRAZO = "cobranca_prazo";

export function nomeTemplateDisparoCobrancaPrazo(nome: string) {
  return nome.trim().toLowerCase().startsWith(PREFIXO_TEMPLATE_META_COBRANCA_PRAZO);
}

export function statusTemplateMetaWhatsappAprovado(status: string) {
  const valor = status.trim().toUpperCase();
  return valor === "APPROVED" || valor === "ACTIVE";
}

/** O envio usa o template salvo da conexão; ele precisa existir aprovado nesse idioma na mesma conta Meta. */
export function templateMetaAprovadoParaEnvioDisparo(
  templates: Array<{ name: string; status: string; language?: string }>,
  templateName: string,
  languageCode: string,
) {
  const nome = templateName.trim();
  const idioma = languageCode.trim() || "pt_BR";
  if (!nome) return false;
  return templates.some(
    (item) =>
      item.name.trim() === nome &&
      (item.language?.trim() || "pt_BR") === idioma &&
      statusTemplateMetaWhatsappAprovado(item.status),
  );
}

/** Status que impedem envio ou vínculo manual na UI. */
export function statusTemplateMetaWhatsappRejeitadoOuInativo(status: string) {
  const valor = status.trim().toUpperCase();
  return (
    valor === "REJECTED" ||
    valor === "DISABLED" ||
    valor === "DELETED" ||
    valor === "PAUSED" ||
    valor === "IN_APPEAL"
  );
}

/**
 * Templates que o usuário pode escolher em Configuração → Mensagens.
 * Inclui `PENDING`: o assistente WhatsApp costuma manter esse status mesmo após aprovação na Meta.
 */
export function statusTemplateMetaWhatsappVinculavelDisparo(status: string) {
  const valor = status.trim().toUpperCase();
  if (statusTemplateMetaWhatsappRejeitadoOuInativo(valor)) return false;
  return statusTemplateMetaWhatsappAprovado(valor) || valor === "PENDING";
}

/** Rótulo em português do status bruto retornado pela Meta / assistente. */
export function rotuloStatusTemplateMetaWhatsapp(status: string) {
  const valor = status.trim().toUpperCase();
  switch (valor) {
    case "APPROVED":
    case "ACTIVE":
      return "Aprovado";
    case "PENDING":
      return "Em aprovação";
    case "IN_APPEAL":
      return "Em recurso";
    case "REJECTED":
      return "Recusado";
    case "DISABLED":
      return "Desativado";
    case "PAUSED":
      return "Pausado";
    case "DELETED":
      return "Excluído";
    default:
      return status.trim() || "—";
  }
}

export function rotuloTemplateMetaWhatsappNaLista(template: { name: string; status: string }) {
  const status = rotuloStatusTemplateMetaWhatsapp(template.status);
  return `${template.name} · ${status}`;
}

/** Converte status bruto da Meta no status persistido da config de disparo. */
export function mensagemStatusDisparoDeStatusMeta(status: string): MensagemStatusDisparoWhatsapp {
  if (statusTemplateMetaWhatsappAprovado(status)) return "aprovada";
  if (statusTemplateMetaWhatsappRejeitadoOuInativo(status)) return "recusada";
  const valor = status.trim().toUpperCase();
  if (valor === "PENDING" || valor === "IN_APPEAL") return "em_aprovacao";
  return "rascunho";
}

export function corpoMetaNormalizadoComparacao(corpo: string) {
  return corpo.replace(/\s+/g, " ").trim();
}

export const PROCESSO_DISPARO_USADO_NA_FILA = PROCESSO_DISPARO_COBRANCA_PRAZO;

export type MensagemStatusDisparoWhatsapp = "aprovada" | "em_aprovacao" | "rascunho" | "recusada";

export const ROTULO_STATUS_MENSAGEM_DISPARO_WHATSAPP: Record<MensagemStatusDisparoWhatsapp, string> = {
  rascunho: "Rascunho",
  em_aprovacao: "Em aprovação na Meta",
  aprovada: "Aprovada",
  recusada: "Recusada pela Meta",
};

export type DefinicaoProcessoDisparoWhatsapp = {
  id: string;
  titulo: string;
  descricao: string;
  /** Exibe selo “Usada na fila” quando o disparo automático usa este texto. */
  usadaNaFila: boolean;
};

export const MENSAGEM_MODELO_DISPARO_COBRANCA_PRAZO = `Olá, [SAUDAÇÃO]!

Aqui é [NOME DO COLABORADOR], do Daniel Jorge Advocacia, escritório responsável pelo jurídico do Condomínio [NOME DO CONDOMÍNIO].

Estou entrando em contato sobre a unidade [UNIDADE]. Consultamos o sistema do condomínio e encontramos uma pendência financeira com mais de 60 dias de atraso.

Se esses valores já foram pagos, é só nos enviar os comprovantes por aqui. Vamos encaminhar para administradora conferir e, se estiver tudo certo, realizar a baixa no sistema. Se ainda estiverem em aberto, podemos conversar sobre a melhor forma de regularizar a situação.

Para eu direcionar o atendimento da forma certa, pode me dizer seu nome e qual é a sua relação com a unidade (proprietário, inquilino, responsável ou outro)?`;

const MENSAGEM_MODELO_COBRANCA_SEGUIMENTO = `Olá! Aqui é [NOME DO COLABORADOR], do Daniel Jorge Advocacia.

Retomo o contato sobre a unidade [XXX] do Condomínio [NOME DO CONDOMÍNIO], referente à pendência que conversamos. Ainda consta em aberto no sistema do condomínio.

Pode me confirmar se já houve pagamento ou se prefere alinhar uma forma de regularização?`;

const MENSAGEM_MODELO_ACORDO_LEMBRETE = `Olá! Aqui é [NOME DO COLABORADOR], do Daniel Jorge Advocacia.

Este é um lembrete sobre a parcela do acordo da unidade [XXX], Condomínio [NOME DO CONDOMÍNIO], com vencimento em [DATA].

Se já pagou, envie o comprovante por aqui. Se precisar renegociar, me avise para orientarmos os próximos passos.`;

/** Modelos sugeridos por processo (editáveis após salvar). */
export const MENSAGENS_MODELO_POR_PROCESSO_DISPARO: Record<string, string> = {
  [PROCESSO_DISPARO_COBRANCA_PRAZO]: MENSAGEM_MODELO_DISPARO_COBRANCA_PRAZO,
  cobranca_seguimento: MENSAGEM_MODELO_COBRANCA_SEGUIMENTO,
  acordo_lembrete: MENSAGEM_MODELO_ACORDO_LEMBRETE,
};

/** Catálogo de mensagens configuráveis (novos processos entram aqui). */
export const CATALOGO_PROCESSOS_DISPARO_WHATSAPP: DefinicaoProcessoDisparoWhatsapp[] = [
  {
    id: PROCESSO_DISPARO_COBRANCA_PRAZO,
    titulo: "Cobrança — primeiro contato",
    descricao: "Mensagem inicial após o prazo de inadimplência do condomínio. É a usada na fila desta tela.",
    usadaNaFila: true,
  },
  {
    id: "cobranca_seguimento",
    titulo: "Cobrança — seguimento",
    descricao: "Retomada de contato quando ainda há pendência após o primeiro aviso.",
    usadaNaFila: false,
  },
  {
    id: "acordo_lembrete",
    titulo: "Acordo — lembrete de parcela",
    descricao: "Aviso de vencimento ou cobrança amigável de parcela de acordo (outros fluxos no futuro).",
    usadaNaFila: false,
  },
];

/** Chave legada (configs salvas antes da renomeação). */
export const CHAVE_LEGADA_VARIAVEL_NOME_ATENDENTE_DISPARO = "nome_atendente";

export function normalizarChaveVariavelDisparoWhatsapp(chave: string): string {
  const id = chave.trim();
  if (id === CHAVE_LEGADA_VARIAVEL_NOME_ATENDENTE_DISPARO) return "nome_negociador";
  return id;
}

/** Ordem dos parâmetros do template Meta no disparo de cobrança. */
export const ORDEM_VARIAVEIS_DISPARO_WHATSAPP = [
  "saudacao",
  "nome_negociador",
  "nome",
  "condominio",
  "unidade",
  "dias_atraso",
  "referencia_debito",
  "descricao_debito",
  "mes_ano_vencimento",
  "tipo_lancamento",
] as const;

const ROTULOS_VARIAVEL_DISPARO: Record<(typeof ORDEM_VARIAVEIS_DISPARO_WHATSAPP)[number], string> = {
  saudacao: "Saudação (horário)",
  nome_negociador: "Nome do negociador (quem envia)",
  nome: "Nome do condômino",
  condominio: "Condomínio",
  unidade: "Unidade",
  dias_atraso: "Dias em atraso",
  referencia_debito: "Referência do débito",
  descricao_debito: "Descrição do débito",
  mes_ano_vencimento: "Mês/ano do vencimento",
  tipo_lancamento: "Tipo de lançamento",
};

/** Marcadores exibidos no editor (`[…]`); a Meta recebe `{{1}}`, `{{2}}`, … na ordem do disparo. */
export const TOKEN_EDITOR_VARIAVEL_DISPARO_WHATSAPP: Record<
  (typeof ORDEM_VARIAVEIS_DISPARO_WHATSAPP)[number],
  string
> = {
  saudacao: "[SAUDAÇÃO]",
  nome_negociador: "[NOME DO COLABORADOR]",
  nome: "[NOME DO CONDOMÍNO]",
  condominio: "[NOME DO CONDOMÍNIO]",
  unidade: "[UNIDADE]",
  dias_atraso: "[DIAS EM ATRASO]",
  referencia_debito: "[REFERÊNCIA DO DÉBITO]",
  descricao_debito: "[DESCRIÇÃO DO DÉBITO]",
  mes_ano_vencimento: "[MÊS/ANO]",
  tipo_lancamento: "[TIPO DE LANÇAMENTO]",
};

/** Marcador antigo do colaborador; não confundir com `[NOME DO CONDOMÍNIO]` / `[NOME DO CONDOMÍNO]`. */
const REGEX_MARCADOR_LEGADO_NOME_COLABORADOR = /\[NOME\](?!\s+DO)/g;

function substituirMarcadoresCorpoMetaBruto(
  texto: string,
  ordem: readonly string[] = ORDEM_VARIAVEIS_DISPARO_WHATSAPP,
): string {
  const substituicoes: Array<{ de: string; para: string }> = [];
  for (let indice = 0; indice < ordem.length; indice++) {
    const chave = ordem[indice] as (typeof ORDEM_VARIAVEIS_DISPARO_WHATSAPP)[number];
    const marcador = TOKEN_EDITOR_VARIAVEL_DISPARO_WHATSAPP[chave];
    const meta = `{{${indice + 1}}}`;
    if (marcador) substituicoes.push({ de: marcador, para: meta });
    if (chave === "nome_negociador") substituicoes.push({ de: "[NOME]", para: meta });
    if (chave === "unidade") substituicoes.push({ de: "[XXX]", para: meta });
  }
  substituicoes.sort((a, b) => b.de.length - a.de.length);
  let resultado = texto;
  for (const item of substituicoes) {
    resultado = resultado.split(item.de).join(item.para);
  }
  return resultado;
}

/** A Meta exige {{1}}…{{n}} sem lacunas; renumera e devolve a ordem das chaves usadas no corpo. */
export function compactarIndicesCorpoMetaDisparo(
  corpo: string,
  ordemCompleta: readonly string[] = ORDEM_VARIAVEIS_DISPARO_WHATSAPP,
): { corpo: string; ordemUsada: string[] } {
  const indicesUsados = [
    ...new Set(
      [...corpo.matchAll(/\{\{(\d+)\}\}/g)]
        .map((match) => Number.parseInt(match[1], 10))
        .filter((indice) => Number.isFinite(indice) && indice > 0),
    ),
  ].sort((a, b) => a - b);

  if (indicesUsados.length === 0) {
    return { corpo, ordemUsada: [] };
  }

  const ordemUsada = indicesUsados
    .map((indice) => ordemCompleta[indice - 1])
    .filter((chave): chave is string => typeof chave === "string" && chave.length > 0);

  const mapaNovo = new Map(indicesUsados.map((antigo, posicao) => [antigo, posicao + 1]));
  let resultado = corpo;
  for (const antigo of [...indicesUsados].sort((a, b) => b - a)) {
    const novo = mapaNovo.get(antigo);
    if (novo == null) continue;
    resultado = resultado.split(`{{${antigo}}}`).join(`{{__META_${novo}__}}`);
  }
  resultado = resultado.replace(/\{\{__META_(\d+)__\}\}/g, "{{$1}}");
  return { corpo: resultado, ordemUsada };
}

export function prepararCorpoMetaDisparo(
  texto: string,
  ordem: readonly string[] = ORDEM_VARIAVEIS_DISPARO_WHATSAPP,
): { corpo: string; ordemUsada: string[] } {
  const bruto = substituirMarcadoresCorpoMetaBruto(texto, ordem);
  return compactarIndicesCorpoMetaDisparo(bruto, ordem);
}

function normalizarCorpoMetaComparacao(corpo: string) {
  return corpo.replace(/\s+/g, " ").trim();
}

/**
 * Ordem dos parâmetros do corpo Meta aprovado ({{1}}…), para montar `components` no envio.
 * Cruza o corpo do template com o texto do editor ou com os modelos padrão do processo.
 */
export function ordemVariaveisParaCorpoMetaAprovado(
  corpoMeta: string,
  mensagemEditor = "",
  ordemCompleta: readonly string[] = ORDEM_VARIAVEIS_DISPARO_WHATSAPP,
): string[] {
  const alvo = normalizarCorpoMetaComparacao(corpoMeta);
  if (!alvo) return [];

  const candidatosEditor = [
    mensagemEditor.trim(),
    ...Object.values(MENSAGENS_MODELO_POR_PROCESSO_DISPARO),
  ].filter(Boolean);

  for (const texto of candidatosEditor) {
    const prep = prepararCorpoMetaDisparo(texto, ordemCompleta);
    if (normalizarCorpoMetaComparacao(prep.corpo) === alvo) {
      return prep.ordemUsada;
    }
  }

  const prepPadrao = prepararCorpoMetaDisparo(MENSAGEM_MODELO_DISPARO_COBRANCA_PRAZO, ordemCompleta);
  const indicesUnicos = new Set(
    [...corpoMeta.matchAll(/\{\{(\d+)\}\}/g)]
      .map((match) => Number.parseInt(match[1], 10))
      .filter((indice) => Number.isFinite(indice) && indice > 0),
  );
  if (indicesUnicos.size > 0 && indicesUnicos.size === prepPadrao.ordemUsada.length) {
    return prepPadrao.ordemUsada;
  }

  return compactarIndicesCorpoMetaDisparo(corpoMeta, ordemCompleta).ordemUsada;
}

export function mensagemDisparoParaCorpoMeta(
  texto: string,
  ordem: readonly string[] = ORDEM_VARIAVEIS_DISPARO_WHATSAPP,
): string {
  return prepararCorpoMetaDisparo(texto, ordem).corpo;
}

export function corpoMetaParaMensagemDisparo(
  texto: string,
  ordem: readonly string[] = ORDEM_VARIAVEIS_DISPARO_WHATSAPP,
): string {
  let resultado = texto
    .replace(/\\r\\n/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/<br\s*\/?>/gi, "\n");
  for (let indice = 0; indice < ordem.length; indice++) {
    const chave = ordem[indice] as (typeof ORDEM_VARIAVEIS_DISPARO_WHATSAPP)[number];
    const marcador = TOKEN_EDITOR_VARIAVEL_DISPARO_WHATSAPP[chave];
    if (marcador) {
      resultado = resultado.split(`{{${indice + 1}}}`).join(marcador);
    }
  }
  return resultado;
}

/** Marcador livre no texto (não preenchido automaticamente no envio). */
export const VARIAVEIS_MANUAL_TEMPLATE_DISPARO_COBRANCA = [
  {
    chave: "tipo_lancamento_opcao",
    rotulo: "Opções de tipo de débito",
    token: "[taxas condominiais / parcelas de acordo / taxas condominiais e parcelas de acordo]",
  },
] as const;

export const VARIAVEIS_INSERCAO_TEMPLATE_DISPARO_WHATSAPP = [
  ...ORDEM_VARIAVEIS_DISPARO_WHATSAPP.map((chave) => ({
    chave,
    rotulo: ROTULOS_VARIAVEL_DISPARO[chave],
    token: TOKEN_EDITOR_VARIAVEL_DISPARO_WHATSAPP[chave],
  })),
  ...VARIAVEIS_MANUAL_TEMPLATE_DISPARO_COBRANCA,
];

/** @deprecated Preferir `CATALOGO_PROCESSOS_DISPARO_WHATSAPP` e `MENSAGENS_MODELO_POR_PROCESSO_DISPARO`. */
export const ROTULOS_PROCESSO_DISPARO_WHATSAPP: Record<string, string> = Object.fromEntries(
  CATALOGO_PROCESSOS_DISPARO_WHATSAPP.map((item) => [item.id, item.titulo]),
);

/** Saudação no meio da frase: bom dia / boa tarde / boa noite (fuso Bahia). */
export function saudacaoHorarioDisparoWhatsapp(agora = new Date()): string {
  const partes = dataHoraPartesOperacional(agora.toISOString());
  const hora = partes ? Number(partes.hora.slice(0, 2)) : agora.getHours();
  if (hora < 12) return "bom dia";
  if (hora < 18) return "boa tarde";
  return "boa noite";
}

const NOME_EXIBICAO_DISPARO_SUBSTITUTO_PRESTEI = "Milena";

/** Primeiro nome do negociador no template Meta; conta sistema Prestei usa nome exibido ao condômino. */
export function nomeColaboradorExibidoDisparoWhatsapp(primeiroNome: string): string {
  const nome = primeiroNome.trim();
  if (!nome) return "Equipe";
  if (nome.localeCompare("Prestei", "pt-BR", { sensitivity: "accent" }) === 0) {
    return NOME_EXIBICAO_DISPARO_SUBSTITUTO_PRESTEI;
  }
  return nome;
}

export function primeiroNomeColaboradorExibidoDisparoWhatsapp(
  nomeCompleto: string | null | undefined,
): string {
  const completo = nomeCompleto?.trim() ?? "";
  const primeiro = completo.split(/\s+/)[0]?.trim() ?? "";
  if (!primeiro) return "Equipe";
  return nomeColaboradorExibidoDisparoWhatsapp(primeiro);
}

const EXEMPLO_VARIAVEIS_PREVIEW_DISPARO: Record<(typeof ORDEM_VARIAVEIS_DISPARO_WHATSAPP)[number], string> =
  {
    saudacao: "bom dia",
    nome_negociador: "Ana",
    nome: "Maria",
    condominio: "Residencial Horizonte",
    unidade: "101",
    dias_atraso: "72",
    referencia_debito: "10/2025",
    descricao_debito: "Taxa condominial",
    mes_ano_vencimento: "08/2025",
    tipo_lancamento: "taxas condominiais",
  };

/** Substitui marcadores do editor por valores ilustrativos para pré-visualização na UI. */
export type TrechoFormatacaoWhatsappPreview = {
  kind: "plain" | "bold" | "italic";
  text: string;
};

/** Negrito `*…*` e itálico `_…_` (padrão WhatsApp), por linha. */
export function trechosFormatacaoWhatsappPreview(linha: string): TrechoFormatacaoWhatsappPreview[] {
  if (!linha) return [{ kind: "plain", text: "" }];
  const trechos: TrechoFormatacaoWhatsappPreview[] = [];
  const padrao = /(\*[^*\n]+\*|_[^_\n]+_|[^*_]+)/g;
  let match: RegExpExecArray | null;
  while ((match = padrao.exec(linha)) !== null) {
    const pedaco = match[1];
    if (pedaco.startsWith("*") && pedaco.endsWith("*") && pedaco.length > 2) {
      trechos.push({ kind: "bold", text: pedaco.slice(1, -1) });
    } else if (pedaco.startsWith("_") && pedaco.endsWith("_") && pedaco.length > 2) {
      trechos.push({ kind: "italic", text: pedaco.slice(1, -1) });
    } else {
      trechos.push({ kind: "plain", text: pedaco });
    }
  }
  return trechos.length > 0 ? trechos : [{ kind: "plain", text: linha }];
}

export function envolverFormatacaoWhatsappEditor(
  texto: string,
  inicio: number,
  fim: number,
  tipo: "negrito" | "italico",
): { texto: string; selecaoInicio: number; selecaoFim: number } {
  const marcador = tipo === "negrito" ? "*" : "_";
  const selecionado = texto.slice(inicio, fim);
  if (selecionado.length === 0) {
    const proximo = `${texto.slice(0, inicio)}${marcador}${marcador}${texto.slice(fim)}`;
    const cursor = inicio + 1;
    return { texto: proximo, selecaoInicio: cursor, selecaoFim: cursor };
  }
  const proximo = `${texto.slice(0, inicio)}${marcador}${selecionado}${marcador}${texto.slice(fim)}`;
  const selecaoInicio = inicio + 1;
  const selecaoFim = fim + 1;
  return { texto: proximo, selecaoInicio, selecaoFim };
}

/** Substitui marcadores do editor pelos valores reais do item (envio manual via wa.me). */
export function textoMensagemDisparoWhatsappComVariaveis(
  texto: string,
  variaveis: Record<string, string>,
  opcoes?: { agora?: Date; nomeColaborador?: string },
): string {
  const agora = opcoes?.agora ?? new Date();
  const nomeNegociadorBruto =
    opcoes?.nomeColaborador?.trim() ||
    variaveis.nome_negociador?.trim() ||
    variaveis.nome_atendente?.trim() ||
    "";
  const nomeNegociador = nomeColaboradorExibidoDisparoWhatsapp(nomeNegociadorBruto);
  const saudacao = variaveis.saudacao?.trim() || saudacaoHorarioDisparoWhatsapp(agora);
  const vars: Record<string, string> = {
    ...variaveis,
    saudacao,
    nome_negociador: nomeNegociador,
  };

  let resultado = texto
    .replace(/\\r\\n/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/<br\s*\/?>/gi, "\n");
  for (const chave of ORDEM_VARIAVEIS_DISPARO_WHATSAPP) {
    const marcador = TOKEN_EDITOR_VARIAVEL_DISPARO_WHATSAPP[chave];
    const valor = (vars[chave] ?? "").trim();
    if (marcador) resultado = resultado.split(marcador).join(valor);
  }
  if (nomeNegociador) {
    resultado = resultado.replace(REGEX_MARCADOR_LEGADO_NOME_COLABORADOR, nomeNegociador);
  }
  resultado = resultado.replace(/bom dia\/boa tarde/gi, saudacao);
  const unidade = vars.unidade?.trim();
  if (unidade) resultado = resultado.split("[XXX]").join(unidade);
  const tipoLancamento = vars.tipo_lancamento?.trim();
  if (tipoLancamento) {
    resultado = resultado.replace(
      "[taxas condominiais / parcelas de acordo / taxas condominiais e parcelas de acordo]",
      tipoLancamento,
    );
  }
  return resultado;
}

export function textoPreviewMensagemDisparoWhatsapp(
  texto: string,
  opcoes?: { agora?: Date; nomeColaborador?: string },
): string {
  const agora = opcoes?.agora ?? new Date();
  let resultado = texto;
  let valorColaboradorPreview = EXEMPLO_VARIAVEIS_PREVIEW_DISPARO.nome_negociador;
  if (opcoes?.nomeColaborador?.trim()) {
    valorColaboradorPreview = nomeColaboradorExibidoDisparoWhatsapp(opcoes.nomeColaborador.trim());
  }

  for (const chave of ORDEM_VARIAVEIS_DISPARO_WHATSAPP) {
    const marcador = TOKEN_EDITOR_VARIAVEL_DISPARO_WHATSAPP[chave];
    let valor = EXEMPLO_VARIAVEIS_PREVIEW_DISPARO[chave];
    if (chave === "saudacao") valor = saudacaoHorarioDisparoWhatsapp(agora);
    if (chave === "nome_negociador") valor = valorColaboradorPreview;
    if (marcador) resultado = resultado.split(marcador).join(valor);
  }
  resultado = resultado.replace(REGEX_MARCADOR_LEGADO_NOME_COLABORADOR, valorColaboradorPreview);
  resultado = resultado.replace(/bom dia\/boa tarde/gi, saudacaoHorarioDisparoWhatsapp(agora));
  resultado = resultado.split("[XXX]").join(EXEMPLO_VARIAVEIS_PREVIEW_DISPARO.unidade);
  resultado = resultado.replace(
    "[taxas condominiais / parcelas de acordo / taxas condominiais e parcelas de acordo]",
    EXEMPLO_VARIAVEIS_PREVIEW_DISPARO.tipo_lancamento,
  );
  return resultado;
}

export function mensagemModeloExibicaoDisparo(processoId: string): string {
  return MENSAGENS_MODELO_POR_PROCESSO_DISPARO[processoId]?.trim() ?? "";
}

export function idsProcessosDisparoWhatsapp(): string[] {
  return CATALOGO_PROCESSOS_DISPARO_WHATSAPP.map((item) => item.id);
}
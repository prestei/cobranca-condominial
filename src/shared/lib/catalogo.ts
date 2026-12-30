/** Catálogo operacional: tipos e funções de domínio; consumo via `@/data/catalogo`. */
import { getUsuarioLogadoIdOrNull } from "@/lib/auth/usuario-logado";
import { temPermissao } from "@/lib/permissions/check";
import { permissoesDoUsuarioComCadastros } from "@/shared/lib/permissoes-com-cadastros";
import {
  atendimentosIntegracao,
  atribuicoesIntegracao,
  cargosIntegracao,
  condominiosIntegracao,
  debitosIntegracao,
  responsaveisIntegracao,
  unidadesIntegracao,
  usuariosIntegracao,
  vinculosIntegracao,
} from "@/test/fixtures/catalogo-integracao";
import {
  agoraIsoOperacional,
  dataHoraPartesOperacional,
  formatarDataOperacional,
  hojeIsoOperacional,
} from "@/lib/datetime/fuso-operacional";

export const advogados = ["Dra. Thamires", "Dra. Jullyane", "Dr. João"] as const;

export const statusCondominio = ["Ativo", "Inativo"] as const;
export type StatusCondominio = (typeof statusCondominio)[number];

export type Condominio = {
  id: number;
  nome: string;
  identificadorExterno: string;
  /** CNPJ do condomínio credor para minutas ([CREDOR_CNPJ]). */
  cnpjCredor: string;
  status: StatusCondominio;
  advogados: string[];
  administradora: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string;
  cidade: string;
  estado: string;
  observacao: string;
  /** Prazo em dias para acompanhamento da inadimplência; `null` = padrão do sistema (`LIMITE_AMIGAVEL_DIAS`). */
  delinquencyTrackingDays: number | null;
  /** Valor total emitido por mês (`YYYY-MM` → decimal). Denominador do % de inadimplência (valor). */
  issuedAmountsByMonth?: Record<string, string>;
  /** Incluído na fila de disparo automático de cobrança por WhatsApp. */
  disparoWhatsappAtivo?: boolean;
  disparoWhatsappConnectionId?: string | null;
};

export type Cargo = {
  id: number;
  nome: string;
  descricao: string;
  permissaoJson: string;
  /** Cargo inativo permanece cadastrado, mas não deve ser atribuído a novos colaboradores. */
  ativo?: boolean;
};

export type Usuario = {
  id: number;
  /** Código único de login do colaborador. */
  codigo: string;
  /** RE operacional (atendentes). Imutável após atribuição. */
  codigoRe?: string;
  cargoId: number;
  nome: string;
  telefone: string;
  email: string;
  senha: string;
  /** Data URL do avatar (JPEG/PNG/WebP ≤ 400 bytes); opcional. */
  avatar?: string | null;
  /** Colaborador inativo não autentica; o RE permanece reservado. */
  ativo?: boolean;
  /** ISO da última autenticação bem-sucedida; vazio até o primeiro login após o cadastro. */
  ultimoAcessoEm?: string;
};

export type AtribuicaoCobranca = {
  id: number;
  unidadeId: number;
  atendenteId: number;
  atribuidoPorId: number;
  atribuidoEm: string;
  encerradoEm: string | null;
  motivo: string;
  anteriorAtendenteId: number | null;
};

export type Unidade = {
  id: number;
  condominioId: number;
  identificacao: string;
  bloco: string;
  tipo: string;
  status: string;
  situacao: string;
};

export type Responsavel = {
  id: number;
  nome: string;
  cpfCnpj: string;
  tipoPessoa: string;
  telefone: string;
  whatsapp: string;
  email: string;
  endereco: string;
  observacoes: string;
};

export type Vinculo = {
  id: number;
  unidadeId: number;
  responsavelId: number;
  tipoVinculo: string;
  principal: boolean;
  observacoes: string;
};

/** `origem` = valores vindos da administradora/importação; `manual` = correção cadastrada no sistema (sem recálculo automático). */
export type FonteValoresDebito = "origem" | "manual";

export type Debito = {
  id: number;
  condominioId: number;
  unidadeId: number;
  referencia: string;
  descricao: string;
  dataVencimento: string;
  valor: string;
  valorOriginal: string;
  multa: string;
  juros: string;
  correcao: string;
  honorarios: string;
  valorAtualizado: string;
  status: string;
  dataPagamento: string;
  valorPago: string;
  origem: string;
  identificadorExterno: string;
  /** ISO — última persistência (importação ou correção manual). */
  atualizadoEm: string;
  fonteValores: FonteValoresDebito;
  /** Classificação jurídica da inadimplência (`Ativa` ou `Inadimplência prescrita`). */
  situacaoInadimplencia: string;
  usuarioPrescricaoId: number | null;
  /** ISO — data da classificação como prescrita. */
  prescritoEm: string;
  justificativaPrescricao: string;
  /** Situação operacional persistida (T24): Em aberto, Em negociação, Quitada, Prescrita. */
  situacaoOperacional: string;
  /** ISO — última alteração da situação operacional. */
  situacaoOperacionalAlteradaEm: string;
  usuarioSituacaoOperacionalId: number | null;
};

export type Atendimento = {
  id: string;
  unidadeId: string;
  responsavelId: string;
  usuarioId: number;
  dataHora: string;
  canal: string;
  respondeu: string;
  motivo: string;
  assunto: string;
  descricao: string;
  status: string;
  dataProximaAcao: string;
  proximaAcao: string;
  /** Preenchido ao marcar o retorno agendado como realizado (preserva data_proxima_acao original). */
  retornoConcluidoEm: string;
  retornoConcluidoPorId: number | null;
};

/** Proposta de negociação (T15) — não equivale a pagamento recebido. */
export type PropostaNegociacao = {
  id: number;
  condominioId: number;
  unidadeId: number;
  usuarioId: number;
  criadoEm: string;
  status: string;
  valorProposto: string;
  /** Valor pago na hora (entrada), descontado do total antes de dividir as parcelas. */
  valorEntrada: string;
  observacoes: string;
  debitoIds: number[];
  /** Preenchido quando status = Aceita (acordo confirmado). */
  acordoConfirmadoEm: string;
  acordoConfirmadoPorId: number | null;
  termosAprovados: string;
  /** Advogado responsável pelo condomínio no momento do registro. */
  advogadoResponsavelId: number | null;
  /** Soma dos débitos vinculados (valor original / atualizado). */
  valorDividaOriginal: string;
  valorDividaAtualizada: string;
  /** Quantidade de parcelas acordada na proposta (cronograma). */
  quantidadeParcelas: number | null;
  valoresDefinidosPorId: number | null;
  valoresAprovadosPorId: number | null;
  /** Momento em que a proposta passou a aparecer em `/negociacoes` (não tira da fila de atendimentos). */
  filaNegociacaoEm: string;
  filaNegociacaoPorId: number | null;
  /** Assunção jurídica pelo advogado (encaminhamento ao módulo Jurídico sem cancelar o acordo). */
  assuncaoJuridicaEm: string;
  assuncaoJuridicaPorId: number | null;
  encaminhamentoJuridicoAssuncaoId: string;
  /** Etapa 2 — termo do acordo e boleto de honorários enviados. */
  documentsSentAt: string;
  documentsSentById: number | null;
  /** Etapa 3 — termo assinado e honorários pagos. */
  confirmationAt: string;
  confirmationById: number | null;
  /** Etapa 4 — boletos pagos ao condomínio enviados. */
  condoBoletosSentAt: string;
  condoBoletosSentById: number | null;
  /** Etapa 5 — termo e identidade enviados ao grupo de desistências/homologações. */
  forwardedAt: string;
  forwardedById: number | null;
  /** Etapa 6 — homologação confirmada. */
  homologatedAt: string;
  homologatedById: number | null;
  /** Cópia preenchida no Google Drive (reuso do link de exportação). */
  minutaGoogleDocumentId: string;
  minutaGoogleDocumentEm: string;
  minutaClicksignEnvelopeId: string;
  minutaClicksignDocumentoId: string;
  minutaClicksignSignerDevedorId: string;
  minutaClicksignSignerEscritorioId: string;
  minutaClicksignLinkDevedor: string;
  minutaClicksignLinkEscritorio: string;
  minutaClicksignEnviadoEm: string;
};

/** Ações disponíveis após registrar proposta (T26). */
export const acoesProximoPassoNegociacao = [
  "forward_negotiation_queue",
  "continue_service",
  "forward_analysis",
] as const;

export type AcaoProximoPassoNegociacao = (typeof acoesProximoPassoNegociacao)[number];

export const destinosAnaliseNegociacao = ["lawyer_negotiation", "juridico"] as const;

export type DestinoAnaliseNegociacao = (typeof destinosAnaliseNegociacao)[number];

export type DecisaoProximoPassoNegociacao = {
  id: string;
  propostaId: number;
  condominioId: number;
  unidadeId: number;
  usuarioId: number;
  decididoEm: string;
  acao: AcaoProximoPassoNegociacao;
  destinoAnalise: DestinoAnaliseNegociacao | "";
  destinoRotulo: string;
  responsavelUsuarioId: number | null;
  encaminhamentoJuridicoId: string;
  observacoes: string;
  idempotencyKey: string;
};

/** Limites de negociação autorizados para um advogado. */
export type RegraNegociacaoAdvogado = {
  usuarioId: number;
  descontoMaximoPercent: string;
  parcelasMaximas: number;
  atualizadoEm: string;
  atualizadoPorId: number | null;
};

/** Parcela de acordo confirmado (T16) — valor previsto, não equivale a recebimento. */
export type ParcelaAcordo = {
  id: string;
  propostaId: number;
  condominioId: number;
  unidadeId: number;
  numero: number;
  valorPrevisto: string;
  /** Data de vencimento (YYYY-MM-DD). */
  vencimentoEm: string;
  criadoEm: string;
  criadoPorId: number;
  /** Preenchido quando a parcela é cancelada conforme regra de negócio. */
  canceladoEm: string;
};

/** Encaminhamento de cobrança para análise jurídica (T17). Não ajuíza nem envia documentos a tribunais. */
export type EncaminhamentoJuridico = {
  id: string;
  condominioId: number;
  unidadeId: number;
  usuarioId: number;
  encaminhadoEm: string;
  status: string;
  advogadoResponsavel: string;
  observacoes: string;
  /** Snapshot dos débitos vinculados ao encaminhamento. */
  debitoIds: number[];
  resumoContexto: string;
  atualizadoEm: string;
  atualizadoPorId: number;
};

/** Metadado de documento jurídico (referência interna; sem upload automático a tribunais). */
export type DocumentoJuridico = {
  id: string;
  encaminhamentoId: string;
  titulo: string;
  descricao: string;
  referenciaArquivo: string;
  registradoEm: string;
  registradoPorId: number;
};

/** Pagamento vinculado a parcela de acordo (T16). */
export type PagamentoAcordo = {
  id: string;
  propostaId: number;
  parcelaId: string;
  unidadeId: number;
  valor: string;
  /** Data informada do pagamento (ISO). */
  dataPagamento: string;
  referenciaComprovante: string;
  /** Informado = relato operacional; Confirmado = conferência interna (fonte oficial a definir). */
  confirmacao: string;
  criadoEm: string;
  registradoPorId: number;
};

export type Importacao = {
  id: number;
  /** UUID do envio (Ticket 11 — rastreio ponta a ponta). */
  processoId?: string;
  origem: string;
  tipo: string;
  arquivo: string;
  status: string;
  quantidadeRegistros: string;
  quantidadeImportados: string;
  quantidadeAtualizados: string;
  quantidadeIgnorados?: string;
  quantidadeErros: string;
  observacaoInterna: string;
  /** Colaborador que iniciou o envio. */
  usuarioId: number;
  /** Momento do recebimento do arquivo. */
  iniciadoEm?: string;
  /** Colaborador que aprovou a gravação (quando houver). */
  usuarioAprovacaoId?: number | null;
  aprovadoEm?: string | null;
  /** Data de referência na listagem (aprovação ou início). */
  dataImportacao: string;
};

export type Auditoria = {
  id: number;
  usuarioId: string;
  entidade: string;
  registroId: string;
  acao: string;
  dadosAnteriores: string;
  dadosNovos: string;
  camposAlterados: string;
  ip: string;
  userAgent: string;
  dataHora: string;
};

/** Alerta in-app para colaboradores (T34 — sem SMS/e-mail/WhatsApp). */
export type NotificacaoInterna = {
  id: number;
  chaveIdempotencia: string;
  evento:
    | "retorno_agendado"
    | "retorno_lembrete_hoje"
    | "cobranca_atribuida"
    | "inadimplencia_prazo_antecedencia"
    | "inadimplencia_prazo_atingido"
    | "inadimplencia_prazo_ultrapassado"
    | "acordo_etapa_pendente"
    | "acordo_etapa_lembrete"
    | "proposta_negociacao_atualizada";
  destinatarioId: number;
  titulo: string;
  descricao: string;
  entidadeTipo: "service_ticket" | "collection_assignment" | "debt" | "negotiation_proposal";
  registroId: string;
  unidadeId: number;
  condominioId: number | null;
  criadoEm: string;
  lidaEm: string | null;
};

export type NotificacaoFalha = {
  id: number;
  chaveIdempotencia: string;
  evento: string;
  destinatarioId: number;
  erro: string;
  ocorridoEm: string;
};

export const tiposUnidade = ["Apartamento", "Casa", "Sala", "Loja"] as const;
export const statusUnidade = ["Ativa", "Inativa"] as const;
/** Sem cobrança = fora da fila de inadimplência; demais estados entram com débito/importação ou movimentação operacional. */
export const situacoesUnidade = [
  "Sem cobrança",
  "Em cobrança",
  "Em acordo",
  "Notificada",
  "Ajuizada",
  "Quitada",
] as const;
export const SITUACAO_INADIMPLENCIA_ATIVA = "Ativa" as const;
export const SITUACAO_INADIMPLENCIA_PRESCRITA = "Inadimplência prescrita" as const;
/** Código interno e alias em importações/planilhas. */
export const CODIGO_SITUACAO_INADIMPLENCIA_PRESCRITA = "PRESCRITA" as const;
export const situacoesInadimplencia = [SITUACAO_INADIMPLENCIA_ATIVA, SITUACAO_INADIMPLENCIA_PRESCRITA] as const;
export const SITUACAO_COBRANCA_PADRAO: (typeof situacoesUnidade)[number] = "Sem cobrança";
export const tiposPessoa = ["Fisica", "Juridica"] as const;
export const tiposVinculo = ["Proprietario", "Inquilino", "Administrador", "Sindico"] as const;
export const statusDebito = ["Pendente", "Pago", "Vencido", "Cancelado"] as const;
export const origensDebito = ["Superlógica", "PDF", "Outra administradora"] as const;
export const canaisAtendimento = ["WhatsApp", "Telefone", "E-mail", "SMS", "Presencial", "Carta/notificação"] as const;
export const LIMITE_AMIGAVEL_DIAS = 60;
export const motivosPendencia = [
  "Dificuldade financeira",
  "Desemprego",
  "Doença / problema de saúde",
  "Esqueceu o vencimento",
  "Não recebeu o boleto",
  "Discorda do valor cobrado",
  "Aguarda proposta de acordo",
  "Já pagou (enviar comprovante)",
  "Inquilino é o responsável",
  "Falecimento / inventário",
  "Imóvel à venda ou em disputa",
  "Recusa-se a pagar",
  "Não informou o motivo",
  "Outro",
] as const;

const PREFIXO_MOTIVO_PENDENCIA_OUTRO = "Outro — ";

/** Valida valor persistido em `service_ticket.motivo` (catálogo ou texto livre após "Outro — "). */
export function motivoPendenciaAceito(motivo: string): boolean {
  const texto = motivo.trim();
  if (!texto) return false;
  if ((motivosPendencia as readonly string[]).includes(texto)) return true;
  if (texto.startsWith(PREFIXO_MOTIVO_PENDENCIA_OUTRO)) {
    return texto.slice(PREFIXO_MOTIVO_PENDENCIA_OUTRO.length).trim().length >= 2;
  }
  return false;
}

/** Monta o motivo gravado quando a categoria é "Outro" e há detalhe digitado. */
export function montarMotivoPendencia(categoria: string, detalheOutro?: string): string {
  if (categoria === "Outro") {
    const detalhe = detalheOutro?.trim() ?? "";
    return detalhe ? `${PREFIXO_MOTIVO_PENDENCIA_OUTRO}${detalhe}` : "Outro";
  }
  return categoria;
}

export const gruposDebito = ["Cota ordinária", "Taxa extra", "Acordo", "Multa por infração", "Outros"] as const;
export const faixasAtraso = [
  { label: "Até 30 dias", min: 0, max: 30 },
  { label: "31–60 dias", min: 31, max: 60 },
  { label: "61–90 dias", min: 61, max: 90 },
  { label: "91–180 dias", min: 91, max: 180 },
  { label: "181–365 dias", min: 181, max: 365 },
  { label: "1–2 anos", min: 366, max: 730 },
  { label: "Mais de 2 anos", min: 731, max: Number.POSITIVE_INFINITY },
] as const;
export const statusAtendimento = ["Pendente", "Resolvido"] as const;
export const statusPropostaNegociacao = ["Em análise", "Aceita", "Recusada", "Cancelada"] as const;
/** Estados operacionais provisórios — checklist e campos processuais em DECISOES_PENDENTES. */
export const statusEncaminhamentoJuridico = [
  "Aguardando aprovação",
  "Encaminhado",
  "Rejeitado",
  "Em análise",
  "Documentação pendente",
  "Aguardando decisão",
  "Pronto para ajuizamento",
  "Retornado à cobrança amigável",
  "Arquivado",
] as const;

/** Encaminamento efetivo ao jurídico (após aprovação da gestão). */
export function encaminhamentoJuridicoEmAndamento(status: string): boolean {
  return (
    status !== "Arquivado" &&
    status !== "Retornado à cobrança amigável" &&
    status !== "Aguardando aprovação" &&
    status !== "Rejeitado"
  );
}

export const confirmacaoPagamentoAcordo = ["Informado", "Confirmado"] as const;
export const statusParcelaAcordo = ["Pendente", "Paga", "Vencida", "Cancelada"] as const;

/** Padrão administrativo quando o advogado não tem regra individual. */
export const NEGOCIACAO_DESCONTO_MAX_PADRAO = 30;
export const NEGOCIACAO_PARCELAS_MAX_PADRAO = 24;
export const tiposImportacao = ["debitos", "contatos-unidades", "responsaveis", "unidades", "condominios"] as const;
export const statusImportacao = [
  "Em processamento",
  "Aguardando conferencia",
  "Aguardando aprovacao",
  "Aprovada",
  "Concluida",
  "Concluida parcialmente",
  "Cancelada",
  "Rejeitada",
  "Falhou",
  "Processando",
  "Erro",
] as const;
export const acoesAuditoria = ["INSERT", "UPDATE", "DELETE", "GENERATE"] as const;

/** Sem PostgreSQL: lista vazia (colaboradores vêm de `prisma/seed.ts`). */
const usuariosIniciais: Usuario[] = [];

const propostasNegociacaoIniciais: PropostaNegociacao[] = [];

const encaminhamentosJuridicosIniciais: EncaminhamentoJuridico[] = [];

const documentosJuridicosIniciais: DocumentoJuridico[] = [];

const parcelasAcordoIniciais: ParcelaAcordo[] = [];

const pagamentosAcordoIniciais: PagamentoAcordo[] = [];

const importacoesIniciais: Importacao[] = [];

const auditoriaInicial: Auditoria[] = [];

export type Cadastros = {
  condominios: Condominio[];
  cargos: Cargo[];
  usuarios: Usuario[];
  unidades: Unidade[];
  responsaveis: Responsavel[];
  vinculos: Vinculo[];
  debitos: Debito[];
  atendimentos: Atendimento[];
  propostasNegociacao: PropostaNegociacao[];
  encaminhamentosJuridicos: EncaminhamentoJuridico[];
  documentosJuridicos: DocumentoJuridico[];
  parcelasAcordo: ParcelaAcordo[];
  pagamentosAcordo: PagamentoAcordo[];
  atribuicoesCobranca: AtribuicaoCobranca[];
  importacoes: Importacao[];
  auditoria: Auditoria[];
  notificacoesInternas: NotificacaoInterna[];
  notificacaoFalhas: NotificacaoFalha[];
};

/** Somente testes — catálogo fictício em memória (ver `catalogo-integracao.ts`). */
const cadastrosSnapshotParaTestes: Cadastros = {
  condominios: condominiosIntegracao,
  cargos: cargosIntegracao,
  usuarios: usuariosIntegracao,
  unidades: unidadesIntegracao,
  responsaveis: responsaveisIntegracao,
  vinculos: vinculosIntegracao,
  debitos: debitosIntegracao,
  atendimentos: atendimentosIntegracao,
  atribuicoesCobranca: atribuicoesIntegracao,
  propostasNegociacao: propostasNegociacaoIniciais,
  encaminhamentosJuridicos: encaminhamentosJuridicosIniciais,
  documentosJuridicos: documentosJuridicosIniciais,
  parcelasAcordo: parcelasAcordoIniciais,
  pagamentosAcordo: pagamentosAcordoIniciais,
  importacoes: importacoesIniciais,
  auditoria: auditoriaInicial,
  notificacoesInternas: [],
  notificacaoFalhas: [],
};

/** Cópia imutável do seed de testes (uso em `catalogo-store`). */
export function snapshotCadastrosParaTestes(): Cadastros {
  return structuredClone(cadastrosSnapshotParaTestes);
}

/** Login legado sem banco (lista vazia quando há `DATABASE_URL`). */
export function usuariosLoginLegado(): readonly Usuario[] {
  return usuariosIniciais;
}

export function formatarData(value: string) {
  return formatarDataOperacional(value);
}

export function formatarMoeda(value: string) {
  if (!value.trim()) return "—";
  const number = Number(value);
  if (Number.isNaN(number)) return value;
  return number.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function agoraIso() {
  return agoraIsoOperacional();
}

export function hojeIso() {
  return hojeIsoOperacional();
}

/** @deprecated Use o ID da sessão autenticada (`useAuth` / `getUsuarioLogadoId`). */
export const ID_USUARIO_SESSAO = 1;

export function saudacaoDoDia(agora = new Date()) {
  const partes = dataHoraPartesOperacional(agora.toISOString());
  const hora = partes ? Number(partes.hora.slice(0, 2)) : agora.getHours();
  if (hora < 12) return "Bom dia";
  if (hora < 18) return "Boa tarde";
  return "Boa noite";
}

export function iniciaisNome(nome: string) {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "—";
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0] ?? ""}${partes[partes.length - 1][0] ?? ""}`.toUpperCase();
}

export function primeiroNome(nome: string) {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "—";
  if (partes[0].endsWith(".") && partes.length > 1) return partes[1];
  return partes[0];
}

export function tituloInicio(nomeCompleto: string, agora = new Date()) {
  const bruto = nomeCompleto.trim();
  const primeiro =
    bruto && bruto !== "—" ? primeiroNome(bruto) : "";
  const nome = primeiro && primeiro !== "—" ? primeiro : "";
  const saudacao = saudacaoDoDia(agora);
  return nome ? `${saudacao}, ${nome}` : saudacao;
}

function idUsuarioEscopo(usuarioId?: number) {
  return usuarioId ?? getUsuarioLogadoIdOrNull() ?? ID_USUARIO_SESSAO;
}

export function rotuloAdvogadosCondominio(item: Condominio) {
  if (item.advogados.length === 0) return "—";
  return item.advogados.join(", ");
}

export function advogadoPrincipalCondominio(item: Condominio) {
  return item.advogados[0] ?? "";
}

export function condominioAtendeAdvogado(item: Condominio, advogado: string) {
  const alvo = advogado.trim();
  if (!alvo) return false;
  return item.advogados.some((nome) => nome.trim() === alvo);
}

/**
 * Condomínio visível para o advogado: vínculo explícito no cadastro ou encaminhamento/proposta atribuída,
 * com tolerância quando o condomínio ainda tem nomes legados sem colaborador correspondente.
 */
export function condominioVinculadoAoAdvogado(
  cadastros: { usuarios: Usuario[]; cargos: Cargo[] },
  item: Condominio,
  advogado: string,
  opcoes?: { encaminhamentos?: Array<{ condominioId: number; advogadoResponsavel: string }> },
): boolean {
  const alvo = advogado.trim();
  if (!alvo) return false;
  if (condominioAtendeAdvogado(item, alvo)) return true;

  if (opcoes?.encaminhamentos?.some(
    (enc) => enc.condominioId === item.id && enc.advogadoResponsavel.trim() === alvo,
  )) {
    return true;
  }

  const cadastrados = new Set(nomesAdvogadosUsuarios(cadastros));
  if (!cadastrados.has(alvo)) return false;

  const vinculadosReais = item.advogados.filter((nome) => cadastrados.has(nome.trim()));
  if (vinculadosReais.length > 0) return false;

  const temNomeLegadoSemUsuario = item.advogados.some((nome) => {
    const n = nome.trim();
    return n && !cadastrados.has(n);
  });
  return temNomeLegadoSemUsuario && cadastrados.size === 1 && cadastrados.has(alvo);
}

export function condominioAtivo(item: Condominio) {
  return item.status === "Ativo";
}

/** Nomes dos colaboradores ativos com cargo Advogado (fonte primária para encaminhamentos). */
export function nomesAdvogadosUsuarios(cadastros: { usuarios: Usuario[]; cargos: Cargo[] }): string[] {
  const idsAdvogado = new Set(
    cadastros.cargos.filter((item) => item.nome === "Advogado").map((item) => item.id),
  );
  return [
    ...new Set(
      cadastros.usuarios
        .filter((item) => idsAdvogado.has(item.cargoId) && item.ativo !== false)
        .map((item) => item.nome.trim())
        .filter(Boolean),
    ),
  ].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

/** Advogados que podem ser vinculados ao condomínio (carteira + colaboradores com cargo Advogado). */
export function opcoesAdvogadosResponsaveis(cadastros: { usuarios: Usuario[]; cargos: Cargo[] }) {
  const nomesUsuarios = nomesAdvogadosUsuarios(cadastros);
  return [...new Set([...advogados, ...nomesUsuarios])].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

/**
 * Opções de advogado para encaminhamento jurídico / negociação no condomínio.
 * Prioriza usuários cadastrados cujo nome consta no condomínio; se o vínculo só tiver nomes legados (sem usuário), usa advogados reais do sistema.
 */
export function advogadosResponsaveisCondominio(
  cadastros: { usuarios: Usuario[]; cargos: Cargo[] },
  condominio: Pick<Condominio, "advogados">,
): string[] {
  const cadastrados = new Set(nomesAdvogadosUsuarios(cadastros));
  const vinculados = condominio.advogados
    .map((item) => item.trim())
    .filter((nome) => nome && cadastrados.has(nome));
  if (vinculados.length > 0) {
    return vinculados.sort((a, b) => a.localeCompare(b, "pt-BR"));
  }

  const usuariosAdv = nomesAdvogadosUsuarios(cadastros);
  const temFantasmaLegado = condominio.advogados.some((nome) => {
    const alvo = nome.trim();
    return alvo && !cadastrados.has(alvo);
  });
  if (temFantasmaLegado && usuariosAdv.length === 1) {
    return usuariosAdv;
  }

  return condominio.advogados.map((item) => item.trim()).filter(Boolean);
}

/** Valida nome de advogado para encaminhamento em um condomínio (espelha regra do serviço jurídico). */
export function advogadoPermitidoEncaminhamentoCondominio(
  cadastros: { usuarios: Usuario[]; cargos: Cargo[] },
  condominio: Pick<Condominio, "advogados">,
  nomeAdvogado: string,
): boolean {
  const alvo = nomeAdvogado.trim();
  if (!alvo) return false;
  const opcoes = advogadosResponsaveisCondominio(cadastros, condominio);
  return opcoes.includes(alvo);
}

function unidadeSemResponsavelCobrancaVigente(cadastros: Cadastros, unidadeId: number): boolean {
  return !cadastros.atribuicoesCobranca.some(
    (item) => item.unidadeId === unidadeId && !item.encerradoEm,
  );
}

/**
 * Condomínios do atendente: carteira vigente + condomínios com unidade na fila **sem** negociador
 * (cenário pós-importação — «Iniciar atendimento» assume a carteira).
 */
function idsCondominioEscopoAtendenteCobranca(cadastros: Cadastros, atendenteId: number): Set<number> {
  const ids = new Set(
    unidadesCarteiraVigenteAtendente(cadastros, atendenteId).map((item) => item.condominioId),
  );
  for (const unidade of cadastros.unidades) {
    if (unidade.status === "Inativa") continue;
    if (!unidadeSemResponsavelCobrancaVigente(cadastros, unidade.id)) continue;
    const condominio = cadastros.condominios.find((item) => item.id === unidade.condominioId);
    if (!condominio || condominio.status !== "Ativo") continue;
    if (!unidadeNaFilaCobrancaAtiva(unidade)) continue;
    ids.add(unidade.condominioId);
  }
  return ids;
}

/** Unidades com atribuição de cobrança vigente para o atendente (carteira RE). */
export function unidadesCarteiraVigenteAtendente(cadastros: Cadastros, atendenteId: number): Unidade[] {
  const ids = new Set(
    cadastros.atribuicoesCobranca
      .filter((item) => !item.encerradoEm && item.atendenteId === atendenteId)
      .map((item) => item.unidadeId),
  );
  return cadastros.unidades.filter((item) => ids.has(item.id));
}

export function escopoUnidades(cadastros: Cadastros, usuarioId?: number): Unidade[] {
  const id = idUsuarioEscopo(usuarioId);
  const usuario = cadastros.usuarios.find((item) => item.id === id);
  if (!usuario) {
    return cadastros.unidades;
  }
  const perm = permissoesDoUsuarioComCadastros(id, cadastros);
  if (temPermissao(perm, "usuarios", "criar")) {
    const ids = new Set(escopoCondominios(cadastros, id).map((item) => item.id));
    return cadastros.unidades.filter((item) => ids.has(item.condominioId));
  }
  if (temPermissao(perm, "atendimentos", "ler") && !temPermissao(perm, "juridico", "ler")) {
    return unidadesCarteiraVigenteAtendente(cadastros, id);
  }
  const ids = new Set(escopoCondominios(cadastros, id).map((item) => item.id));
  return cadastros.unidades.filter((item) => ids.has(item.condominioId));
}

/**
 * Unidades de todos os condomínios no escopo (cadastro / listagens).
 * Diferente de `escopoUnidades`: o atendente vê o condomínio inteiro da carteira,
 * não só as unidades com atribuição RE vigente.
 */
export function unidadesDosCondominiosNoEscopo(cadastros: Cadastros, usuarioId?: number): Unidade[] {
  const ids = new Set(escopoCondominios(cadastros, usuarioId).map((item) => item.id));
  return cadastros.unidades.filter((item) => ids.has(item.condominioId));
}

export function escopoCondominios(cadastros: Cadastros, usuarioId?: number): Condominio[] {
  const id = idUsuarioEscopo(usuarioId);
  const usuario = cadastros.usuarios.find((item) => item.id === id);
  if (!usuario) {
    return cadastros.condominios;
  }
  const perm = permissoesDoUsuarioComCadastros(id, cadastros);
  if (temPermissao(perm, "condominios", "editar") || temPermissao(perm, "condominios", "criar")) {
    return cadastros.condominios;
  }
  if (temPermissao(perm, "atendimentos", "ler") && !temPermissao(perm, "juridico", "ler")) {
    const idsCondominio = idsCondominioEscopoAtendenteCobranca(cadastros, id);
    return cadastros.condominios.filter((item) => idsCondominio.has(item.id) && item.status === "Ativo");
  }
  if (temPermissao(perm, "condominios", "ler")) {
    const encaminhamentos = cadastros.encaminhamentosJuridicos ?? [];
    return cadastros.condominios.filter((item) =>
      condominioVinculadoAoAdvogado(cadastros, item, usuario.nome, { encaminhamentos }),
    );
  }
  if (temPermissao(perm, "atendimentos", "ler")) {
    const idsCondominio = idsCondominioEscopoAtendenteCobranca(cadastros, id);
    return cadastros.condominios.filter((item) => idsCondominio.has(item.id) && item.status === "Ativo");
  }
  return [];
}

/**
 * Dados de exibição do colaborador logado (header, saudação).
 * Preferência: cadastro local quando hidratado; senão usa `sessao` (JWT/API),
 * porque Atendente/Advogado não carregam `/api/usuarios` e o catálogo do browser
 * em produção não traz a lista de colaboradores.
 */
export function usuarioSessaoApp(
  cadastros: { usuarios: Usuario[]; cargos: Cargo[] },
  userId?: number,
  sessao?: { nome?: string; cargoId?: number } | null,
) {
  if (userId == null) {
    return { name: "", initials: "…", menuSubtitle: "", avatarUrl: null as string | null };
  }
  const usuario = cadastros.usuarios.find((item) => item.id === userId);
  if (usuario) {
    const cargo = cadastros.cargos.find((item) => item.id === usuario.cargoId);
    return {
      name: usuario.nome,
      initials: iniciaisNome(usuario.nome),
      menuSubtitle: cargo?.nome ?? "",
      avatarUrl: usuario.avatar?.trim() ? usuario.avatar : null,
    };
  }

  const nomeSessao = sessao?.nome?.trim() ?? "";
  if (nomeSessao) {
    const cargoId = sessao?.cargoId;
    const cargo =
      cargoId != null ? cadastros.cargos.find((item) => item.id === cargoId) : undefined;
    return {
      name: nomeSessao,
      initials: iniciaisNome(nomeSessao),
      menuSubtitle: cargo?.nome ?? "",
      avatarUrl: null as string | null,
    };
  }

  return { name: "—", initials: "—", menuSubtitle: "", avatarUrl: null as string | null };
}

export function debitoEmAberto(item: { status: string }) {
  return item.status === "Pendente" || item.status === "Vencido";
}

const ALIASES_SITUACAO_INADIMPLENCIA: Record<string, (typeof situacoesInadimplencia)[number]> = {
  [CODIGO_SITUACAO_INADIMPLENCIA_PRESCRITA]: SITUACAO_INADIMPLENCIA_PRESCRITA,
  Prescrita: SITUACAO_INADIMPLENCIA_PRESCRITA,
  "Unidade prescrita": SITUACAO_INADIMPLENCIA_PRESCRITA,
};

export function situacaoInadimplenciaDebito(item: { situacaoInadimplencia?: string }) {
  const raw = item.situacaoInadimplencia?.trim();
  if (!raw) return SITUACAO_INADIMPLENCIA_ATIVA;
  return ALIASES_SITUACAO_INADIMPLENCIA[raw] ?? (raw as (typeof situacoesInadimplencia)[number]);
}

export function debitoPrescrito(item: { situacaoInadimplencia?: string }) {
  return situacaoInadimplenciaDebito(item) === SITUACAO_INADIMPLENCIA_PRESCRITA;
}

/** Débito em aberto ainda elegível para cobrança operacional (exclui prescrição jurídica). */
export function debitoEmAbertoOperacional(
  item: Pick<Debito, "status" | "situacaoInadimplencia" | "situacaoOperacional">,
) {
  const sit = item.situacaoOperacional?.trim();
  if (sit) {
    return sit === "Em aberto" || sit === "Em negociação";
  }
  return debitoEmAberto(item) && !debitoPrescrito(item);
}

type DebtBalanceFields = Pick<
  Debito,
  "valorAtualizado" | "valor" | "valorOriginal" | "juros" | "multa" | "correcao" | "honorarios"
>;

function numeroMonetarioDebito(valor: string | undefined): number {
  const raw = (valor ?? "").trim();
  if (!raw) return 0;
  const n = Number(raw.replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

/** Mesma regra do Anexo I / relatório em aberto (soma dos componentes gravados). */
export function totalComposicaoDebitoGravada(
  item: Pick<Debito, "valorOriginal" | "valor" | "juros" | "multa" | "correcao" | "honorarios">,
): number {
  const valor = numeroMonetarioDebito(item.valorOriginal) || numeroMonetarioDebito(item.valor);
  return (
    valor +
    numeroMonetarioDebito(item.juros) +
    numeroMonetarioDebito(item.multa) +
    numeroMonetarioDebito(item.correcao) +
    numeroMonetarioDebito(item.honorarios)
  );
}

function saldoCanonicoSemComposicao(item: Pick<Debito, "valorAtualizado" | "valor" | "valorOriginal">): string {
  for (const campo of [item.valorAtualizado, item.valor, item.valorOriginal]) {
    const raw = (campo ?? "").trim();
    if (!raw) continue;
    const n = Number(raw.replace(",", "."));
    if (Number.isFinite(n)) return raw.replace(",", ".");
  }
  return "";
}

/**
 * Saldo para totais, proposta e fila.
 * Usa `valorAtualizado` quando reflete o total; se houver juros/multa/correção/honorários gravados
 * e o saldo canônico for menor que a composição, prevalece a soma dos componentes (como na tabela Em aberto).
 */
export function persistedDebtBalance(item: DebtBalanceFields): string {
  const composicao = totalComposicaoDebitoGravada(item);
  const canon = saldoCanonicoSemComposicao(item);
  if (composicao > 0) {
    const canonNum = canon ? Number(canon) : 0;
    if (!canon || composicao > canonNum + 0.009) {
      return composicao.toFixed(2);
    }
  }
  return canon;
}

export function persistedDebtBalanceAmount(item: DebtBalanceFields): number {
  const canon = persistedDebtBalance(item);
  if (!canon) return 0;
  const n = Number(canon);
  return Number.isFinite(n) ? n : 0;
}

/** Soma em centavos dos saldos persistidos (valor atualizado → valor → original). */
export function somaSaldosDebitosCentavos(debitos: readonly DebtBalanceFields[]): number {
  return debitos.reduce((sum, item) => sum + Math.round(persistedDebtBalanceAmount(item) * 100), 0);
}

function honorariosDebitoCentavos(item: Pick<Debito, "honorarios">): number {
  const raw = (item.honorarios ?? "").trim();
  if (!raw) return 0;
  const n = Number(raw.replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

/** Soma em centavos dos honorários dos débitos (entrada padrão na negociação). */
export function somaHonorariosDebitosCentavos(debitos: readonly Pick<Debito, "honorarios">[]): number {
  return debitos.reduce((sum, item) => sum + honorariosDebitoCentavos(item), 0);
}

/** Unidade quitada permanece consultável, mas não entra na fila operacional de cobrança. */
const SITUACOES_FILA_COBRANCA_ATIVA = new Set<string>(["Em cobrança", "Em acordo", "Notificada", "Ajuizada"]);

export function unidadeNaFilaCobrancaAtiva(item: { situacao?: string }) {
  return SITUACOES_FILA_COBRANCA_ATIVA.has(situacaoCobrancaUnidade(item));
}

/** Indica se a listagem deve tratar a unidade como inadimplente (débito em aberto na listagem). */
export function unidadeComDebitoOperacional(item: { situacao?: string }, temDebitoVencidoAberto: boolean) {
  if (!temDebitoVencidoAberto) return false;
  const situacao = situacaoCobrancaUnidade(item);
  if (situacao === "Quitada") return false;
  return true;
}

/** Situações de cobrança da unidade que deixaram de existir (migradas para o débito). */
const SITUACOES_COBRANCA_UNIDADE_LEGADO = new Set(["Unidade prescrita", "PRESCRITA", "Prescrita"]);

export function situacaoCobrancaUnidade(item: { situacao?: string }) {
  const raw = item.situacao?.trim();
  if (!raw || raw === "Regular") return SITUACAO_COBRANCA_PADRAO;
  if (SITUACOES_COBRANCA_UNIDADE_LEGADO.has(raw)) return SITUACAO_COBRANCA_PADRAO;
  return raw;
}

export function debitoAbertoNaData(
  item: { status: string; dataVencimento: string; dataPagamento: string; descricao?: string },
  dataBase: string,
) {
  if (item.status === "Cancelado") return false;
  const vencimentoFuturoNaDataBase = Boolean(item.dataVencimento && item.dataVencimento > dataBase);
  if (!item.dataVencimento || vencimentoFuturoNaDataBase) {
    if (
      vencimentoFuturoNaDataBase &&
      item.descricao?.trim() &&
      debitoEhParcelaAcordoInadimplida({ descricao: item.descricao }) &&
      item.status !== "Pago"
    ) {
      return true;
    }
    return false;
  }
  if (item.status === "Pago" && item.dataPagamento && item.dataPagamento <= dataBase) return false;
  return true;
}

export function debitoAbertoOperacionalNaData(
  item: Pick<Debito, "status" | "dataVencimento" | "dataPagamento" | "situacaoInadimplencia">,
  dataBase: string,
) {
  return debitoAbertoNaData(item, dataBase) && !debitoPrescrito(item);
}

export function acimaDoLimite(dias: number, limite = LIMITE_AMIGAVEL_DIAS) {
  return dias >= limite;
}

export function dataCorteLimite(dataBase: string, limite = LIMITE_AMIGAVEL_DIAS) {
  const data = new Date(`${dataBase}T00:00:00`);
  if (Number.isNaN(data.getTime())) return "";
  data.setDate(data.getDate() - limite);
  const pad = (parte: number) => String(parte).padStart(2, "0");
  return `${data.getFullYear()}-${pad(data.getMonth() + 1)}-${pad(data.getDate())}`;
}

export function grupoDebito(descricao: string) {
  const texto = descricao.toLocaleLowerCase("pt-BR");
  if (
    texto.includes("cota") ||
    texto.includes("fundo de reserva") ||
    texto.includes("taxa condominial") ||
    texto.includes("taxa de condominio") ||
    texto.includes("taxa fundo de reserva")
  ) {
    return "Cota ordinária";
  }
  if (texto.includes("taxa extra") || texto.includes("rateio extra") || texto.includes("limpeza de terreno")) return "Taxa extra";
  if (
    texto.includes("acordo") ||
    texto.includes("honorário") ||
    texto.includes("honorario") ||
    texto.includes("extrajudicial") ||
    texto.includes("parcelamento") ||
    texto.includes("confissão") ||
    texto.includes("confissao") ||
    texto.includes("renegoci")
  ) {
    return "Acordo";
  }
  if (texto.includes("infra")) return "Multa por infração";
  return "Outros";
}

/** Juros, multas, atualização, honorários etc. — não são a linha principal da parcela de acordo. */
export function debitoEhComplementoEncargoAcordo(descricao: string): boolean {
  const desc = (descricao ?? "").trim().toLocaleLowerCase("pt-BR");
  if (!desc) return true;
  return /\b(juros|multas?|atualiza|honorár|honorar|correção|correcao|taxa de cobrança)\b/.test(desc);
}

/** Linha principal de parcela de acordo inadimplida na composição (relatório / minuta / disparo). */
export function debitoEhParcelaAcordoInadimplida(debito: Pick<Debito, "descricao">): boolean {
  const bruta = (debito.descricao ?? "").trim();
  if (!bruta || debitoEhComplementoEncargoAcordo(bruta)) return false;
  const norm = bruta.toLocaleLowerCase("pt-BR");
  if (norm === "acordo" || /^acordo\b/.test(norm)) return true;
  if (/\bparcela\b/.test(norm) && /\bacordo\b/.test(norm)) return true;
  if (grupoDebito(bruta) === "Acordo") return true;
  return false;
}

export function debitoEhTaxaCondominialDisparo(debito: Pick<Debito, "descricao">): boolean {
  const grupo = grupoDebito(debito.descricao ?? "");
  return grupo === "Cota ordinária" || grupo === "Taxa extra";
}

export function diasDeAtraso(vencimento: string, dataBase = hojeIso()) {
  if (!vencimento || !dataBase) return 0;
  const inicio = Date.parse(`${vencimento}T00:00:00`);
  const fim = Date.parse(`${dataBase}T00:00:00`);
  if (Number.isNaN(inicio) || Number.isNaN(fim)) return 0;
  return Math.floor((fim - inicio) / 86_400_000);
}

export function situacaoRetorno(data: string, hoje = hojeIso()) {
  if (!data) return "";
  const dataDia = data.slice(0, 10);
  if (dataDia < hoje) return "atrasado" as const;
  if (dataDia === hoje) return "hoje" as const;
  const limite = new Date(`${hoje}T00:00:00`);
  limite.setDate(limite.getDate() + 7);
  const alvo = new Date(`${dataDia}T00:00:00`);
  if (alvo.getTime() <= limite.getTime()) return "semana" as const;
  return "agendado" as const;
}

export function retornoPendente(item: {
  status: string;
  dataProximaAcao: string;
  retornoConcluidoEm?: string;
}) {
  if (item.retornoConcluidoEm?.trim()) return false;
  if (item.status === "Resolvido" || !item.dataProximaAcao) return false;
  const situacao = situacaoRetorno(item.dataProximaAcao);
  return situacao === "atrasado" || situacao === "hoje" || situacao === "semana";
}

export function proximoNumero(ids: number[]) {
  return ids.reduce((max, id) => Math.max(max, id), 0) + 1;
}

export function nomeCondominio(id: number, cadastros?: Cadastros) {
  if (!cadastros) return "—";
  return cadastros.condominios.find((item) => item.id === id)?.nome ?? "—";
}

/** Nome sem o prefixo «Condomínio» / «CONDOMINIO:» — útil em cabeçalhos estreitos. */
export function nomeCondominioSemPrefixoRotulo(nome: string): string {
  const t = nome.trim();
  if (!t) return t;
  const aposRotulo = t.match(/^condom[ií]nio\s*:\s*(.+)$/i);
  if (aposRotulo?.[1]?.trim()) return aposRotulo[1].trim();
  const aposPalavra = t.match(/^condom[ií]nio\s+(?!21\b)(.+)$/i);
  if (aposPalavra?.[1]?.trim()) return aposPalavra[1].trim();
  return t;
}

export function nomeUsuario(id: number | string, cadastros?: Cadastros) {
  const numeric = Number(id);
  if (!id || Number.isNaN(numeric) || !cadastros) return "—";
  return cadastros.usuarios.find((item) => item.id === numeric)?.nome ?? "—";
}

export function nomeUnidade(id: number | string, cadastros?: Cadastros) {
  const numeric = Number(id);
  if (!id || Number.isNaN(numeric) || !cadastros) return "—";
  const unidade = cadastros.unidades.find((item) => item.id === numeric);
  if (!unidade) return "—";
  return `${nomeCondominio(unidade.condominioId, cadastros)} · ${unidade.identificacao}`;
}

function normalizarTextoBusca(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function semZerosEsquerda(token: string): string {
  return /^\d+$/.test(token) ? token.replace(/^0+(?=\d)/, "") : token;
}

/** Compara termo de busca ignorando acentos, separadores (`203 01` ≡ `203-01`) e zeros à esquerda em tokens numéricos. */
export function correspondeBuscaTexto(
  termo: string,
  campos: {
    unidade?: Pick<Unidade, "identificacao" | "bloco"> | null;
    condominio?: string;
    responsaveis?: string[];
    referencia?: string;
    extras?: Array<string | null | undefined>;
  },
): boolean {
  const bruto = termo.trim();
  if (!bruto) return true;
  const queryNorm = normalizarTextoBusca(bruto);
  if (!queryNorm) return false;

  const identNorm = normalizarTextoBusca(campos.unidade?.identificacao ?? "");
  const blocoBruto = campos.unidade?.bloco?.trim() ?? "";
  const blocoNorm = /^[-—–]$/.test(blocoBruto) ? "" : normalizarTextoBusca(blocoBruto);
  const blocoDistinto = Boolean(blocoNorm) && !identNorm.includes(blocoNorm);
  const condoNorm = normalizarTextoBusca(campos.condominio ?? "");
  const respNorm = normalizarTextoBusca((campos.responsaveis ?? []).join(" "));
  const extrasNorm = normalizarTextoBusca((campos.extras ?? []).filter(Boolean).join(" "));
  const refBruta = (campos.referencia ?? "").trim().toLocaleLowerCase("pt-BR");
  const refNorm = normalizarTextoBusca(campos.referencia ?? "");

  const textoCompleto = [
    condoNorm,
    identNorm,
    blocoDistinto ? `${identNorm} ${blocoNorm}`.trim() : "",
    blocoDistinto ? `${blocoNorm} ${identNorm}`.trim() : "",
    respNorm,
    extrasNorm,
    refNorm,
  ]
    .filter(Boolean)
    .join(" · ");
  if (textoCompleto.includes(queryNorm)) return true;

  const queryCompacta = queryNorm.replace(/\s+/g, "");
  if (queryCompacta.length >= 2) {
    const variantesUnidade = [
      identNorm.replace(/\s+/g, ""),
      blocoDistinto ? `${identNorm}${blocoNorm}`.replace(/\s+/g, "") : "",
      blocoDistinto ? `${blocoNorm}${identNorm}`.replace(/\s+/g, "") : "",
    ].filter(Boolean);
    const soDigitos = /^\d+$/.test(queryCompacta);
    if (
      variantesUnidade.some((v) =>
        soDigitos ? v === queryCompacta : v === queryCompacta || v.startsWith(queryCompacta),
      )
    ) {
      return true;
    }
  }

  const queryBrutaTokens = bruto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .split(/\s+/)
    .filter(Boolean);
  const palavras = [condoNorm, identNorm, blocoNorm, respNorm, extrasNorm]
    .filter(Boolean)
    .join(" ")
    .split(" ")
    .filter(Boolean);

  return queryBrutaTokens.every((rawToken) => {
    if (refBruta && (rawToken.includes("/") || rawToken.length >= 4) && refBruta.includes(rawToken)) {
      return true;
    }
    const subTokens = normalizarTextoBusca(rawToken).split(" ").filter(Boolean);
    if (subTokens.length === 0) return true;
    return subTokens.every((tok) => {
      if (/^\d+$/.test(tok)) {
        const tokSemZero = semZerosEsquerda(tok);
        return palavras.some((p) =>
          /^\d+$/.test(p) ? semZerosEsquerda(p) === tokSemZero : p.includes(tok),
        );
      }
      return palavras.some((p) => p.includes(tok));
    });
  });
}

export function nomeResponsavel(id: number | string, cadastros?: Cadastros) {
  const numeric = Number(id);
  if (!id || Number.isNaN(numeric) || !cadastros) return "—";
  return cadastros.responsaveis.find((item) => item.id === numeric)?.nome ?? "—";
}

export function nomeCargo(id: number, cadastros?: Cadastros) {
  if (!cadastros) return "—";
  return cadastros.cargos.find((item) => item.id === id)?.nome ?? "—";
}

import { Atendimento, AtribuicaoCobranca, Auditoria, Cargo, Condominio, Debito, DecisaoProximoPassoNegociacao, DocumentoJuridico, EncaminhamentoJuridico, Importacao, NotificacaoFalha, NotificacaoInterna, PagamentoAcordo, ParcelaAcordo, PropostaNegociacao, Responsavel, Unidade, Usuario, Vinculo } from "@/data/catalogo";
import { parseIssuedAmountsJson } from "@/lib/condominios/issued-amounts";
import type {
  acordo_parcela,
  acordo_pagamento,
  atendimento,
  atribuicao_cobranca,
  condominio,
  debito,
  documento_juridico,
  encaminhamento_juridico,
  falha_notificacao,
  importacao,
  log_auditoria,
  negociacao_proximo_passo,
  notificacao_interna,
  proposta_negociacao,
  cargo,
  responsavel,
  unidade,
  unidade_responsavel,
  usuario,
} from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import {
  instantParaIsoDataHoraOperacional,
  instantParaIsoDataOperacional,
  isoOperacionalParaInstant,
} from "@/lib/datetime/fuso-operacional";

const ISO_COM_FUSO = /[zZ]$|[+-]\d{2}:\d{2}$/;

function money(value: Decimal | null | undefined): string {
  if (value === null || value === undefined) return "";
  return value.toFixed(2);
}

export function isoDate(value: Date | null | undefined): string {
  if (!value) return "";
  return instantParaIsoDataOperacional(value);
}

function isoDateTime(value: Date | null | undefined): string {
  if (!value) return "";
  return instantParaIsoDataHoraOperacional(value, "min");
}

export function mapRoleToCargo(row: cargo): Cargo {
  return {
    id: row.id,
    nome: row.nome ?? "",
    descricao: row.descricao ?? "",
    permissaoJson: row.permissao_json ?? "{}",
    ativo: row.ativo,
  };
}

export function mapUserToUsuario(row: usuario): Usuario {
  const ultimoAcessoEm = isoDateTime(row.ultimo_acesso_em);
  return {
    id: row.id,
    codigo: row.codigo,
    ...(row.codigo_re ? { codigoRe: row.codigo_re } : {}),
    cargoId: row.cargo_id ?? 0,
    nome: row.nome ?? "",
    telefone: row.telefone ?? "",
    email: row.email ?? "",
    senha: row.senha ?? "",
    avatar: row.foto_perfil,
    ativo: row.ativo,
    ...(ultimoAcessoEm ? { ultimoAcessoEm } : {}),
  };
}

export function mapCondominiumToCondominio(row: condominio): Condominio {
  let advogados: string[] = [];
  try {
    const parsed = JSON.parse(row.advogados_json ?? "[]");
    advogados = Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    advogados = [];
  }
  return {
    id: row.id,
    nome: row.nome ?? "",
    identificadorExterno: row.identificador_externo ?? "",
    cnpjCredor: row.cnpj_credor ?? "",
    status: row.situacao === "Inativo" ? "Inativo" : "Ativo",
    advogados,
    administradora: row.administradora ?? "",
    estado: row.estado ?? "",
    cidade: row.cidade ?? "",
    cep: row.cep ?? "",
    logradouro: row.logradouro ?? "",
    numero: row.numero ?? "",
    complemento: row.complemento ?? "",
    observacao: row.observacao ?? "",
    delinquencyTrackingDays: row.dias_rastreamento_inadimplencia ?? null,
    issuedAmountsByMonth: parseIssuedAmountsJson(row.valores_emitidos_json),
    disparoWhatsappAtivo: row.disparo_whatsapp_ativo === true,
    disparoWhatsappConnectionId: row.disparo_whatsapp_connection_id ?? null,
  };
}

export function mapUnitToUnidade(row: unidade): Unidade {
  return {
    id: row.id,
    condominioId: row.condominio_id,
    identificacao: row.identificacao,
    bloco: row.bloco ?? "",
    tipo: row.tipo,
    status: row.situacao_unidade,
    situacao: row.situacao,
  };
}

export function mapResponsibleToResponsavel(row: responsavel): Responsavel {
  return {
    id: row.id,
    nome: row.nome,
    cpfCnpj: row.cpf_cnpj,
    tipoPessoa: row.tipo_pessoa,
    telefone: row.telefone ?? "",
    whatsapp: row.telefone_whatsapp ?? "",
    email: row.email ?? "",
    endereco: row.endereco ?? "",
    observacoes: row.observacoes ?? "",
  };
}

export function mapUnitLinkToVinculo(row: unidade_responsavel): Vinculo {
  return {
    id: row.id,
    unidadeId: row.unidade_id,
    responsavelId: row.responsavel_id,
    tipoVinculo: row.tipo_vinculo,
    principal: Boolean(row.principal),
    observacoes: row.observacoes ?? "",
  };
}

export function mapDebtToDebito(row: debito): Debito {
  return {
    id: row.id,
    condominioId: row.condominio_id,
    unidadeId: row.unidade_id,
    referencia: row.referencia,
    descricao: row.descricao ?? "",
    dataVencimento: isoDate(row.data_vencimento),
    valor: money(row.valor),
    valorOriginal: money(row.valor_original),
    multa: money(row.multa),
    juros: money(row.juros),
    correcao: money(row.correcao),
    honorarios: money(row.honorarios),
    valorAtualizado: money(row.valor_atualizado),
    status: row.situacao,
    dataPagamento: isoDate(row.data_pagamento),
    valorPago: money(row.valor_pago),
    origem: row.origem ?? "",
    identificadorExterno: row.identificador_externo ?? "",
    atualizadoEm: isoDateTime(row.atualizado_em),
    fonteValores: row.fonte_valores === "manual" ? "manual" : "origem",
    situacaoInadimplencia: row.situacao_inadimplencia,
    usuarioPrescricaoId: row.usuario_prescricao_id ?? null,
    prescritoEm: isoDateTime(row.prescrito_em),
    justificativaPrescricao: row.justificativa_prescricao ?? "",
    situacaoOperacional: row.situacao_operacional ?? "Em aberto",
    situacaoOperacionalAlteradaEm: isoDateTime(row.situacao_operacional_alterada_em),
    usuarioSituacaoOperacionalId: row.usuario_situacao_operacional_id ?? null,
  };
}

export function mapImportToImportacao(row: importacao): Importacao {
  return {
    id: row.id,
    processoId: row.processo_id ?? undefined,
    origem: row.origem ?? "",
    tipo: row.tipo,
    arquivo: row.arquivo ?? "",
    status: row.situacao,
    quantidadeRegistros: String(row.quantidade_registros ?? 0),
    quantidadeImportados: String(row.quantidade_importados ?? 0),
    quantidadeAtualizados: String(row.quantidade_atualizados ?? 0),
    quantidadeIgnorados: String(row.quantidade_ignorados ?? 0),
    quantidadeErros: String(row.quantidade_erros ?? 0),
    observacaoInterna: row.observacao_interna ?? "",
    usuarioId: row.usuario_id,
    iniciadoEm: row.iniciado_em ? isoDateTime(row.iniciado_em) : undefined,
    usuarioAprovacaoId: row.usuario_aprovacao_id,
    aprovadoEm: row.aprovado_em ? isoDateTime(row.aprovado_em) : null,
    dataImportacao: isoDateTime(row.data_importacao),
  };
}

export function mapAuditToAuditoria(row: log_auditoria): Auditoria {
  return {
    id: row.id,
    usuarioId: row.usuario_id === null || row.usuario_id === undefined ? "" : String(row.usuario_id),
    entidade: row.entidade,
    registroId: row.registro_id ?? "",
    acao: row.acao,
    dadosAnteriores: row.dados_anteriores ?? "",
    dadosNovos: row.dados_novos ?? "",
    camposAlterados: row.campos_alterados ?? "",
    ip: row.ip ?? "",
    userAgent: row.agente_usuario ?? "",
    dataHora: isoDateTime(row.data_hora),
  };
}

export function mapAssignmentToAtribuicao(row: atribuicao_cobranca): AtribuicaoCobranca {
  return {
    id: row.id,
    unidadeId: row.unidade_id,
    atendenteId: row.atendente_id,
    atribuidoPorId: row.atribuido_por_id,
    atribuidoEm: isoDateTime(row.atribuido_em),
    encerradoEm: row.encerrado_em ? isoDateTime(row.encerrado_em) : null,
    motivo: row.motivo ?? "",
    anteriorAtendenteId: row.anterior_atendente_id,
  };
}

export function mapTicketToAtendimento(row: atendimento): Atendimento {
  return {
    id: row.id,
    unidadeId: String(row.unidade_id),
    responsavelId: row.responsavel_id === null || row.responsavel_id === undefined ? "" : String(row.responsavel_id),
    usuarioId: row.usuario_id,
    dataHora: isoDateTime(row.data_hora),
    canal: row.canal ?? "",
    respondeu: row.respondeu ?? "",
    motivo: row.motivo ?? "",
    assunto: row.assunto ?? "",
    descricao: row.descricao ?? "",
    status: row.situacao,
    dataProximaAcao: row.data_proxima_acao ? isoDateTime(row.data_proxima_acao) : "",
    proximaAcao: row.proxima_acao ?? "",
    retornoConcluidoEm: row.retorno_concluido_em ? isoDateTime(row.retorno_concluido_em) : "",
    retornoConcluidoPorId: row.retorno_concluido_por_id,
  };
}

function parseDebtIds(raw: string | null | undefined): number[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(Number).filter((n) => Number.isFinite(n));
  } catch {
    return [];
  }
}

export function mapProposalToProposta(row: proposta_negociacao): PropostaNegociacao {
  return {
    id: row.id,
    condominioId: row.condominio_id,
    unidadeId: row.unidade_id,
    usuarioId: row.usuario_id,
    criadoEm: isoDateTime(row.criado_em),
    status: row.situacao,
    valorProposto: money(row.valor_proposto),
    valorEntrada: money(row.valor_entrada),
    observacoes: row.observacoes ?? "",
    debitoIds: parseDebtIds(row.debito_ids_json),
    acordoConfirmadoEm: row.acordo_confirmado_em ? isoDateTime(row.acordo_confirmado_em) : "",
    acordoConfirmadoPorId: row.acordo_confirmado_por_id,
    termosAprovados: row.termos_aprovados ?? "",
    advogadoResponsavelId: row.advogado_responsavel_id ?? null,
    valorDividaOriginal: row.valor_divida_original != null ? money(row.valor_divida_original) : "",
    valorDividaAtualizada: row.valor_divida_atualizada != null ? money(row.valor_divida_atualizada) : "",
    quantidadeParcelas: row.quantidade_parcelas ?? null,
    valoresDefinidosPorId: row.valores_definidos_por_id ?? null,
    valoresAprovadosPorId: row.valores_aprovados_por_id ?? null,
    filaNegociacaoEm: row.fila_negociacao_em ? isoDateTime(row.fila_negociacao_em) : "",
    filaNegociacaoPorId: row.fila_negociacao_por_usuario_id ?? null,
    assuncaoJuridicaEm: row.assuncao_juridica_em ? isoDateTime(row.assuncao_juridica_em) : "",
    assuncaoJuridicaPorId: row.assuncao_juridica_por_usuario_id ?? null,
    encaminhamentoJuridicoAssuncaoId: row.assuncao_juridica_encaminhamento_id ?? "",
    documentsSentAt: row.documentos_enviados_em ? isoDateTime(row.documentos_enviados_em) : "",
    documentsSentById: row.documentos_enviados_por_id ?? null,
    confirmationAt: row.confirmacao_em ? isoDateTime(row.confirmacao_em) : "",
    confirmationById: row.confirmacao_por_id ?? null,
    condoBoletosSentAt: row.boletos_condominio_enviados_em ? isoDateTime(row.boletos_condominio_enviados_em) : "",
    condoBoletosSentById: row.boletos_condominio_enviados_por_id ?? null,
    forwardedAt: row.encaminhado_em ? isoDateTime(row.encaminhado_em) : "",
    forwardedById: row.encaminhado_por_id ?? null,
    homologatedAt: row.homologado_em ? isoDateTime(row.homologado_em) : "",
    homologatedById: row.homologado_por_id ?? null,
    minutaGoogleDocumentId: row.minuta_id_documento_google?.trim() ?? "",
    minutaGoogleDocumentEm: row.minuta_google_document_em ? isoDateTime(row.minuta_google_document_em) : "",
    minutaClicksignEnvelopeId: row.minuta_clicksign_envelope_id?.trim() ?? "",
    minutaClicksignDocumentoId: row.minuta_clicksign_documento_id?.trim() ?? "",
    minutaClicksignSignerDevedorId: row.minuta_clicksign_signer_devedor_id?.trim() ?? "",
    minutaClicksignSignerEscritorioId: row.minuta_clicksign_signer_escritorio_id?.trim() ?? "",
    minutaClicksignLinkDevedor: row.minuta_clicksign_link_devedor?.trim() ?? "",
    minutaClicksignLinkEscritorio: row.minuta_clicksign_link_escritorio?.trim() ?? "",
    minutaClicksignEnviadoEm: row.minuta_clicksign_enviado_em ? isoDateTime(row.minuta_clicksign_enviado_em) : "",
  };
}

export function mapNextStepDecisionToDecisao(row: negociacao_proximo_passo): DecisaoProximoPassoNegociacao {
  return {
    id: row.id,
    propostaId: row.proposta_id,
    condominioId: row.condominio_id,
    unidadeId: row.unidade_id,
    usuarioId: row.usuario_id,
    decididoEm: isoDateTime(row.decidido_em),
    acao: row.acao as DecisaoProximoPassoNegociacao["acao"],
    destinoAnalise: (row.alvo_analise ?? "") as DecisaoProximoPassoNegociacao["destinoAnalise"],
    destinoRotulo: row.rotulo_destino,
    responsavelUsuarioId: row.usuario_responsavel_id ?? null,
    encaminhamentoJuridicoId: row.encaminhamento_juridico_id ?? "",
    observacoes: row.observacoes ?? "",
    idempotencyKey: row.chave_idempotencia,
  };
}

export function mapInstallmentToParcela(row: acordo_parcela): ParcelaAcordo {
  return {
    id: row.id,
    propostaId: row.proposta_id,
    condominioId: row.condominio_id,
    unidadeId: row.unidade_id,
    numero: row.numero,
    valorPrevisto: money(row.valor_previsto),
    vencimentoEm: isoDate(row.vencimento_em),
    criadoEm: isoDateTime(row.criado_em),
    criadoPorId: row.criado_por_id,
    canceladoEm: row.cancelado_em ? isoDateTime(row.cancelado_em) : "",
  };
}

export function mapPaymentToPagamento(row: acordo_pagamento): PagamentoAcordo {
  return {
    id: row.id,
    propostaId: row.proposta_id,
    parcelaId: row.parcela_id,
    unidadeId: row.unidade_id,
    valor: money(row.valor),
    dataPagamento: isoDateTime(row.data_pagamento),
    referenciaComprovante: row.referencia_comprovante ?? "",
    confirmacao: row.confirmacao,
    criadoEm: isoDateTime(row.criado_em),
    registradoPorId: row.registrado_por_id,
  };
}

export function mapReferralToEncaminhamento(row: encaminhamento_juridico): EncaminhamentoJuridico {
  return {
    id: row.id,
    condominioId: row.condominio_id,
    unidadeId: row.unidade_id,
    usuarioId: row.usuario_id,
    encaminhadoEm: isoDateTime(row.encaminhado_em),
    status: row.situacao,
    advogadoResponsavel: row.advogado_responsavel,
    observacoes: row.observacoes ?? "",
    debitoIds: parseDebtIds(row.debito_ids_json),
    resumoContexto: row.resumo_contexto ?? "",
    atualizadoEm: isoDateTime(row.atualizado_em),
    atualizadoPorId: row.atualizado_por_id,
  };
}

export function mapLegalDocToDocumento(row: documento_juridico): DocumentoJuridico {
  return {
    id: row.id,
    encaminhamentoId: row.encaminhamento_id,
    titulo: row.titulo,
    descricao: row.descricao ?? "",
    referenciaArquivo: row.referencia_arquivo ?? "",
    registradoEm: isoDateTime(row.registrado_em),
    registradoPorId: row.registrado_por_id,
  };
}

export function mapNotificationToNotificacao(row: notificacao_interna): NotificacaoInterna {
  return {
    id: row.id,
    chaveIdempotencia: row.chave_idempotencia,
    evento: row.evento as NotificacaoInterna["evento"],
    destinatarioId: row.destinatario_id,
    titulo: row.titulo,
    descricao: row.descricao ?? "",
    entidadeTipo: row.entidade_tipo as NotificacaoInterna["entidadeTipo"],
    registroId: row.registro_id,
    unidadeId: row.unidade_id ?? 0,
    condominioId: row.condominio_id,
    criadoEm: isoDateTime(row.criado_em),
    lidaEm: row.lida_em ? isoDateTime(row.lida_em) : null,
  };
}

export function mapNotificationFailureToFalha(row: falha_notificacao): NotificacaoFalha {
  return {
    id: row.id,
    chaveIdempotencia: row.chave_idempotencia,
    evento: row.evento,
    destinatarioId: row.destinatario_id,
    erro: row.erro,
    ocorridoEm: isoDateTime(row.ocorrido_em),
  };
}

export function decimalFromString(value: string | number | null | undefined): Decimal | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return null;
  return new Decimal(n.toFixed(2));
}

export function dateFromIsoDate(value: string | null | undefined): Date | null {
  if (!value?.trim()) return null;
  const raw = value.includes("T") ? value.slice(0, 10) : value.slice(0, 10);
  const d = new Date(`${raw}T12:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function dateFromIsoDateTime(value: string | null | undefined): Date | null {
  if (!value?.trim()) return null;
  const trimmed = value.trim();
  if (!trimmed.includes("T")) return dateFromIsoDate(trimmed);
  const d = ISO_COM_FUSO.test(trimmed) ? new Date(trimmed) : isoOperacionalParaInstant(trimmed);
  return Number.isNaN(d.getTime()) ? null : d;
}
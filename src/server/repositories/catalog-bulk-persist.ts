import { AtribuicaoCobranca, Auditoria, Condominio, Debito, Importacao, Responsavel, Unidade, Vinculo } from "@/data/catalogo";
import type { CadastrosGravacaoImportacao, EscopoPersistenciaImportacao } from "@/lib/importacao-centro/types";
import { serializeIssuedAmountsJson } from "@/lib/condominios/issued-amounts";
import { dateFromIsoDate, dateFromIsoDateTime, decimalFromString } from "@/lib/db/mappers";
import { bumpPgAutoIncrementSequence, type OperationalIncrementTable } from "@/lib/db/pg-sequence";
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import { registrarErroSistema } from "@/server/lib/log-sistema";

type Tx = Prisma.TransactionClient;

function databaseUrlConfigured(): string | null {
  const url = process.env.DATABASE_URL?.trim();
  return url || null;
}

function intOrNull(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

function trimText(value: string | null | undefined): string | null {
  const t = value?.trim();
  return t ? t : null;
}

function requiredDueDate(value: string | null | undefined): Date {
  return dateFromIsoDate(value) ?? new Date("1970-01-01T12:00:00.000Z");
}

function requiredDateTime(value: string | null | undefined): Date {
  return dateFromIsoDateTime(value) ?? new Date();
}

async function bumpAutoIncrementSequence(tx: Tx, table: OperationalIncrementTable, column = "id"): Promise<void> {
  await bumpPgAutoIncrementSequence(tx, table, column);
}

export async function postgresCatalogoDisponivel(): Promise<boolean> {
  if (!databaseUrlConfigured()) return false;
  try {
    const rows = await prisma.$queryRaw<
      Array<{ debito: string | null; importacao: string | null; atendimento: string | null; configuracao_app: string | null }>
    >`
      SELECT
        to_regclass('public.debito') AS debito,
        to_regclass('public.importacao') AS importacao,
        to_regclass('public.atendimento') AS atendimento,
        to_regclass('public.configuracao_app') AS configuracao_app
    `;
    const row = rows[0];
    return Boolean(row?.debito && row?.importacao && row?.atendimento && row?.configuracao_app);
  } catch {
    return false;
  }
}

async function upsertCondominiums(tx: Tx, condominios: Condominio[]): Promise<void> {
  for (const item of condominios) {
    await tx.condominio.upsert({
      where: { id: item.id },
      create: {
        id: item.id,
        nome: item.nome,
        identificador_externo: trimText(item.identificadorExterno),
        situacao: item.status === "Inativo" ? "Inativo" : "Ativo",
        advogados_json: JSON.stringify(item.advogados ?? []),
        administradora: trimText(item.administradora),
        estado: trimText(item.estado),
        cidade: trimText(item.cidade),
        cep: trimText(item.cep),
        logradouro: trimText(item.logradouro),
        numero: trimText(item.numero),
        complemento: trimText(item.complemento),
        observacao: trimText(item.observacao),
        dias_rastreamento_inadimplencia: item.delinquencyTrackingDays,
        valores_emitidos_json: serializeIssuedAmountsJson(item.issuedAmountsByMonth),
      },
      update: {
        nome: item.nome,
        identificador_externo: trimText(item.identificadorExterno),
        situacao: item.status === "Inativo" ? "Inativo" : "Ativo",
        advogados_json: JSON.stringify(item.advogados ?? []),
        administradora: trimText(item.administradora),
        estado: trimText(item.estado),
        cidade: trimText(item.cidade),
        cep: trimText(item.cep),
        logradouro: trimText(item.logradouro),
        numero: trimText(item.numero),
        complemento: trimText(item.complemento),
        observacao: trimText(item.observacao),
        dias_rastreamento_inadimplencia: item.delinquencyTrackingDays,
        valores_emitidos_json: serializeIssuedAmountsJson(item.issuedAmountsByMonth),
      },
    });
  }
  await bumpAutoIncrementSequence(tx, "condominio");
}

async function upsertUnits(tx: Tx, unidades: Unidade[]): Promise<void> {
  for (const item of unidades) {
    await tx.unidade.upsert({
      where: { id: item.id },
      create: {
        id: item.id,
        condominio_id: item.condominioId,
        identificacao: item.identificacao,
        bloco: trimText(item.bloco),
        tipo: item.tipo,
        situacao_unidade: item.status,
        situacao: item.situacao,
      },
      update: {
        condominio_id: item.condominioId,
        identificacao: item.identificacao,
        bloco: trimText(item.bloco),
        tipo: item.tipo,
        situacao_unidade: item.status,
        situacao: item.situacao,
      },
    });
  }
  await bumpAutoIncrementSequence(tx, "unidade");
}

async function upsertResponsibleParties(tx: Tx, responsaveis: Responsavel[]): Promise<void> {
  for (const item of responsaveis) {
    await tx.responsavel.upsert({
      where: { id: item.id },
      create: {
        id: item.id,
        nome: item.nome,
        cpf_cnpj: item.cpfCnpj,
        tipo_pessoa: item.tipoPessoa,
        telefone: trimText(item.telefone),
        telefone_whatsapp: trimText(item.whatsapp),
        email: trimText(item.email),
        endereco: trimText(item.endereco),
        observacoes: trimText(item.observacoes),
      },
      update: {
        nome: item.nome,
        cpf_cnpj: item.cpfCnpj,
        tipo_pessoa: item.tipoPessoa,
        telefone: trimText(item.telefone),
        telefone_whatsapp: trimText(item.whatsapp),
        email: trimText(item.email),
        endereco: trimText(item.endereco),
        observacoes: trimText(item.observacoes),
      },
    });
  }
  await bumpAutoIncrementSequence(tx, "responsavel");
}

async function upsertUnitLinks(tx: Tx, vinculos: Vinculo[]): Promise<void> {
  for (const item of vinculos) {
    await tx.unidade_responsavel.upsert({
      where: { id: item.id },
      create: {
        id: item.id,
        unidade_id: item.unidadeId,
        responsavel_id: item.responsavelId,
        tipo_vinculo: item.tipoVinculo,
        principal: Boolean(item.principal),
        observacoes: trimText(item.observacoes),
      },
      update: {
        unidade_id: item.unidadeId,
        responsavel_id: item.responsavelId,
        tipo_vinculo: item.tipoVinculo,
        principal: Boolean(item.principal),
        observacoes: trimText(item.observacoes),
      },
    });
  }
  await bumpAutoIncrementSequence(tx, "unidade_responsavel");
}

type DebtProtegidoNegociacao = {
  valor_original: Decimal | null;
  valor_atualizado: Decimal | null;
  situacao_operacional: string;
};

function debtPrismaCreate(item: Debito) {
  return {
    id: item.id,
    condominio_id: item.condominioId,
    unidade_id: item.unidadeId,
    referencia: item.referencia,
    descricao: trimText(item.descricao),
    data_vencimento: requiredDueDate(item.dataVencimento),
    valor: decimalFromString(item.valor),
    valor_original: decimalFromString(item.valorOriginal),
    multa: decimalFromString(item.multa),
    juros: decimalFromString(item.juros),
    correcao: decimalFromString(item.correcao),
    honorarios: decimalFromString(item.honorarios),
    valor_atualizado: decimalFromString(item.valorAtualizado),
    situacao: item.status,
    data_pagamento: dateFromIsoDate(item.dataPagamento),
    valor_pago: decimalFromString(item.valorPago),
    origem: trimText(item.origem),
    identificador_externo: trimText(item.identificadorExterno),
    atualizado_em: dateFromIsoDateTime(item.atualizadoEm),
    fonte_valores: item.fonteValores,
    situacao_inadimplencia: item.situacaoInadimplencia?.trim() || "Ativa",
    usuario_prescricao_id: item.usuarioPrescricaoId ?? null,
    prescrito_em: dateFromIsoDateTime(item.prescritoEm),
    justificativa_prescricao: trimText(item.justificativaPrescricao),
    situacao_operacional: item.situacaoOperacional?.trim() || "Em aberto",
    situacao_operacional_alterada_em: dateFromIsoDateTime(item.situacaoOperacionalAlteradaEm),
    usuario_situacao_operacional_id: item.usuarioSituacaoOperacionalId ?? null,
  };
}

function debtPrismaUpdate(item: Debito, protegido?: DebtProtegidoNegociacao) {
  const base = {
    condominio_id: item.condominioId,
    unidade_id: item.unidadeId,
    referencia: item.referencia,
    descricao: trimText(item.descricao),
    data_vencimento: requiredDueDate(item.dataVencimento),
    valor: decimalFromString(item.valor),
    valor_original: decimalFromString(item.valorOriginal),
    multa: decimalFromString(item.multa),
    juros: decimalFromString(item.juros),
    correcao: decimalFromString(item.correcao),
    honorarios: decimalFromString(item.honorarios),
    valor_atualizado: decimalFromString(item.valorAtualizado),
    situacao: item.status,
    data_pagamento: dateFromIsoDate(item.dataPagamento),
    valor_pago: decimalFromString(item.valorPago),
    origem: trimText(item.origem),
    identificador_externo: trimText(item.identificadorExterno),
    atualizado_em: dateFromIsoDateTime(item.atualizadoEm),
    fonte_valores: item.fonteValores,
    situacao_inadimplencia: item.situacaoInadimplencia?.trim() || "Ativa",
    usuario_prescricao_id: item.usuarioPrescricaoId ?? null,
    prescrito_em: dateFromIsoDateTime(item.prescritoEm),
    justificativa_prescricao: trimText(item.justificativaPrescricao),
    situacao_operacional: item.situacaoOperacional?.trim() || "Em aberto",
    situacao_operacional_alterada_em: dateFromIsoDateTime(item.situacaoOperacionalAlteradaEm),
    usuario_situacao_operacional_id: item.usuarioSituacaoOperacionalId ?? null,
  };
  if (!protegido) return base;
  return {
    ...base,
    valor_original: protegido.valor_original,
    valor_atualizado: protegido.valor_atualizado,
    situacao_operacional: protegido.situacao_operacional,
  };
}

async function carregarDebitosProtegidosNegociacao(
  tx: Tx,
  debitos: Debito[],
  debitosNegociacaoFormalizada: ReadonlySet<number>,
): Promise<Map<number, DebtProtegidoNegociacao>> {
  const ids = debitos.map((item) => item.id).filter((id) => debitosNegociacaoFormalizada.has(id));
  if (ids.length === 0) return new Map();
  const linhas = await tx.debito.findMany({
    where: { id: { in: ids } },
    select: { id: true, valor_original: true, valor_atualizado: true, situacao_operacional: true },
  });
  return new Map(
    linhas.map((linha) => [
      linha.id,
      {
        valor_original: linha.valor_original,
        valor_atualizado: linha.valor_atualizado,
        situacao_operacional: linha.situacao_operacional,
      },
    ]),
  );
}

const TAMANHO_LOTE_DEBT_CREATE_MANY = 1000;

async function inserirDebtsEmLote(tx: Tx, debitos: Debito[]): Promise<void> {
  if (debitos.length === 0) return;
  for (let i = 0; i < debitos.length; i += TAMANHO_LOTE_DEBT_CREATE_MANY) {
    const lote = debitos.slice(i, i + TAMANHO_LOTE_DEBT_CREATE_MANY);
    await tx.debito.createMany({
      data: lote.map((item) => debtPrismaCreate(item)),
      skipDuplicates: true,
    });
  }
  await bumpAutoIncrementSequence(tx, "debito");
}

async function atualizarDebtsIndividuais(
  tx: Tx,
  debitos: Debito[],
  protegidos: Map<number, DebtProtegidoNegociacao>,
): Promise<void> {
  for (const item of debitos) {
    await tx.debito.update({
      where: { id: item.id },
      data: debtPrismaUpdate(item, protegidos.get(item.id)),
    });
  }
  if (debitos.length > 0) {
    await bumpAutoIncrementSequence(tx, "debito");
  }
}

async function upsertImports(tx: Tx, importacoes: Importacao[]): Promise<void> {
  for (const item of importacoes) {
    await tx.importacao.upsert({
      where: { id: item.id },
      create: {
        id: item.id,
        processo_id: trimText(item.processoId),
        origem: trimText(item.origem),
        tipo: item.tipo,
        arquivo: trimText(item.arquivo),
        situacao: item.status,
        quantidade_registros: intOrNull(item.quantidadeRegistros),
        quantidade_importados: intOrNull(item.quantidadeImportados),
        quantidade_atualizados: intOrNull(item.quantidadeAtualizados),
        quantidade_ignorados: intOrNull(item.quantidadeIgnorados),
        quantidade_erros: intOrNull(item.quantidadeErros),
        observacao_interna: trimText(item.observacaoInterna),
        usuario_id: item.usuarioId,
        iniciado_em: dateFromIsoDateTime(item.iniciadoEm),
        usuario_aprovacao_id: item.usuarioAprovacaoId ?? null,
        aprovado_em: dateFromIsoDateTime(item.aprovadoEm ?? undefined),
        data_importacao: requiredDateTime(item.dataImportacao),
      },
      update: {
        processo_id: trimText(item.processoId),
        origem: trimText(item.origem),
        tipo: item.tipo,
        arquivo: trimText(item.arquivo),
        situacao: item.status,
        quantidade_registros: intOrNull(item.quantidadeRegistros),
        quantidade_importados: intOrNull(item.quantidadeImportados),
        quantidade_atualizados: intOrNull(item.quantidadeAtualizados),
        quantidade_ignorados: intOrNull(item.quantidadeIgnorados),
        quantidade_erros: intOrNull(item.quantidadeErros),
        observacao_interna: trimText(item.observacaoInterna),
        usuario_id: item.usuarioId,
        iniciado_em: dateFromIsoDateTime(item.iniciadoEm),
        usuario_aprovacao_id: item.usuarioAprovacaoId ?? null,
        aprovado_em: dateFromIsoDateTime(item.aprovadoEm ?? undefined),
        data_importacao: requiredDateTime(item.dataImportacao),
      },
    });
  }
  await bumpAutoIncrementSequence(tx, "importacao");
}

async function upsertAuditLogs(tx: Tx, auditoria: Auditoria[]): Promise<void> {
  if (auditoria.length === 0) return;
  await tx.log_auditoria.createMany({
    data: auditoria.map((item) => ({
      id: item.id,
      usuario_id: intOrNull(item.usuarioId),
      entidade: item.entidade,
      registro_id: trimText(item.registroId),
      acao: item.acao,
      dados_anteriores: trimText(item.dadosAnteriores),
      dados_novos: trimText(item.dadosNovos),
      campos_alterados: trimText(item.camposAlterados),
      ip: trimText(item.ip),
      agente_usuario: trimText(item.userAgent),
      data_hora: requiredDateTime(item.dataHora),
    })),
    skipDuplicates: true,
  });
  await bumpAutoIncrementSequence(tx, "log_auditoria");
}

async function upsertCollectionAssignments(tx: Tx, itens: AtribuicaoCobranca[]): Promise<void> {
  for (const item of itens) {
    await tx.atribuicao_cobranca.upsert({
      where: { id: item.id },
      create: {
        id: item.id,
        unidade_id: item.unidadeId,
        atendente_id: item.atendenteId,
        atribuido_por_id: item.atribuidoPorId,
        atribuido_em: requiredDateTime(item.atribuidoEm),
        encerrado_em: dateFromIsoDateTime(item.encerradoEm ?? undefined),
        motivo: trimText(item.motivo),
        anterior_atendente_id: item.anteriorAtendenteId,
      },
      update: {
        unidade_id: item.unidadeId,
        atendente_id: item.atendenteId,
        atribuido_por_id: item.atribuidoPorId,
        atribuido_em: requiredDateTime(item.atribuidoEm),
        encerrado_em: dateFromIsoDateTime(item.encerradoEm ?? undefined),
        motivo: trimText(item.motivo),
        anterior_atendente_id: item.anteriorAtendenteId,
      },
    });
  }
  await bumpAutoIncrementSequence(tx, "atribuicao_cobranca");
}


function filtrarPorIds<T extends { id: number }>(lista: T[], ids?: number[]): T[] {
  if (!ids?.length) return [];
  const permitidos = new Set(ids);
  return lista.filter((item) => permitidos.has(item.id));
}

export function escopoPersistenciaImportacaoTemEntidades(escopo: EscopoPersistenciaImportacao): boolean {
  return (
    (escopo.debitoIdsNovos?.length ?? 0) > 0 ||
    (escopo.debitoIdsAtualizados?.length ?? 0) > 0 ||
    (escopo.condominioIds?.length ?? 0) > 0 ||
    (escopo.unidadeIds?.length ?? 0) > 0 ||
    (escopo.responsavelIds?.length ?? 0) > 0 ||
    (escopo.vinculoIds?.length ?? 0) > 0 ||
    (escopo.importacaoIds?.length ?? 0) > 0 ||
    (escopo.auditoriaIds?.length ?? 0) > 0 ||
    (escopo.atribuicaoCobrancaIds?.length ?? 0) > 0
  );
}

function timeoutTransacaoPorVolumeDebitos(quantidadeDebitos: number): number {
  const estimativaMs = quantidadeDebitos * 6 + 25_000;
  return Math.min(900_000, Math.max(45_000, estimativaMs));
}

async function persistirConfirmacaoImportacaoEmTransacao(
  tx: Tx,
  cadastros: CadastrosGravacaoImportacao,
  escopo: EscopoPersistenciaImportacao,
): Promise<void> {
  const debitosNovos = filtrarPorIds(cadastros.debitos ?? [], escopo.debitoIdsNovos);
  const debitosAtualizados = filtrarPorIds(cadastros.debitos ?? [], escopo.debitoIdsAtualizados);

  await upsertCondominiums(tx, filtrarPorIds(cadastros.condominios ?? [], escopo.condominioIds));
  await upsertUnits(tx, filtrarPorIds(cadastros.unidades ?? [], escopo.unidadeIds));
  await upsertResponsibleParties(tx, filtrarPorIds(cadastros.responsaveis ?? [], escopo.responsavelIds));
  await upsertUnitLinks(tx, filtrarPorIds(cadastros.vinculos ?? [], escopo.vinculoIds));

  await inserirDebtsEmLote(tx, debitosNovos);

  if (debitosAtualizados.length > 0) {
    const { debtIdsComNegociacaoFormalizadaAtiva } = await import(
      "@/lib/db/repositories/negotiation-proposal-debt-repository"
    );
    const negociacao = await debtIdsComNegociacaoFormalizadaAtiva();
    const protegidos = await carregarDebitosProtegidosNegociacao(tx, debitosAtualizados, negociacao);
    await atualizarDebtsIndividuais(tx, debitosAtualizados, protegidos);
  }

  await upsertImports(tx, filtrarPorIds(cadastros.importacoes ?? [], escopo.importacaoIds));
  await upsertAuditLogs(tx, filtrarPorIds(cadastros.auditoria ?? [], escopo.auditoriaIds));
  await upsertCollectionAssignments(tx, filtrarPorIds(cadastros.atribuicoesCobranca ?? [], escopo.atribuicaoCobrancaIds));
}

/**
 * Grava só o que mudou na confirmação de importação (sem reescrever o catálogo inteiro).
 * Suporta dezenas de milhares de débitos novos via createMany em lotes.
 */
export async function saveImportConfirmationToPostgres(
  cadastros: CadastrosGravacaoImportacao,
  escopo: EscopoPersistenciaImportacao,
): Promise<boolean> {
  if (!databaseUrlConfigured()) return false;
  if (!escopoPersistenciaImportacaoTemEntidades(escopo)) return false;
  const qtdDebitos = (escopo.debitoIdsNovos?.length ?? 0) + (escopo.debitoIdsAtualizados?.length ?? 0);
  try {
    const timeout = timeoutTransacaoPorVolumeDebitos(qtdDebitos);
    await prisma.$transaction(
      async (tx) => {
        await persistirConfirmacaoImportacaoEmTransacao(tx, cadastros, escopo);
      },
      { timeout, maxWait: Math.min(120_000, timeout) },
    );
    return true;
  } catch (error) {
    registrarErroSistema("prisma/importacao", error);
    return false;
  }
}

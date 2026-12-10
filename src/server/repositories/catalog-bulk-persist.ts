import { AtribuicaoCobranca, Auditoria, Condominio, Debito, Importacao, Responsavel, Unidade, Vinculo } from "@/data/catalogo";
import type { CadastrosGravacaoImportacao, EscopoPersistenciaImportacao } from "@/lib/importacao-centro/types";
import { serializeIssuedAmountsJson } from "@/lib/condominios/issued-amounts";
import { dateFromIsoDate, dateFromIsoDateTime, decimalFromString } from "@/lib/db/mappers";
import { bumpPgAutoIncrementSequence, type OperationalIncrementTable } from "@/lib/db/pg-sequence";
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";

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
      Array<{ debt: string | null; import: string | null; service_ticket: string | null; app_setting: string | null }>
    >`
      SELECT
        to_regclass('public.debt') AS debt,
        to_regclass('public.import') AS import,
        to_regclass('public.service_ticket') AS service_ticket,
        to_regclass('public.app_setting') AS app_setting
    `;
    const row = rows[0];
    return Boolean(row?.debt && row?.import && row?.service_ticket && row?.app_setting);
  } catch {
    return false;
  }
}

async function upsertCondominiums(tx: Tx, condominios: Condominio[]): Promise<void> {
  for (const item of condominios) {
    await tx.condominium.upsert({
      where: { id: item.id },
      create: {
        id: item.id,
        name: item.nome,
        externalId: trimText(item.identificadorExterno),
        status: item.status,
        lawyersJson: JSON.stringify(item.advogados ?? []),
        administrator: trimText(item.administradora),
        state: trimText(item.estado),
        city: trimText(item.cidade),
        zipCode: trimText(item.cep),
        street: trimText(item.logradouro),
        number: trimText(item.numero),
        complement: trimText(item.complemento),
        notes: trimText(item.observacao),
        delinquencyTrackingDays: item.delinquencyTrackingDays,
        issuedAmountsJson: serializeIssuedAmountsJson(item.issuedAmountsByMonth),
      },
      update: {
        name: item.nome,
        externalId: trimText(item.identificadorExterno),
        status: item.status,
        lawyersJson: JSON.stringify(item.advogados ?? []),
        administrator: trimText(item.administradora),
        state: trimText(item.estado),
        city: trimText(item.cidade),
        zipCode: trimText(item.cep),
        street: trimText(item.logradouro),
        number: trimText(item.numero),
        complement: trimText(item.complemento),
        notes: trimText(item.observacao),
        delinquencyTrackingDays: item.delinquencyTrackingDays,
        issuedAmountsJson: serializeIssuedAmountsJson(item.issuedAmountsByMonth),
      },
    });
  }
  await bumpAutoIncrementSequence(tx, "condominium");
}

async function upsertUnits(tx: Tx, unidades: Unidade[]): Promise<void> {
  for (const item of unidades) {
    await tx.unit.upsert({
      where: { id: item.id },
      create: {
        id: item.id,
        condominiumId: item.condominioId,
        identification: item.identificacao,
        block: trimText(item.bloco),
        type: item.tipo,
        status: item.status,
        collectionStatus: item.situacao,
      },
      update: {
        condominiumId: item.condominioId,
        identification: item.identificacao,
        block: trimText(item.bloco),
        type: item.tipo,
        status: item.status,
        collectionStatus: item.situacao,
      },
    });
  }
  await bumpAutoIncrementSequence(tx, "unit");
}

async function upsertResponsibleParties(tx: Tx, responsaveis: Responsavel[]): Promise<void> {
  for (const item of responsaveis) {
    await tx.responsibleParty.upsert({
      where: { id: item.id },
      create: {
        id: item.id,
        name: item.nome,
        taxId: item.cpfCnpj,
        personType: item.tipoPessoa,
        phone: trimText(item.telefone),
        whatsapp: trimText(item.whatsapp),
        email: trimText(item.email),
        address: trimText(item.endereco),
        notes: trimText(item.observacoes),
      },
      update: {
        name: item.nome,
        taxId: item.cpfCnpj,
        personType: item.tipoPessoa,
        phone: trimText(item.telefone),
        whatsapp: trimText(item.whatsapp),
        email: trimText(item.email),
        address: trimText(item.endereco),
        notes: trimText(item.observacoes),
      },
    });
  }
  await bumpAutoIncrementSequence(tx, "responsible_party");
}

async function upsertUnitLinks(tx: Tx, vinculos: Vinculo[]): Promise<void> {
  for (const item of vinculos) {
    await tx.unitResponsibleParty.upsert({
      where: { id: item.id },
      create: {
        id: item.id,
        unitId: item.unidadeId,
        responsiblePartyId: item.responsavelId,
        linkType: item.tipoVinculo,
        primary: Boolean(item.principal),
        notes: trimText(item.observacoes),
      },
      update: {
        unitId: item.unidadeId,
        responsiblePartyId: item.responsavelId,
        linkType: item.tipoVinculo,
        primary: Boolean(item.principal),
        notes: trimText(item.observacoes),
      },
    });
  }
  await bumpAutoIncrementSequence(tx, "unit_responsible_party");
}

type DebtProtegidoNegociacao = {
  originalAmount: Decimal | null;
  updatedAmount: Decimal | null;
  operationalSituation: string;
};

function debtPrismaCreate(item: Debito) {
  return {
    id: item.id,
    condominiumId: item.condominioId,
    unitId: item.unidadeId,
    reference: item.referencia,
    description: trimText(item.descricao),
    dueDate: requiredDueDate(item.dataVencimento),
    amount: decimalFromString(item.valor),
    originalAmount: decimalFromString(item.valorOriginal),
    fine: decimalFromString(item.multa),
    interest: decimalFromString(item.juros),
    correction: decimalFromString(item.correcao),
    fees: decimalFromString(item.honorarios),
    updatedAmount: decimalFromString(item.valorAtualizado),
    status: item.status,
    paymentDate: dateFromIsoDate(item.dataPagamento),
    paidAmount: decimalFromString(item.valorPago),
    origin: trimText(item.origem),
    externalId: trimText(item.identificadorExterno),
    updatedAt: dateFromIsoDateTime(item.atualizadoEm),
    valueSource: item.fonteValores,
    delinquencySituation: item.situacaoInadimplencia?.trim() || "Ativa",
    prescriptionUserId: item.usuarioPrescricaoId ?? null,
    prescribedAt: dateFromIsoDateTime(item.prescritoEm),
    prescriptionJustification: trimText(item.justificativaPrescricao),
    operationalSituation: item.situacaoOperacional?.trim() || "Em aberto",
    operationalSituationChangedAt: dateFromIsoDateTime(item.situacaoOperacionalAlteradaEm),
    operationalSituationUserId: item.usuarioSituacaoOperacionalId ?? null,
  };
}

function debtPrismaUpdate(item: Debito, protegido?: DebtProtegidoNegociacao) {
  const base = {
    condominiumId: item.condominioId,
    unitId: item.unitId,
    reference: item.referencia,
    description: trimText(item.descricao),
    dueDate: requiredDueDate(item.dataVencimento),
    amount: decimalFromString(item.valor),
    originalAmount: decimalFromString(item.valorOriginal),
    fine: decimalFromString(item.multa),
    interest: decimalFromString(item.juros),
    correction: decimalFromString(item.correcao),
    fees: decimalFromString(item.honorarios),
    updatedAmount: decimalFromString(item.valorAtualizado),
    status: item.status,
    paymentDate: dateFromIsoDate(item.dataPagamento),
    paidAmount: decimalFromString(item.valorPago),
    origin: trimText(item.origem),
    externalId: trimText(item.identificadorExterno),
    updatedAt: dateFromIsoDateTime(item.atualizadoEm),
    valueSource: item.fonteValores,
    delinquencySituation: item.situacaoInadimplencia?.trim() || "Ativa",
    prescriptionUserId: item.usuarioPrescricaoId ?? null,
    prescribedAt: dateFromIsoDateTime(item.prescritoEm),
    prescriptionJustification: trimText(item.justificativaPrescricao),
    operationalSituation: item.situacaoOperacional?.trim() || "Em aberto",
    operationalSituationChangedAt: dateFromIsoDateTime(item.situacaoOperacionalAlteradaEm),
    operationalSituationUserId: item.usuarioSituacaoOperacionalId ?? null,
  };
  if (!protegido) return base;
  return {
    ...base,
    originalAmount: protegido.originalAmount,
    updatedAmount: protegido.updatedAmount,
    operationalSituation: protegido.operationalSituation,
  };
}

async function carregarDebitosProtegidosNegociacao(
  tx: Tx,
  debitos: Debito[],
  debitosNegociacaoFormalizada: ReadonlySet<number>,
): Promise<Map<number, DebtProtegidoNegociacao>> {
  const ids = debitos.map((item) => item.id).filter((id) => debitosNegociacaoFormalizada.has(id));
  if (ids.length === 0) return new Map();
  const linhas = await tx.debt.findMany({
    where: { id: { in: ids } },
    select: { id: true, originalAmount: true, updatedAmount: true, operationalSituation: true },
  });
  return new Map(
    linhas.map((linha) => [
      linha.id,
      {
        originalAmount: linha.originalAmount,
        updatedAmount: linha.updatedAmount,
        operationalSituation: linha.operationalSituation,
      },
    ]),
  );
}

const TAMANHO_LOTE_DEBT_CREATE_MANY = 1000;

async function inserirDebtsEmLote(tx: Tx, debitos: Debito[]): Promise<void> {
  if (debitos.length === 0) return;
  for (let i = 0; i < debitos.length; i += TAMANHO_LOTE_DEBT_CREATE_MANY) {
    const lote = debitos.slice(i, i + TAMANHO_LOTE_DEBT_CREATE_MANY);
    await tx.debt.createMany({
      data: lote.map((item) => debtPrismaCreate(item)),
      skipDuplicates: true,
    });
  }
  await bumpAutoIncrementSequence(tx, "debt");
}

async function atualizarDebtsIndividuais(
  tx: Tx,
  debitos: Debito[],
  protegidos: Map<number, DebtProtegidoNegociacao>,
): Promise<void> {
  for (const item of debitos) {
    await tx.debt.update({
      where: { id: item.id },
      data: debtPrismaUpdate(item, protegidos.get(item.id)),
    });
  }
  if (debitos.length > 0) {
    await bumpAutoIncrementSequence(tx, "debt");
  }
}

async function upsertImports(tx: Tx, importacoes: Importacao[]): Promise<void> {
  for (const item of importacoes) {
    await tx.import.upsert({
      where: { id: item.id },
      create: {
        id: item.id,
        processId: trimText(item.processoId),
        origin: trimText(item.origem),
        type: item.tipo,
        fileName: trimText(item.arquivo),
        status: item.status,
        recordCount: intOrNull(item.quantidadeRegistros),
        importedCount: intOrNull(item.quantidadeImportados),
        updatedCount: intOrNull(item.quantidadeAtualizados),
        ignoredCount: intOrNull(item.quantidadeIgnorados),
        errorCount: intOrNull(item.quantidadeErros),
        internalNotes: trimText(item.observacaoInterna),
        userId: item.usuarioId,
        startedAt: dateFromIsoDateTime(item.iniciadoEm),
        approvalUserId: item.usuarioAprovacaoId ?? null,
        approvedAt: dateFromIsoDateTime(item.aprovadoEm ?? undefined),
        importedAt: requiredDateTime(item.dataImportacao),
      },
      update: {
        processId: trimText(item.processoId),
        origin: trimText(item.origem),
        type: item.tipo,
        fileName: trimText(item.arquivo),
        status: item.status,
        recordCount: intOrNull(item.quantidadeRegistros),
        importedCount: intOrNull(item.quantidadeImportados),
        updatedCount: intOrNull(item.quantidadeAtualizados),
        ignoredCount: intOrNull(item.quantidadeIgnorados),
        errorCount: intOrNull(item.quantidadeErros),
        internalNotes: trimText(item.observacaoInterna),
        userId: item.usuarioId,
        startedAt: dateFromIsoDateTime(item.iniciadoEm),
        approvalUserId: item.usuarioAprovacaoId ?? null,
        approvedAt: dateFromIsoDateTime(item.aprovadoEm ?? undefined),
        importedAt: requiredDateTime(item.dataImportacao),
      },
    });
  }
  await bumpAutoIncrementSequence(tx, "import");
}

async function upsertAuditLogs(tx: Tx, auditoria: Auditoria[]): Promise<void> {
  if (auditoria.length === 0) return;
  await tx.auditLog.createMany({
    data: auditoria.map((item) => ({
      id: item.id,
      userId: intOrNull(item.usuarioId),
      entity: item.entidade,
      recordId: trimText(item.registroId),
      action: item.acao,
      previousData: trimText(item.dadosAnteriores),
      newData: trimText(item.dadosNovos),
      changedFields: trimText(item.camposAlterados),
      ip: trimText(item.ip),
      userAgent: trimText(item.userAgent),
      occurredAt: requiredDateTime(item.dataHora),
    })),
    skipDuplicates: true,
  });
  await bumpAutoIncrementSequence(tx, "audit_log");
}

async function upsertCollectionAssignments(tx: Tx, itens: AtribuicaoCobranca[]): Promise<void> {
  for (const item of itens) {
    await tx.collectionAssignment.upsert({
      where: { id: item.id },
      create: {
        id: item.id,
        unitId: item.unidadeId,
        attendantId: item.atendenteId,
        assignedById: item.atribuidoPorId,
        assignedAt: requiredDateTime(item.atribuidoEm),
        closedAt: dateFromIsoDateTime(item.encerradoEm ?? undefined),
        reason: trimText(item.motivo),
        previousAttendantId: item.anteriorAtendenteId,
      },
      update: {
        unitId: item.unidadeId,
        attendantId: item.atendenteId,
        assignedById: item.atribuidoPorId,
        assignedAt: requiredDateTime(item.atribuidoEm),
        closedAt: dateFromIsoDateTime(item.encerradoEm ?? undefined),
        reason: trimText(item.motivo),
        previousAttendantId: item.anteriorAtendenteId,
      },
    });
  }
  await bumpAutoIncrementSequence(tx, "collection_assignment");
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
    console.error("[prisma] falha ao gravar confirmação de importação:", error);
    return false;
  }
}

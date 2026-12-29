import { Cadastros, escopoCondominios, escopoUnidades } from "@/data/catalogo";
import { permissoesDoUsuarioId } from "@/lib/permissions/access";
import { resolverPerfilOperacional } from "@/lib/perfil-operacional";
import { listRoles, listUsers } from "@/lib/db/repositories/identity-repository";
import { listCondominiums } from "@/lib/db/repositories/condominium-repository";
import { listUnits } from "@/lib/db/repositories/unit-repository";
import { listCollectionAssignments } from "@/lib/db/repositories/collection-repository";
import { listDebts, listDebtsByCondominiumIds, listDebtsByUnit } from "@/lib/db/repositories/debt-repository";
import { listServiceTickets } from "@/lib/db/repositories/service-ticket-repository";
import {
  listNegotiationProposals,
  listNegotiationProposalsByCondominiumIds,
  listNegotiationProposalsByUnitId,
  listAgreementInstallments,
  listAgreementInstallmentsByProposal,
  listAgreementPayments,
  listAgreementPaymentsByUnitId,
} from "@/lib/db/repositories/negotiation-repository";
import { listServiceTicketsForUnitIds } from "@/lib/db/repositories/service-ticket-repository";
import {
  listLegalReferrals,
  listLegalDocuments,
  listLegalReferralsByUnitId,
  listLegalDocumentsByReferral,
} from "@/lib/db/repositories/legal-repository";
import { listAuditLogsForUnitHistory } from "@/lib/db/repositories/audit-repository";
import { listImports } from "@/lib/db/repositories/import-repository";
import { listResponsibleParties } from "@/lib/db/repositories/responsible-party-repository";
import { listUnitLinks } from "@/lib/db/repositories/unit-repository";
import { listAuditLogs } from "@/lib/db/repositories/audit-repository";

const vazioEscopo: Omit<
  Cadastros,
  "cargos" | "usuarios" | "condominios" | "unidades" | "atribuicoesCobranca"
> = {
  responsaveis: [],
  vinculos: [],
  debitos: [],
  atendimentos: [],
  propostasNegociacao: [],
  encaminhamentosJuridicos: [],
  documentosJuridicos: [],
  parcelasAcordo: [],
  pagamentosAcordo: [],
  importacoes: [],
  auditoria: [],
  notificacoesInternas: [],
  notificacaoFalhas: [],
};

/** Carrega o mínimo necessário para `escopoCondominios` / `escopoUnidades` e validações de permissão. */
export async function loadCadastrosForScope(): Promise<Cadastros> {
  const [cargos, usuarios, condominios, unidades, atribuicoesCobranca] = await Promise.all([
    listRoles(),
    listUsers(),
    listCondominiums(),
    listUnits(),
    listCollectionAssignments(),
  ]);
  return {
    ...vazioEscopo,
    cargos,
    usuarios,
    condominios,
    unidades,
    atribuicoesCobranca,
  };
}

export type ModuloPipelineImportacao = "debitos" | "condominios" | "unidades" | "responsaveis";

/** Catálogo mínimo para prévia/confirmação de importação (sem carregar débitos fora do escopo). */
export async function loadCadastrosParaPipelineImportacao(
  modulo: ModuloPipelineImportacao,
  userId: number,
): Promise<Cadastros> {
  if (modulo === "debitos") {
    const [base, importacoes, responsaveis, vinculos] = await Promise.all([
      loadCadastrosForScope(),
      listImports(),
      listResponsibleParties(),
      listUnitLinks(),
    ]);
    const parcial: Cadastros = { ...base, ...vazioEscopo, importacoes, responsaveis, vinculos };
    const idsEscopo = escopoCondominios(parcial, userId).map((item) => item.id);
    const debitos = await listDebtsByCondominiumIds(idsEscopo);
    return { ...parcial, debitos };
  }
  const [base, importacoes] = await Promise.all([loadCadastrosForScope(), listImports()]);
  return { ...base, ...vazioEscopo, importacoes };
}

let cacheCadastrosCompletos: { at: number; geracao: number; data: Cadastros } | null = null;
let cadastrosCompletosEmCarga: Promise<Cadastros> | null = null;
let geracaoCacheCadastrosCompletos = 0;
const TTL_CADASTROS_COMPLETOS_MS = 25_000;

type FilaCadastrosCacheEntry = { at: number; geracao: number; userId: number; data: Cadastros };
const cacheCadastrosFila = new Map<string, FilaCadastrosCacheEntry>();
const filaCadastrosEmCarga = new Map<string, Promise<Cadastros>>();
const TTL_CADASTROS_FILA_MS = 12_000;

function chaveCacheCadastrosFila(userId: number, condominioId?: number): string {
  if (Number.isFinite(condominioId) && condominioId! > 0) return `${userId}:c${condominioId}`;
  return `${userId}:all`;
}

type DashboardCadastrosCacheEntry = { at: number; geracao: number; userId: number; data: Cadastros };
let cacheCadastrosDashboard: DashboardCadastrosCacheEntry | null = null;
const dashboardCadastrosEmCarga = new Map<number, Promise<Cadastros>>();
const TTL_CADASTROS_DASHBOARD_MS = 18_000;

export function invalidateFullOperationalCadastrosCache(): void {
  geracaoCacheCadastrosCompletos += 1;
  cacheCadastrosCompletos = null;
  cadastrosCompletosEmCarga = null;
  cacheCadastrosFila.clear();
  filaCadastrosEmCarga.clear();
  cacheCadastrosDashboard = null;
  dashboardCadastrosEmCarga.clear();
}

/** Carrega cadastros operacionais completos para relatórios, dashboard e fila. */
async function montarCadastrosOperacionaisCompletos(): Promise<Cadastros> {
  const [
    cargos,
    usuarios,
    condominios,
    unidades,
    responsaveis,
    vinculos,
    debitos,
    importacoes,
    auditoria,
    atribuicoesCobranca,
    atendimentos,
    propostasNegociacao,
    parcelasAcordo,
    pagamentosAcordo,
    encaminhamentosJuridicos,
    documentosJuridicos,
  ] = await Promise.all([
    listRoles(),
    listUsers(),
    listCondominiums(),
    listUnits(),
    listResponsibleParties(),
    listUnitLinks(),
    listDebts(),
    listImports(),
    listAuditLogs(),
    listCollectionAssignments(),
    listServiceTickets(),
    listNegotiationProposals(),
    listAgreementInstallments(),
    listAgreementPayments(),
    listLegalReferrals(),
    listLegalDocuments(),
  ]);
  return {
    cargos,
    usuarios,
    condominios,
    unidades,
    responsaveis,
    vinculos,
    debitos,
    importacoes,
    auditoria,
    atribuicoesCobranca,
    atendimentos,
    propostasNegociacao,
    parcelasAcordo,
    pagamentosAcordo,
    encaminhamentosJuridicos,
    documentosJuridicos,
    notificacoesInternas: [],
    notificacaoFalhas: [],
  };
}

async function carregarCadastrosCompletosParaGeracao(geracao: number): Promise<Cadastros> {
  const data = await montarCadastrosOperacionaisCompletos();
  if (geracao !== geracaoCacheCadastrosCompletos) {
    return loadFullOperationalCadastros();
  }
  cacheCadastrosCompletos = { at: Date.now(), geracao, data };
  return data;
}

export type CadastrosFilaPerfMark = Record<string, number>;

async function montarCadastrosParaFila(
  userId: number,
  perf?: CadastrosFilaPerfMark,
  opcoes?: { condominioId?: number },
): Promise<Cadastros> {
  const mark = (name: string, start: number) => {
    if (perf) perf[name] = performance.now() - start;
  };

  let t = performance.now();
  const base = await loadCadastrosForScope();
  mark("filaCadastrosEscopoMs", t);

  const parcial: Cadastros = { ...base, ...vazioEscopo };
  let idsEscopo = escopoCondominios(parcial, userId).map((item) => item.id);
  const condominioRecorte = opcoes?.condominioId;
  if (Number.isFinite(condominioRecorte) && condominioRecorte! > 0) {
    idsEscopo = idsEscopo.filter((id) => id === condominioRecorte);
  }
  const idsCondominioSet = new Set(idsEscopo);
  const unidadeIds = new Set(
    escopoUnidades(parcial, userId)
      .filter((item) => idsCondominioSet.has(item.condominioId))
      .map((item) => item.id),
  );
  for (const unidade of base.unidades) {
    if (idsCondominioSet.has(unidade.condominioId)) unidadeIds.add(unidade.id);
  }

  t = performance.now();
  const [debitos, atendimentos, propostasNegociacao] = await Promise.all([
    listDebtsByCondominiumIds(idsEscopo),
    listServiceTicketsForUnitIds([...unidadeIds]),
    listNegotiationProposalsByCondominiumIds(idsEscopo),
  ]);
  mark("filaCadastrosDominioMs", t);

  return { ...parcial, debitos, atendimentos, propostasNegociacao };
}

/** Home do atendente — sem parcelas globais, jurídico nem palitagem de condomínio inteiro. */
async function montarCadastrosParaDashboardAtendente(userId: number, parcial: Cadastros): Promise<Cadastros> {
  const idsEscopo = escopoCondominios(parcial, userId).map((item) => item.id);
  const unidadeIds = [...new Set(escopoUnidades(parcial, userId).map((item) => item.id))];
  const [debitos, atendimentos, propostasNegociacao] = await Promise.all([
    listDebtsByCondominiumIds(idsEscopo),
    listServiceTicketsForUnitIds(unidadeIds),
    listNegotiationProposalsByCondominiumIds(idsEscopo),
  ]);
  return { ...parcial, debitos, atendimentos, propostasNegociacao };
}

function perfilDashboardAtendente(userId: number, parcial: Cadastros): boolean {
  const perm = permissoesDoUsuarioId(userId, parcial);
  return resolverPerfilOperacional(perm) === "atendente";
}

async function montarCadastrosParaDashboard(userId: number): Promise<Cadastros> {
  const base = await loadCadastrosForScope();
  const parcial: Cadastros = { ...base, ...vazioEscopo };
  if (perfilDashboardAtendente(userId, parcial)) {
    return montarCadastrosParaDashboardAtendente(userId, parcial);
  }

  const [responsaveis, vinculos] = await Promise.all([listResponsibleParties(), listUnitLinks()]);
  const parcialAdmin: Cadastros = { ...parcial, responsaveis, vinculos };
  const idsEscopo = escopoCondominios(parcialAdmin, userId).map((item) => item.id);
  const idsCondominioSet = new Set(idsEscopo);
  const unidadeIds = new Set(escopoUnidades(parcialAdmin, userId).map((item) => item.id));
  for (const unidade of base.unidades) {
    if (idsCondominioSet.has(unidade.condominioId)) unidadeIds.add(unidade.id);
  }
  const [
    debitos,
    atendimentos,
    propostasNegociacao,
    parcelasAcordo,
    pagamentosAcordo,
    encaminhamentosJuridicos,
    documentosJuridicos,
  ] = await Promise.all([
    listDebtsByCondominiumIds(idsEscopo),
    listServiceTicketsForUnitIds([...unidadeIds]),
    listNegotiationProposalsByCondominiumIds(idsEscopo),
    listAgreementInstallments(),
    listAgreementPayments(),
    listLegalReferrals(),
    listLegalDocuments(),
  ]);
  const propostaIds = new Set(propostasNegociacao.map((item) => item.id));
  const encaminhamentosEscopo = encaminhamentosJuridicos.filter((item) => idsCondominioSet.has(item.condominioId));
  const encaminhamentoIds = new Set(encaminhamentosEscopo.map((item) => item.id));
  return {
    ...parcialAdmin,
    debitos,
    atendimentos,
    propostasNegociacao,
    parcelasAcordo: parcelasAcordo.filter((item) => propostaIds.has(item.propostaId)),
    pagamentosAcordo: pagamentosAcordo.filter((item) => propostaIds.has(item.propostaId)),
    encaminhamentosJuridicos: encaminhamentosEscopo,
    documentosJuridicos: documentosJuridicos.filter((item) => encaminhamentoIds.has(item.encaminhamentoId)),
  };
}

/** Subconjunto para `GET /api/dashboard` — escopo do usuário, sem auditoria nem caixa global de notificações. */
export async function loadCadastrosParaDashboard(userId: number): Promise<Cadastros> {
  const agora = Date.now();
  const geracao = geracaoCacheCadastrosCompletos;
  if (
    cacheCadastrosDashboard &&
    cacheCadastrosDashboard.userId === userId &&
    cacheCadastrosDashboard.geracao === geracao &&
    agora - cacheCadastrosDashboard.at < TTL_CADASTROS_DASHBOARD_MS
  ) {
    return cacheCadastrosDashboard.data;
  }
  const emAndamento = dashboardCadastrosEmCarga.get(userId);
  if (emAndamento) return emAndamento;

  const promessa = montarCadastrosParaDashboard(userId)
    .then((data) => {
      if (geracao === geracaoCacheCadastrosCompletos) {
        cacheCadastrosDashboard = { at: Date.now(), geracao, userId, data };
      }
      return data;
    })
    .finally(() => {
      if (dashboardCadastrosEmCarga.get(userId) === promessa) {
        dashboardCadastrosEmCarga.delete(userId);
      }
    });
  dashboardCadastrosEmCarga.set(userId, promessa);
  return promessa;
}

/** Agenda de retornos — escopo + atendimentos + propostas (sem débitos, auditoria ou jurídico). */
export async function loadCadastrosParaRetornos(): Promise<Cadastros> {
  const base = await loadCadastrosForScope();
  const unidadeIds = base.unidades.map((item) => item.id);
  const idsEscopo = base.condominios.map((item) => item.id);
  const [atendimentos, propostasNegociacao] = await Promise.all([
    listServiceTicketsForUnitIds(unidadeIds),
    listNegotiationProposalsByCondominiumIds(idsEscopo),
  ]);
  return { ...base, ...vazioEscopo, atendimentos, propostasNegociacao };
}

/** `GET /api/unidades/:id/historico` — só a unidade e vínculos diretos (sem catálogo operacional completo). */
export async function loadCadastrosParaHistoricoUnidade(unidadeId: number): Promise<Cadastros | null> {
  if (!Number.isFinite(unidadeId) || unidadeId <= 0) return null;
  const base = await loadCadastrosForScope();
  const unidade = base.unidades.find((item) => item.id === unidadeId);
  if (!unidade) return null;

  const [debitos, atendimentos, propostasNegociacao, encaminhamentosJuridicos] = await Promise.all([
    listDebtsByUnit(unidadeId),
    listServiceTicketsForUnitIds([unidadeId]),
    listNegotiationProposalsByUnitId(unidadeId),
    listLegalReferralsByUnitId(unidadeId),
  ]);

  const propostaIds = propostasNegociacao.map((item) => item.id);
  const [parcelasPorProposta, pagamentosAcordo, documentosPorEncaminhamento, auditoria] =
    await Promise.all([
      Promise.all(propostaIds.map((id) => listAgreementInstallmentsByProposal(id))),
      listAgreementPaymentsByUnitId(unidadeId),
      Promise.all(encaminhamentosJuridicos.map((item) => listLegalDocumentsByReferral(item.id))),
      listAuditLogsForUnitHistory(unidadeId, {
        atendimentoIds: atendimentos.map((item) => item.id),
        propostaIds: propostaIds.map(String),
        encaminhamentoIds: encaminhamentosJuridicos.map((item) => item.id),
      }),
    ]);

  const atribuicoesCobranca = base.atribuicoesCobranca.filter((item) => item.unidadeId === unidadeId);

  return {
    ...base,
    ...vazioEscopo,
    debitos,
    atendimentos,
    propostasNegociacao,
    parcelasAcordo: parcelasPorProposta.flat(),
    pagamentosAcordo,
    encaminhamentosJuridicos,
    documentosJuridicos: documentosPorEncaminhamento.flat(),
    atribuicoesCobranca,
    auditoria,
  };
}

/** Subconjunto para `/api/fila` — sem auditoria, importações nem catálogo global de débitos. */
export async function loadCadastrosParaFila(
  userId: number,
  perf?: CadastrosFilaPerfMark,
  opcoes?: { condominioId?: number },
): Promise<Cadastros> {
  const agora = Date.now();
  const geracao = geracaoCacheCadastrosCompletos;
  const chave = chaveCacheCadastrosFila(userId, opcoes?.condominioId);
  const cacheHit = cacheCadastrosFila.get(chave);
  if (
    cacheHit &&
    cacheHit.userId === userId &&
    cacheHit.geracao === geracao &&
    agora - cacheHit.at < TTL_CADASTROS_FILA_MS
  ) {
    return cacheHit.data;
  }
  const emAndamento = filaCadastrosEmCarga.get(chave);
  if (emAndamento) return emAndamento;

  const promessa = montarCadastrosParaFila(userId, perf, opcoes)
    .then((data) => {
      if (geracao === geracaoCacheCadastrosCompletos) {
        cacheCadastrosFila.set(chave, { at: Date.now(), geracao, userId, data });
      }
      return data;
    })
    .finally(() => {
      if (filaCadastrosEmCarga.get(chave) === promessa) {
        filaCadastrosEmCarga.delete(chave);
      }
    });
  filaCadastrosEmCarga.set(chave, promessa);
  return promessa;
}

export async function loadFullOperationalCadastros(): Promise<Cadastros> {
  const agora = Date.now();
  const geracao = geracaoCacheCadastrosCompletos;
  if (
    cacheCadastrosCompletos &&
    cacheCadastrosCompletos.geracao === geracao &&
    agora - cacheCadastrosCompletos.at < TTL_CADASTROS_COMPLETOS_MS
  ) {
    return cacheCadastrosCompletos.data;
  }
  if (cadastrosCompletosEmCarga) {
    return cadastrosCompletosEmCarga;
  }
  const promessa = carregarCadastrosCompletosParaGeracao(geracao).finally(() => {
    if (cadastrosCompletosEmCarga === promessa) {
      cadastrosCompletosEmCarga = null;
    }
  });
  cadastrosCompletosEmCarga = promessa;
  return promessa;
}

import { Cadastros, escopoCondominios } from "@/data/catalogo";
import { listRoles, listUsers } from "@/lib/db/repositories/identity-repository";
import { listCondominiums } from "@/lib/db/repositories/condominium-repository";
import { listUnits } from "@/lib/db/repositories/unit-repository";
import { listCollectionAssignments } from "@/lib/db/repositories/collection-repository";
import { listDebts, listDebtsByCondominiumIds } from "@/lib/db/repositories/debt-repository";
import { listServiceTickets } from "@/lib/db/repositories/service-ticket-repository";
import { listNegotiationProposals, listAgreementInstallments, listAgreementPayments } from "@/lib/db/repositories/negotiation-repository";
import { listLegalReferrals, listLegalDocuments } from "@/lib/db/repositories/legal-repository";
import { listInternalNotifications, listNotificationFailures } from "@/lib/db/repositories/notification-repository";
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

export function invalidateFullOperationalCadastrosCache(): void {
  geracaoCacheCadastrosCompletos += 1;
  cacheCadastrosCompletos = null;
  cadastrosCompletosEmCarga = null;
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
    notificacoesInternas,
    notificacaoFalhas,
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
    listInternalNotifications(),
    listNotificationFailures(),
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
    notificacoesInternas,
    notificacaoFalhas,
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

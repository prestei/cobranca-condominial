import {
  agoraIso,
  ID_USUARIO_SESSAO,
  type AtribuicaoCobranca,
  type Auditoria,
  type Cadastros,
  type Importacao,
} from "@/data/catalogo";
import { sanitizarCamposAlterados, sanitizarTextoAuditoria } from "@/lib/auditoria/sanitize";
import { getUsuarioLogadoIdOrNull } from "@/lib/auth/usuario-logado";
import {
  loadCadastrosParaPipelineImportacao,
  type ModuloPipelineImportacao,
} from "@/lib/db/cadastros-scope";
import { nextCollectionAssignmentId } from "@/lib/db/repositories/collection-repository";
import { nextCondominiumId } from "@/lib/db/repositories/condominium-repository";
import { nextDebtId } from "@/lib/db/repositories/debt-repository";
import { nextImportId } from "@/lib/db/repositories/import-repository";
import { nextResponsiblePartyId } from "@/lib/db/repositories/responsible-party-repository";
import { nextUnitId, nextUnitLinkId } from "@/lib/db/repositories/unit-repository";
import { prisma } from "@/lib/db/prisma";

export type SequenciasIdsImportacao = {
  importacao: number;
  auditoria: number;
  atribuicaoCobranca: number;
  condominio: number;
  unidade: number;
  responsavel: number;
  vinculo: number;
  debito: number;
};

export type EfeitosColateraisImportacao = {
  importacoes: Importacao[];
  auditoriaNovos: Auditoria[];
  atribuicoesNovos: AtribuicaoCobranca[];
  sequencias: SequenciasIdsImportacao;
};

/** Snapshot de leitura (Prisma) + efeitos colaterais da request — sem `catalogo-store`. */
export type ContextoLeituraImportacao = {
  cadastros: Cadastros;
  efeitos: EfeitosColateraisImportacao;
};

async function nextAuditLogId(): Promise<number> {
  const agg = await prisma.auditLog.aggregate({ _max: { id: true } });
  return (agg._max.id ?? 0) + 1;
}

export async function criarContextoLeituraImportacao(
  modulo: ModuloPipelineImportacao,
  userId: number,
): Promise<ContextoLeituraImportacao> {
  void userId;
  const cadastros = await loadCadastrosParaPipelineImportacao(modulo, userId);
  const [
    importacao,
    auditoria,
    atribuicaoCobranca,
    condominio,
    unidade,
    responsavel,
    vinculo,
    debito,
  ] = await Promise.all([
    nextImportId(),
    nextAuditLogId(),
    nextCollectionAssignmentId(),
    nextCondominiumId(),
    nextUnitId(),
    nextResponsiblePartyId(),
    nextUnitLinkId(),
    nextDebtId(),
  ]);
  return {
    cadastros,
    efeitos: {
      importacoes: [...cadastros.importacoes],
      auditoriaNovos: [],
      atribuicoesNovos: [],
      sequencias: {
        importacao,
        auditoria,
        atribuicaoCobranca,
        condominio,
        unidade,
        responsavel,
        vinculo,
        debito,
      },
    },
  };
}

export function alocarIdImportacao(leitura: ContextoLeituraImportacao): number {
  const id = leitura.efeitos.sequencias.importacao;
  leitura.efeitos.sequencias.importacao += 1;
  return id;
}

export function alocarIdAuditoria(leitura: ContextoLeituraImportacao): number {
  const id = leitura.efeitos.sequencias.auditoria;
  leitura.efeitos.sequencias.auditoria += 1;
  return id;
}

export function alocarIdCondominio(leitura: ContextoLeituraImportacao): number {
  const id = leitura.efeitos.sequencias.condominio;
  leitura.efeitos.sequencias.condominio += 1;
  return id;
}

export function alocarIdUnidade(leitura: ContextoLeituraImportacao): number {
  const id = leitura.efeitos.sequencias.unidade;
  leitura.efeitos.sequencias.unidade += 1;
  return id;
}

export function alocarIdResponsavel(leitura: ContextoLeituraImportacao): number {
  const id = leitura.efeitos.sequencias.responsavel;
  leitura.efeitos.sequencias.responsavel += 1;
  return id;
}

export function alocarIdVinculo(leitura: ContextoLeituraImportacao): number {
  const id = leitura.efeitos.sequencias.vinculo;
  leitura.efeitos.sequencias.vinculo += 1;
  return id;
}

export function alocarIdDebito(leitura: ContextoLeituraImportacao): number {
  const id = leitura.efeitos.sequencias.debito;
  leitura.efeitos.sequencias.debito += 1;
  return id;
}

export function registrarAuditoriaLeitura(
  leitura: ContextoLeituraImportacao,
  entry: Pick<Auditoria, "entidade" | "registroId" | "acao" | "dadosAnteriores" | "dadosNovos" | "camposAlterados">,
  usuarioId?: number,
  meta?: { ip?: string; userAgent?: string },
): void {
  const registro: Auditoria = {
    id: alocarIdAuditoria(leitura),
    usuarioId: String(usuarioId ?? getUsuarioLogadoIdOrNull() ?? ID_USUARIO_SESSAO),
    ip: meta?.ip ?? "",
    userAgent: meta?.userAgent ?? "",
    dataHora: agoraIso(),
    entidade: entry.entidade,
    registroId: entry.registroId,
    acao: entry.acao,
    dadosAnteriores: sanitizarTextoAuditoria(entry.dadosAnteriores),
    dadosNovos: sanitizarTextoAuditoria(entry.dadosNovos),
    camposAlterados: sanitizarCamposAlterados(entry.camposAlterados),
  };
  leitura.efeitos.auditoriaNovos.push(registro);
}

export function resolverIdRegistroImportacao(leitura: ContextoLeituraImportacao, processoId?: string): number {
  const proc = processoId?.trim();
  if (proc) {
    const rascunho = leitura.efeitos.importacoes.find((item) => item.processoId === proc);
    if (rascunho) return rascunho.id;
  }
  return alocarIdImportacao(leitura);
}

export function sincronizarImportacaoNaLeitura(leitura: ContextoLeituraImportacao, importacao: Importacao): void {
  const idx = leitura.efeitos.importacoes.findIndex((item) => item.id === importacao.id);
  if (idx >= 0) {
    leitura.efeitos.importacoes[idx] = importacao;
    return;
  }
  leitura.efeitos.importacoes.unshift(importacao);
}
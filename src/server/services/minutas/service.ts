import type { AgreementMinutaTemplate } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { permissionsForUserId } from "@/lib/db/repositories/identity-repository";
import { listDebtsByUnit } from "@/lib/db/repositories/debt-repository";
import { findNegotiationProposalById } from "@/lib/db/repositories/negotiation-repository";
import { loadCadastrosForScope } from "@/lib/db/cadastros-scope";
import { montarAnexoComposicaoDebitos } from "@/lib/minutas/composicao-anexo-debitos";
import { montarMapaVariaveisMinuta } from "@/lib/minutas/preencher-variaveis";
import { writeAuditLog } from "@/lib/db/repositories/audit-repository";
import { temPermissao } from "@/lib/permissions/check";
import { assertLeituraProposta } from "@/lib/negociacoes/service";
import { parseCondominioIdsJson, serializarCondominioIds } from "@/lib/minutas/json-condominios";
import { extrairIdGoogleDocumento, urlEditarGoogleDocumento } from "@/lib/minutas/google-document";
import { idMinutaEhPadraoFabrica } from "@/lib/minutas/ids";
import { removerCondominiosDeOutrasMinutas, selecionarMinutaParaCondominio } from "@/lib/minutas/resolver";
import { tipoMinutaValido, type MinutaTemplate, rotuloTipoMinuta } from "@/lib/minutas/tipos";

export { MinutaServiceError, listarMinutas } from "@/lib/minutas/service-listar";
import { MinutaServiceError } from "@/lib/minutas/service-listar";

export type MinutaInput = {
  titulo: string;
  tipo: string;
  linkGoogleDocs: string;
  padrao: boolean;
  condominioIds: number[];
};

const metaSelect = {
  id: true,
  title: true,
  type: true,
  googleDocumentId: true,
  isDefault: true,
  condominiumsJson: true,
  createdAt: true,
  updatedAt: true,
  createdById: true,
} as const;

function isoDateTime(value: Date): string {
  return value.toISOString();
}

function mapRowMeta(
  row: Pick<
    AgreementMinutaTemplate,
    | "id"
    | "title"
    | "type"
    | "googleDocumentId"
    | "isDefault"
    | "condominiumsJson"
    | "createdAt"
    | "updatedAt"
    | "createdById"
  >,
): MinutaTemplate {
  const googleDocumentId = row.googleDocumentId?.trim() || null;
  return {
    id: row.id,
    titulo: row.title,
    tipo: row.type,
    googleDocumentId,
    urlGoogleDocs: googleDocumentId ? urlEditarGoogleDocumento(googleDocumentId) : null,
    padrao: row.isDefault,
    condominioIds: parseCondominioIdsJson(row.condominiumsJson),
    criadoEm: isoDateTime(row.createdAt),
    atualizadoEm: isoDateTime(row.updatedAt),
    criadoPorId: row.createdById,
  };
}

async function assertPermissao(userId: number, acao: "ler" | "criar" | "editar" | "excluir") {
  const perm = await permissionsForUserId(userId);
  if (!temPermissao(perm, "minutas", acao)) {
    throw new MinutaServiceError(`Sem permissão para ${acao} minutas.`, 403);
  }
}

function validarEntrada(input: MinutaInput): MinutaInput & { googleDocumentId: string } {
  const titulo = input.titulo.trim();
  if (!titulo) throw new MinutaServiceError("Informe o título da minuta.", 400);
  const tipo = input.tipo.trim();
  if (!tipoMinutaValido(tipo)) throw new MinutaServiceError("Tipo de minuta inválido.", 400);
  const googleDocumentId = extrairIdGoogleDocumento(input.linkGoogleDocs);
  if (!googleDocumentId) {
    throw new MinutaServiceError("Informe o link ou o ID válido do Google Docs.", 400);
  }
  const padrao = input.padrao === true;
  let condominioIds = [...new Set(input.condominioIds.filter((id) => id > 0))];
  if (padrao) condominioIds = [];
  return { titulo, tipo, linkGoogleDocs: input.linkGoogleDocs, padrao, condominioIds, googleDocumentId };
}

async function aplicarRegrasPadraoECondominios(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  minutaId: string,
  padrao: boolean,
  condominioIds: number[],
) {
  const todas = await tx.agreementMinutaTemplate.findMany({
    select: { id: true, isDefault: true, condominiumsJson: true },
  });
  if (padrao) {
    for (const item of todas) {
      if (item.id === minutaId) {
        await tx.agreementMinutaTemplate.update({
          where: { id: item.id },
          data: { isDefault: true, condominiumsJson: null },
        });
      } else if (item.isDefault) {
        await tx.agreementMinutaTemplate.update({
          where: { id: item.id },
          data: { isDefault: false, condominiumsJson: null },
        });
      }
    }
    return;
  }
  const patches = removerCondominiosDeOutrasMinutas(todas as AgreementMinutaTemplate[], minutaId, condominioIds);
  for (const patch of patches) {
    await tx.agreementMinutaTemplate.update({
      where: { id: patch.id },
      data: { condominiumsJson: patch.condominiumsJson },
    });
  }
  await tx.agreementMinutaTemplate.update({
    where: { id: minutaId },
    data: {
      isDefault: false,
      condominiumsJson: serializarCondominioIds(condominioIds),
    },
  });
}

export async function obterMinuta(userId: number, id: string): Promise<MinutaTemplate> {
  await assertPermissao(userId, "ler");
  const row = await prisma.agreementMinutaTemplate.findUnique({ where: { id }, select: metaSelect });
  if (!row) throw new MinutaServiceError("Minuta não encontrada.", 404);
  return mapRowMeta(row);
}

export async function obterMinutaPadraoFabrica(userId: number): Promise<MinutaTemplate> {
  await assertPermissao(userId, "ler");
  const row = await prisma.agreementMinutaTemplate.findFirst({ where: { isDefault: true }, select: metaSelect });
  if (!row) {
    throw new MinutaServiceError("Minuta padrão não encontrada. Execute as migrations do banco.", 500);
  }
  return mapRowMeta(row);
}

export async function criarMinuta(
  actorUserId: number,
  input: MinutaInput,
  meta?: { ip?: string; userAgent?: string },
): Promise<MinutaTemplate> {
  await assertPermissao(actorUserId, "criar");
  const dados = validarEntrada(input);
  const id = crypto.randomUUID();
  const row = await prisma.$transaction(async (tx) => {
    await tx.agreementMinutaTemplate.create({
      data: {
        id,
        title: dados.titulo,
        type: dados.tipo,
        googleDocumentId: dados.googleDocumentId,
        isDefault: false,
        condominiumsJson: dados.padrao ? null : serializarCondominioIds(dados.condominioIds),
        createdById: actorUserId,
      },
    });
    await aplicarRegrasPadraoECondominios(tx, id, dados.padrao, dados.condominioIds);
    return tx.agreementMinutaTemplate.findUniqueOrThrow({ where: { id }, select: metaSelect });
  });
  await writeAuditLog({
    entity: "agreement_minuta_template",
    recordId: id,
    action: "INSERT",
    previousData: "",
    newData: JSON.stringify({ titulo: dados.titulo, tipo: rotuloTipoMinuta(dados.tipo), padrao: dados.padrao }),
    changedFields: "titulo, tipo, google_document_id, padrao, condominios_json",
    userId: actorUserId,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });
  return mapRowMeta(row);
}

export async function atualizarMinutaPadraoFabrica(
  actorUserId: number,
  input: Omit<MinutaInput, "padrao" | "condominioIds">,
  meta?: { ip?: string; userAgent?: string },
): Promise<MinutaTemplate> {
  const atual = await prisma.agreementMinutaTemplate.findFirst({ where: { isDefault: true }, select: { id: true } });
  if (!atual) {
    throw new MinutaServiceError("Minuta padrão não encontrada. Execute as migrations do banco.", 500);
  }
  return atualizarMinuta(
    actorUserId,
    atual.id,
    {
      ...input,
      padrao: true,
      condominioIds: [],
    },
    meta,
  );
}

export async function atualizarMinuta(
  actorUserId: number,
  id: string,
  input: MinutaInput,
  meta?: { ip?: string; userAgent?: string },
): Promise<MinutaTemplate> {
  await assertPermissao(actorUserId, "editar");
  const anterior = await prisma.agreementMinutaTemplate.findUnique({ where: { id }, select: metaSelect });
  if (!anterior) throw new MinutaServiceError("Minuta não encontrada.", 404);
  const dados = validarEntrada(input);
  const row = await prisma.$transaction(async (tx) => {
    await tx.agreementMinutaTemplate.update({
      where: { id },
      data: {
        title: dados.titulo,
        type: dados.tipo,
        googleDocumentId: dados.googleDocumentId,
      },
    });
    await aplicarRegrasPadraoECondominios(tx, id, dados.padrao, dados.condominioIds);
    return tx.agreementMinutaTemplate.findUniqueOrThrow({ where: { id }, select: metaSelect });
  });
  await writeAuditLog({
    entity: "agreement_minuta_template",
    recordId: id,
    action: "UPDATE",
    previousData: JSON.stringify({ titulo: anterior.title, padrao: anterior.isDefault }),
    newData: JSON.stringify({ titulo: dados.titulo, padrao: dados.padrao }),
    changedFields: "titulo, tipo, google_document_id, padrao, condominios_json",
    userId: actorUserId,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });
  return mapRowMeta(row);
}

export async function excluirMinuta(
  actorUserId: number,
  id: string,
  meta?: { ip?: string; userAgent?: string },
): Promise<void> {
  await assertPermissao(actorUserId, "excluir");
  const anterior = await prisma.agreementMinutaTemplate.findUnique({ where: { id }, select: metaSelect });
  if (!anterior) throw new MinutaServiceError("Minuta não encontrada.", 404);
  if (idMinutaEhPadraoFabrica(id) || anterior.isDefault) {
    throw new MinutaServiceError("A minuta padrão do sistema não pode ser excluída.", 400);
  }
  await prisma.agreementMinutaTemplate.delete({ where: { id } });
  await writeAuditLog({
    entity: "agreement_minuta_template",
    recordId: id,
    action: "DELETE",
    previousData: JSON.stringify({ titulo: anterior.title }),
    newData: "",
    changedFields: "id",
    userId: actorUserId,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });
}

export function parseMinutaInputFromRecord(record: Record<string, unknown>): MinutaInput | null {
  const titulo = typeof record.titulo === "string" ? record.titulo : "";
  const tipo = typeof record.tipo === "string" ? record.tipo : "";
  const linkGoogleDocs =
    typeof record.linkGoogleDocs === "string"
      ? record.linkGoogleDocs
      : typeof record.googleDocumentId === "string"
        ? record.googleDocumentId
        : "";
  const padrao = record.padrao === true;
  let condominioIds: number[] = [];
  if (Array.isArray(record.condominioIds)) {
    condominioIds = record.condominioIds.map((item) => Number(item)).filter((id) => Number.isInteger(id) && id > 0);
  }
  return { titulo, tipo, linkGoogleDocs, padrao, condominioIds };
}

export type MinutaPropostaMeta = {
  minutaId: string;
  tituloModelo: string;
  urlGoogleDocs: string | null;
};

export async function consultarMinutaProposta(userId: number, propostaId: string): Promise<MinutaPropostaMeta> {
  const perm = await permissionsForUserId(userId);
  if (!temPermissao(perm, "negociacoes", "ler") && !temPermissao(perm, "atendimentos", "ler")) {
    throw new MinutaServiceError("Sem permissão para consultar a minuta.", 403);
  }
  const proposta = await findNegotiationProposalById(propostaId);
  if (!proposta) throw new MinutaServiceError("Proposta não encontrada.", 404);
  await assertLeituraProposta(userId, proposta);
  if (proposta.status === "Recusada" || proposta.status === "Cancelada") {
    throw new MinutaServiceError("Minuta indisponível para proposta encerrada.", 400);
  }
  const templates = await prisma.agreementMinutaTemplate.findMany({
    select: { id: true, title: true, type: true, googleDocumentId: true, condominiumsJson: true, isDefault: true },
  });
  const modelo = selecionarMinutaParaCondominio(templates as AgreementMinutaTemplate[], proposta.condominioId);
  if (!modelo) {
    throw new MinutaServiceError("Cadastre uma minuta padrão em Minutas.", 400);
  }
  const docId = modelo.googleDocumentId?.trim() || null;
  return {
    minutaId: modelo.id,
    tituloModelo: modelo.title,
    urlGoogleDocs: docId ? urlEditarGoogleDocumento(docId) : null,
  };
}

export type { AnexoComposicaoDebitos } from "@/lib/minutas/composicao-anexo-debitos";

export type MinutaPropostaVariaveis = {
  propostaId: string;
  tituloModelo: string;
  googleDocumentId: string | null;
  variaveis: Record<string, string>;
  anexoComposicaoDebitos: import("@/lib/minutas/composicao-anexo-debitos").AnexoComposicaoDebitos;
};

async function carregarVariaveisParaProposta(
  propostaId: string,
  options?: { primeiroVencimento?: string },
): Promise<MinutaPropostaVariaveis> {
  const proposta = await findNegotiationProposalById(propostaId);
  if (!proposta) throw new MinutaServiceError("Proposta não encontrada.", 404);
  if (proposta.status === "Recusada" || proposta.status === "Cancelada") {
    throw new MinutaServiceError("Minuta indisponível para proposta encerrada.", 400);
  }
  const templates = await prisma.agreementMinutaTemplate.findMany({
    select: { id: true, title: true, type: true, googleDocumentId: true, condominiumsJson: true, isDefault: true },
  });
  const modelo = selecionarMinutaParaCondominio(templates as AgreementMinutaTemplate[], proposta.condominioId);
  if (!modelo) {
    throw new MinutaServiceError("Cadastre uma minuta padrão em Minutas.", 400);
  }
  const cadastrosBase = await loadCadastrosForScope();
  const debitos = await listDebtsByUnit(proposta.unidadeId);
  const cadastros = { ...cadastrosBase, debitos };
  const variaveis = montarMapaVariaveisMinuta({
    proposta,
    cadastros,
    primeiroVencimento: options?.primeiroVencimento,
  });
  const anexoComposicaoDebitos = montarAnexoComposicaoDebitos(
    proposta,
    cadastros,
    variaveis.UNIDADE_TITULO?.trim() || "—",
  );
  const googleDocumentId = modelo.googleDocumentId?.trim() || null;
  return {
    propostaId,
    tituloModelo: modelo.title,
    googleDocumentId,
    variaveis,
    anexoComposicaoDebitos,
  };
}

export async function baixarMinutaPropostaPdf(
  userId: number,
  propostaId: string,
  options?: { primeiroVencimento?: string },
): Promise<{ bytes: ArrayBuffer; nomeArquivo: string }> {
  const perm = await permissionsForUserId(userId);
  if (!temPermissao(perm, "negociacoes", "ler") && !temPermissao(perm, "atendimentos", "ler")) {
    throw new MinutaServiceError("Sem permissão para gerar o termo.", 403);
  }
  const proposta = await findNegotiationProposalById(propostaId);
  if (!proposta) throw new MinutaServiceError("Proposta não encontrada.", 404);
  await assertLeituraProposta(userId, proposta);
  if (proposta.status !== "Aceita") {
    throw new MinutaServiceError("Gere o termo depois de confirmar o acordo.", 400);
  }

  const webAppUrl = process.env.MINUTA_GOOGLE_SCRIPT_WEB_APP_URL?.trim();
  const token = process.env.MINUTA_GOOGLE_SCRIPT_TOKEN?.trim();
  if (!webAppUrl || !token) {
    throw new MinutaServiceError("Geração automática do termo indisponível. Peça ao administrador do escritório.", 503);
  }

  const payload = await carregarVariaveisParaProposta(propostaId, options);
  if (!payload.googleDocumentId) {
    throw new MinutaServiceError("O modelo desta proposta não tem documento vinculado. Peça ao administrador.", 400);
  }

  const corpoScript = JSON.stringify({
    token,
    propostaId,
    googleDocumentId: payload.googleDocumentId,
    variaveis: payload.variaveis,
    anexoComposicaoDebitos: payload.anexoComposicaoDebitos,
    tituloModelo: payload.tituloModelo,
  });

  let response = await fetch(webAppUrl, {
    method: "POST",
    redirect: "manual",
    headers: { "Content-Type": "application/json", Accept: "application/pdf, application/json" },
    body: corpoScript,
  });
  if (response.status >= 300 && response.status < 400) {
    const destino = response.headers.get("location");
    if (destino) {
      response = await fetch(destino, { method: "GET", headers: { Accept: "application/pdf, application/json" } });
    }
  }

  const tipo = response.headers.get("content-type") ?? "";
  if (!response.ok) {
    let mensagem = "Não foi possível gerar o termo.";
    try {
      const json = (await response.json()) as { error?: string };
      if (json.error?.trim()) mensagem = json.error.trim();
    } catch {
      /* resposta não JSON */
    }
    throw new MinutaServiceError(mensagem, response.status >= 400 && response.status < 600 ? response.status : 502);
  }

  if (tipo.includes("application/json") || tipo.includes("text/")) {
    let json: { error?: string; pdfBase64?: string; fileName?: string };
    try {
      json = (await response.json()) as { error?: string; pdfBase64?: string; fileName?: string };
    } catch {
      throw new MinutaServiceError("Não foi possível gerar o termo.", 502);
    }
    if (json.error?.trim()) {
      throw new MinutaServiceError(json.error.trim(), 502);
    }
    const base64 = json.pdfBase64?.trim();
    if (!base64) {
      throw new MinutaServiceError("Não foi possível gerar o termo.", 502);
    }
    const bytes = Uint8Array.from(Buffer.from(base64, "base64")).buffer;
    if (bytes.byteLength < 100) {
      throw new MinutaServiceError("Não foi possível gerar o termo.", 502);
    }
    const nomeBase = json.fileName?.trim() || `termo-acordo-${propostaId.slice(0, 8)}.pdf`;
    const nomeArquivo = nomeBase.toLowerCase().endsWith(".pdf") ? nomeBase : `${nomeBase}.pdf`;
    return { bytes, nomeArquivo };
  }

  const bytes = await response.arrayBuffer();
  if (bytes.byteLength < 100) {
    throw new MinutaServiceError("Não foi possível gerar o termo.", 502);
  }

  return {
    bytes,
    nomeArquivo: `termo-acordo-${propostaId.slice(0, 8)}.pdf`,
  };
}

export async function obterVariaveisMinutaProposta(
  userId: number,
  propostaId: string,
  options?: { primeiroVencimento?: string },
): Promise<MinutaPropostaVariaveis> {
  const perm = await permissionsForUserId(userId);
  if (!temPermissao(perm, "negociacoes", "ler") && !temPermissao(perm, "atendimentos", "ler")) {
    throw new MinutaServiceError("Sem permissão para consultar a minuta.", 403);
  }
  const proposta = await findNegotiationProposalById(propostaId);
  if (!proposta) throw new MinutaServiceError("Proposta não encontrada.", 404);
  await assertLeituraProposta(userId, proposta);
  return carregarVariaveisParaProposta(propostaId, options);
}

/** Chamada pelo Apps Script do Google Docs (token em `MINUTA_GOOGLE_SCRIPT_TOKEN`). */
export async function obterVariaveisMinutaPropostaScript(
  propostaId: string,
  options?: { primeiroVencimento?: string },
): Promise<MinutaPropostaVariaveis> {
  return carregarVariaveisParaProposta(propostaId, options);
}
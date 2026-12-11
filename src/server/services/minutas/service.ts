import type { acordo_modelo_minuta } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { permissionsForUserId } from "@/lib/db/repositories/identity-repository";
import { listDebtsByUnit } from "@/lib/db/repositories/debt-repository";
import { listResponsiblePartiesByIds } from "@/lib/db/repositories/responsible-party-repository";
import { listUnitLinksByUnit } from "@/lib/db/repositories/unit-repository";
import {
  findNegotiationProposalById,
  listAgreementInstallmentsByProposal,
} from "@/lib/db/repositories/negotiation-repository";
import { primeiroVencimentoPadraoAcordo } from "@/lib/negociacoes/gerar-cronograma";
import type { PropostaNegociacao } from "@/data/catalogo";
import { hojeIsoOperacional } from "@/lib/datetime/fuso-operacional";
import { loadCadastrosForScope } from "@/lib/db/cadastros-scope";
import { montarAnexoComposicaoDebitos } from "@/lib/minutas/composicao-anexo-debitos";
import { formatarCpfExibicao } from "@/lib/minutas/formatar-documento";
import { montarMapaVariaveisMinuta, resolverAdvogadoResponsavelId } from "@/lib/minutas/preencher-variaveis";
import { writeAuditLog } from "@/lib/db/repositories/audit-repository";
import { temPermissao } from "@/lib/permissions/check";
import { assertLeituraProposta } from "@/lib/negociacoes/service";
import { parseCondominioIdsJson, serializarCondominioIds } from "@/lib/minutas/json-condominios";
import {
  extrairIdGoogleDocumento,
  urlEditarGoogleDocumento,
  urlExportarGoogleDocumento,
} from "@/lib/minutas/google-document";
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
  titulo: true,
  tipo: true,
  id_documento_google: true,
  padrao: true,
  condominios_json: true,
  criado_em: true,
  atualizado_em: true,
  criado_por_id: true,
} as const;

function isoDateTime(value: Date): string {
  return value.toISOString();
}

function mapRowMeta(row: {
  id: string;
  titulo: string;
  tipo: string;
  id_documento_google: string | null;
  padrao: boolean;
  condominios_json: string | null;
  criado_em: Date;
  atualizado_em: Date;
  criado_por_id: number | null;
}): MinutaTemplate {
  const googleDocumentId = row.id_documento_google?.trim() || null;
  return {
    id: row.id,
    titulo: row.titulo,
    tipo: row.tipo,
    googleDocumentId,
    urlGoogleDocs: googleDocumentId ? urlEditarGoogleDocumento(googleDocumentId) : null,
    padrao: row.padrao,
    condominioIds: parseCondominioIdsJson(row.condominios_json),
    criadoEm: isoDateTime(row.criado_em),
    atualizadoEm: isoDateTime(row.atualizado_em),
    criadoPorId: row.criado_por_id,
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
  const todas = await tx.acordo_modelo_minuta.findMany({
    select: { id: true, padrao: true, condominios_json: true },
  });
  if (padrao) {
    for (const item of todas) {
      if (item.id === minutaId) {
        await tx.acordo_modelo_minuta.update({
          where: { id: item.id },
          data: { padrao: true, condominios_json: null },
        });
      } else if (item.padrao) {
        await tx.acordo_modelo_minuta.update({
          where: { id: item.id },
          data: { padrao: false, condominios_json: null },
        });
      }
    }
    return;
  }
  const patches = removerCondominiosDeOutrasMinutas(todas as acordo_modelo_minuta[], minutaId, condominioIds);
  for (const patch of patches) {
    await tx.acordo_modelo_minuta.update({
      where: { id: patch.id },
      data: { condominios_json: patch.condominios_json },
    });
  }
  await tx.acordo_modelo_minuta.update({
    where: { id: minutaId },
    data: {
      padrao: false,
      condominios_json: serializarCondominioIds(condominioIds),
    },
  });
}

export async function obterMinuta(userId: number, id: string): Promise<MinutaTemplate> {
  await assertPermissao(userId, "ler");
  const row = await prisma.acordo_modelo_minuta.findUnique({ where: { id }, select: metaSelect });
  if (!row) throw new MinutaServiceError("Minuta não encontrada.", 404);
  return mapRowMeta(row);
}

export async function obterMinutaPadraoFabrica(userId: number): Promise<MinutaTemplate> {
  await assertPermissao(userId, "ler");
  const row = await prisma.acordo_modelo_minuta.findFirst({ where: { padrao: true }, select: metaSelect });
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
    await tx.acordo_modelo_minuta.create({
      data: {
        id,
        titulo: dados.titulo,
        tipo: dados.tipo,
        id_documento_google: dados.googleDocumentId,
        padrao: false,
        condominios_json: dados.padrao ? null : serializarCondominioIds(dados.condominioIds),
        criado_por_id: actorUserId,
      },
    });
    await aplicarRegrasPadraoECondominios(tx, id, dados.padrao, dados.condominioIds);
    return tx.acordo_modelo_minuta.findUniqueOrThrow({ where: { id }, select: metaSelect });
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
  const atual = await prisma.acordo_modelo_minuta.findFirst({ where: { padrao: true }, select: { id: true } });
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
  const anterior = await prisma.acordo_modelo_minuta.findUnique({ where: { id }, select: metaSelect });
  if (!anterior) throw new MinutaServiceError("Minuta não encontrada.", 404);
  const dados = validarEntrada(input);
  const row = await prisma.$transaction(async (tx) => {
    await tx.acordo_modelo_minuta.update({
      where: { id },
      data: {
        titulo: dados.titulo,
        tipo: dados.tipo,
        id_documento_google: dados.googleDocumentId,
      },
    });
    await aplicarRegrasPadraoECondominios(tx, id, dados.padrao, dados.condominioIds);
    return tx.acordo_modelo_minuta.findUniqueOrThrow({ where: { id }, select: metaSelect });
  });
  await writeAuditLog({
    entity: "agreement_minuta_template",
    recordId: id,
    action: "UPDATE",
    previousData: JSON.stringify({ titulo: anterior.titulo, padrao: anterior.padrao }),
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
  const anterior = await prisma.acordo_modelo_minuta.findUnique({ where: { id }, select: metaSelect });
  if (!anterior) throw new MinutaServiceError("Minuta não encontrada.", 404);
  if (idMinutaEhPadraoFabrica(id) || anterior.padrao) {
    throw new MinutaServiceError("A minuta padrão do sistema não pode ser excluída.", 400);
  }
  await prisma.acordo_modelo_minuta.delete({ where: { id } });
  await writeAuditLog({
    entity: "agreement_minuta_template",
    recordId: id,
    action: "DELETE",
    previousData: JSON.stringify({ titulo: anterior.titulo }),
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

export async function consultarMinutaProposta(userId: number, propostaId: number): Promise<MinutaPropostaMeta> {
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
  const templates = await prisma.acordo_modelo_minuta.findMany({
    select: {
      id: true,
      titulo: true,
      tipo: true,
      id_documento_google: true,
      condominios_json: true,
      padrao: true,
    },
  });
  const modelo = selecionarMinutaParaCondominio(templates as acordo_modelo_minuta[], proposta.condominioId);
  if (!modelo) {
    throw new MinutaServiceError("Cadastre uma minuta padrão em Minutas.", 400);
  }
  const docId = modelo.id_documento_google?.trim() || null;
  return {
    minutaId: modelo.id,
    tituloModelo: modelo.titulo,
    urlGoogleDocs: docId ? urlEditarGoogleDocumento(docId) : null,
  };
}

export type { AnexoComposicaoDebitos } from "@/lib/minutas/composicao-anexo-debitos";

export type MinutaPropostaVariaveis = {
  propostaId: number;
  tituloModelo: string;
  googleDocumentId: string | null;
  variaveis: Record<string, string>;
  anexoComposicaoDebitos: import("@/lib/minutas/composicao-anexo-debitos").AnexoComposicaoDebitos;
};

export type MinutaVariaveisOpcoes = {
  primeiroVencimento?: string;
  vencimentoBoletoHonorarios?: string;
};

function somarDiasCalendarioIso(isoDia: string, dias: number): string {
  const parte = isoDia.trim().split("T")[0] ?? "";
  const [y, m, d] = parte.split("-").map(Number);
  if (!y || !m || !d) return "";
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + dias);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

async function opcoesDatasMinutaEfetivas(
  proposta: PropostaNegociacao,
  options?: MinutaVariaveisOpcoes,
): Promise<MinutaVariaveisOpcoes> {
  const primeiroInformado = options?.primeiroVencimento?.trim() ?? "";
  const boletoHonorarios = options?.vencimentoBoletoHonorarios?.trim() ?? "";

  let primeiroVencimento = primeiroInformado;
  if (!primeiroVencimento) {
    const parcelas = await listAgreementInstallmentsByProposal(proposta.id);
    const ativas = parcelas
      .filter((item) => !item.canceladoEm?.trim())
      .sort((a, b) => a.numero - b.numero);
    const doCronograma = ativas[0]?.vencimentoEm?.trim().slice(0, 10) ?? "";
    if (doCronograma) {
      primeiroVencimento = doCronograma;
    } else if (proposta.status === "Aceita") {
      primeiroVencimento = primeiroVencimentoPadraoAcordo(proposta);
    }
  }

  let vencimentoBoletoHonorarios = boletoHonorarios;
  if (!vencimentoBoletoHonorarios && proposta.status === "Aceita") {
    const base = (proposta.acordoConfirmadoEm || hojeIsoOperacional()).slice(0, 10);
    vencimentoBoletoHonorarios = somarDiasCalendarioIso(base, 7);
  }

  return {
    primeiroVencimento: primeiroVencimento || undefined,
    vencimentoBoletoHonorarios: vencimentoBoletoHonorarios || undefined,
  };
}

async function cpfAdvogadoParaMinuta(
  proposta: Awaited<ReturnType<typeof findNegotiationProposalById>>,
  cadastros: Awaited<ReturnType<typeof loadCadastrosForScope>>,
): Promise<string> {
  if (!proposta) return "";
  const condominio = cadastros.condominios.find((item) => item.id === proposta.condominioId);
  const advogadoId = resolverAdvogadoResponsavelId(proposta, cadastros, condominio);
  if (!advogadoId) return "";
  const row = await prisma.usuario.findUnique({ where: { id: advogadoId }, select: { cpf: true } });
  if (!row?.cpf?.trim()) return "";
  return formatarCpfExibicao(row.cpf);
}

async function cadastrosParaMinutaProposta(
  proposta: PropostaNegociacao,
): Promise<Awaited<ReturnType<typeof loadCadastrosForScope>> & { debitos: Awaited<ReturnType<typeof listDebtsByUnit>> }> {
  const cadastrosBase = await loadCadastrosForScope();
  const [debitos, vinculos] = await Promise.all([
    listDebtsByUnit(proposta.unidadeId),
    listUnitLinksByUnit(proposta.unidadeId),
  ]);
  const responsavelIds = vinculos.map((item) => item.responsavelId);
  const responsaveis = await listResponsiblePartiesByIds(responsavelIds);
  return { ...cadastrosBase, debitos, vinculos, responsaveis };
}

async function carregarVariaveisParaProposta(
  propostaId: number,
  options?: MinutaVariaveisOpcoes,
): Promise<MinutaPropostaVariaveis> {
  const proposta = await findNegotiationProposalById(propostaId);
  if (!proposta) throw new MinutaServiceError("Proposta não encontrada.", 404);
  if (proposta.status === "Recusada" || proposta.status === "Cancelada") {
    throw new MinutaServiceError("Minuta indisponível para proposta encerrada.", 400);
  }
  const templates = await prisma.acordo_modelo_minuta.findMany({
    select: {
      id: true,
      titulo: true,
      tipo: true,
      id_documento_google: true,
      condominios_json: true,
      padrao: true,
    },
  });
  const modelo = selecionarMinutaParaCondominio(templates as acordo_modelo_minuta[], proposta.condominioId);
  if (!modelo) {
    throw new MinutaServiceError("Cadastre uma minuta padrão em Minutas.", 400);
  }
  const cadastros = await cadastrosParaMinutaProposta(proposta);
  const advogadoCpf = await cpfAdvogadoParaMinuta(proposta, cadastros);
  const datasMinuta = await opcoesDatasMinutaEfetivas(proposta, options);
  const variaveis = montarMapaVariaveisMinuta({
    proposta,
    cadastros,
    primeiroVencimento: datasMinuta.primeiroVencimento,
    vencimentoBoletoHonorarios: datasMinuta.vencimentoBoletoHonorarios,
    advogadoCpf,
  });
  const anexoComposicaoDebitos = montarAnexoComposicaoDebitos(
    proposta,
    cadastros,
    variaveis.UNIDADE_TITULO?.trim() || "—",
  );
  const googleDocumentId = modelo.id_documento_google?.trim() || null;
  return {
    propostaId,
    tituloModelo: modelo.titulo,
    googleDocumentId,
    variaveis,
    anexoComposicaoDebitos,
  };
}

export type { MinutaDownloadFormato, MinutaExportLinks } from "@/lib/minutas/minuta-export-cache";
import {
  montarLinksExportMinuta,
  type MinutaDownloadFormato,
  type MinutaExportLinks,
} from "@/lib/minutas/minuta-export-cache";

const MINUTA_RETRY_TENTATIVAS = 3;

function aguardarMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function erroMinutaRetentavel(error: unknown): boolean {
  if (!(error instanceof MinutaServiceError)) return true;
  if (error.status === 502 || error.status === 503) return true;
  return /cota|quota|rate limit|tente de novo|não respondeu|inesperada|baixar o arquivo|login|vazio|esgotada/i.test(
    error.message,
  );
}

async function comRetryMinuta<T>(fn: () => Promise<T>, tentativas = MINUTA_RETRY_TENTATIVAS): Promise<T> {
  let ultimoErro: unknown;
  for (let i = 0; i < tentativas; i += 1) {
    try {
      return await fn();
    } catch (error) {
      ultimoErro = error;
      if (i >= tentativas - 1 || !erroMinutaRetentavel(error)) throw error;
      const msg = error instanceof Error ? error.message : "";
      const esperaCota = /cota|quota|rate limit|esgotada/i.test(msg);
      await aguardarMs(esperaCota ? 15_000 * (i + 1) : 1000 * 2 ** i);
    }
  }
  throw ultimoErro;
}

export async function limparCacheMinutaProposta(propostaId: number): Promise<void> {
  await prisma.proposta_negociacao.update({
    where: { id: propostaId },
    data: { minuta_id_documento_google: null, minuta_google_document_em: null },
  });
}

async function persistirCacheMinutaProposta(propostaId: number, documentId: string): Promise<void> {
  if (!documentId.trim()) return;
  await prisma.proposta_negociacao.update({
    where: { id: propostaId },
    data: {
      minuta_id_documento_google: documentId.trim(),
      minuta_google_document_em: new Date(),
    },
  });
}

type MinutaScriptRespostaJson = {
  error?: string;
  documentId?: string;
  fileName?: string;
  editUrl?: string;
  exportUrlDocx?: string;
  exportUrlPdf?: string;
  contentBase64?: string;
  pdfBase64?: string;
};

function configWebAppMinuta(): { webAppUrl: string; token: string } {
  const webAppUrl = process.env.MINUTA_GOOGLE_SCRIPT_WEB_APP_URL?.trim();
  const token = process.env.MINUTA_GOOGLE_SCRIPT_TOKEN?.trim();
  if (!webAppUrl || !token) {
    throw new MinutaServiceError("Geração automática do termo indisponível. Peça ao administrador do escritório.", 503);
  }
  return { webAppUrl, token };
}

async function validarGeracaoMinutaProposta(userId: number, propostaId: number) {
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
}

const MIME_MINUTA: Record<MinutaDownloadFormato, string> = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pdf: "application/pdf",
};

function extrairBase64RespostaScript(json: MinutaScriptRespostaJson, formato: MinutaDownloadFormato): string | null {
  const content = json.contentBase64?.trim();
  if (content) return content;
  const pdf = json.pdfBase64?.trim();
  if (formato === "pdf" && pdf) return pdf;
  return null;
}

function bytesFromBase64Minuta(base64: string): ArrayBuffer {
  const bytes = Uint8Array.from(Buffer.from(base64, "base64"));
  if (bytes.byteLength < 100) {
    throw new MinutaServiceError("Não foi possível gerar o termo.", 502);
  }
  return bytes.buffer;
}

function nomeArquivoMinuta(propostaId: number, formato: MinutaDownloadFormato, tituloBase?: string): string {
  const ext = formato === "pdf" ? ".pdf" : ".docx";
  const nome = tituloBase?.trim() || `termo-acordo-${propostaId}`;
  return nome.toLowerCase().endsWith(ext) ? nome : `${nome}${ext}`;
}

type MinutaGeracaoArquivo = {
  bytes: ArrayBuffer;
  nomeArquivo: string;
  contentType: string;
  avisoScriptDesatualizado?: string;
};

function corpoScriptMinuta(
  propostaId: number,
  payload: Awaited<ReturnType<typeof carregarVariaveisParaProposta>>,
  extras?: { regenerar?: boolean; primeiroVencimento?: string; vencimentoBoletoHonorarios?: string },
): Record<string, unknown> {
  const corpo: Record<string, unknown> = {
    propostaId,
    googleDocumentId: payload.googleDocumentId,
    variaveis: payload.variaveis,
    anexoComposicaoDebitos: payload.anexoComposicaoDebitos,
    tituloModelo: payload.tituloModelo,
  };
  if (extras?.regenerar) corpo.regenerar = true;
  if (extras?.primeiroVencimento?.trim()) corpo.primeiroVencimento = extras.primeiroVencimento.trim();
  if (extras?.vencimentoBoletoHonorarios?.trim()) {
    corpo.vencimentoBoletoHonorarios = extras.vencimentoBoletoHonorarios.trim();
  }
  return corpo;
}

function linksExportFromScriptJson(
  json: MinutaScriptRespostaJson,
  propostaId: number,
  formato: MinutaDownloadFormato,
): MinutaExportLinks | null {
  const documentId = json.documentId?.trim();
  const exportUrl =
    (formato === "pdf" ? json.exportUrlPdf : json.exportUrlDocx)?.trim() ||
    (documentId ? urlExportarGoogleDocumento(documentId, formato) : "");
  if (!exportUrl) return null;
  const tituloBase = json.fileName?.trim();
  if (documentId) {
    return { ...montarLinksExportMinuta(documentId, propostaId, formato, tituloBase), emCache: false };
  }
  return {
    exportUrl,
    editUrl: json.editUrl?.trim() || exportUrl,
    fileName: nomeArquivoMinuta(propostaId, formato, tituloBase),
    documentId: "",
    emCache: false,
  };
}

async function completarMinutaArquivoDesdeScript(
  propostaId: number,
  payload: Awaited<ReturnType<typeof carregarVariaveisParaProposta>>,
  formato: MinutaDownloadFormato,
  respostaExportar: MinutaScriptRespostaJson,
): Promise<MinutaGeracaoArquivo> {
  const corpoBase = corpoScriptMinuta(propostaId, payload);
  let json = respostaExportar;
  let base64 = extrairBase64RespostaScript(json, formato);

  if (!base64 && formato === "docx") {
    json = await postMinutaGoogleScript({ ...corpoBase, modo: "arquivo", formato: "docx" });
    base64 = extrairBase64RespostaScript(json, formato);
  }

  if (!base64 && formato === "docx" && json.pdfBase64?.trim()) {
    throw new MinutaServiceError(
      "O Apps Script ainda só devolve PDF. Reimplante o Code.gs do repositório no Google ou baixe em PDF.",
      502,
    );
  }

  if (!base64 && formato === "pdf") {
    json = await postMinutaGoogleScript({ ...corpoBase, modo: "arquivo", formato: "pdf" });
    base64 = extrairBase64RespostaScript(json, "pdf");
  }

  if (!base64) {
    throw new MinutaServiceError("Não foi possível gerar o termo.", 502);
  }

  const scriptNovo = Boolean(
    respostaExportar.documentId?.trim() ||
      respostaExportar.exportUrlDocx?.trim() ||
      respostaExportar.exportUrlPdf?.trim(),
  );

  return {
    bytes: bytesFromBase64Minuta(base64),
    nomeArquivo: nomeArquivoMinuta(propostaId, formato, json.fileName),
    contentType: MIME_MINUTA[formato],
    avisoScriptDesatualizado: scriptNovo
      ? undefined
      : "Apps Script desatualizado: o arquivo passou pelo servidor (mais lento). Reimplante o Code.gs para download direto pelo Google.",
  };
}

type MinutaDownloadProcessado =
  | { modo: "google"; links: MinutaExportLinks }
  | { modo: "arquivo"; arquivo: MinutaGeracaoArquivo };

export async function processarDownloadMinutaProposta(
  userId: number,
  propostaId: number,
  options?: MinutaVariaveisOpcoes & { formato?: MinutaDownloadFormato; regenerar?: boolean },
): Promise<MinutaDownloadProcessado> {
  const formato: MinutaDownloadFormato = options?.formato === "pdf" ? "pdf" : "docx";
  const regenerar = options?.regenerar === true;
  await validarGeracaoMinutaProposta(userId, propostaId);

  const proposta = await findNegotiationProposalById(propostaId);
  if (!proposta) throw new MinutaServiceError("Proposta não encontrada.", 404);

  const datasMinuta = await opcoesDatasMinutaEfetivas(proposta, options);
  const payload = await carregarVariaveisParaProposta(propostaId, options);
  if (!payload.googleDocumentId) {
    throw new MinutaServiceError("O modelo desta proposta não tem documento vinculado. Peça ao administrador.", 400);
  }

  const json = await postMinutaGoogleScript({
    ...corpoScriptMinuta(propostaId, payload, {
      regenerar,
      primeiroVencimento: datasMinuta.primeiroVencimento,
      vencimentoBoletoHonorarios: datasMinuta.vencimentoBoletoHonorarios,
    }),
    modo: "exportar",
  });
  const links = linksExportFromScriptJson(json, propostaId, formato);
  if (links?.documentId) {
    await persistirCacheMinutaProposta(propostaId, links.documentId);
    return { modo: "google", links };
  }
  if (links) {
    return { modo: "google", links };
  }

  const arquivo = await completarMinutaArquivoDesdeScript(propostaId, payload, formato, json);
  return { modo: "arquivo", arquivo };
}

/** Gera o termo e devolve o arquivo; se o export do Google falhar, pede o binário ao Apps Script. */
export async function gerarArquivoMinutaProposta(
  userId: number,
  propostaId: number,
  options?: MinutaVariaveisOpcoes & { formato?: MinutaDownloadFormato; regenerar?: boolean },
): Promise<MinutaGeracaoArquivo> {
  const formato: MinutaDownloadFormato = options?.formato === "pdf" ? "pdf" : "docx";
  const resultado = await processarDownloadMinutaProposta(userId, propostaId, options);
  if (resultado.modo === "arquivo") {
    return resultado.arquivo;
  }

  try {
    const arquivo = await baixarArquivoMinutaJaGerada(userId, propostaId, {
      formato,
      documentId: resultado.links.documentId || undefined,
    });
    return {
      ...arquivo,
      nomeArquivo: resultado.links.fileName || arquivo.nomeArquivo,
    };
  } catch (error) {
    if (!erroMinutaRetentavel(error)) throw error;
    const payload = await carregarVariaveisParaProposta(propostaId, options);
    return completarMinutaArquivoDesdeScript(propostaId, payload, formato, {
      documentId: resultado.links.documentId,
      fileName: resultado.links.fileName,
      exportUrlDocx: resultado.links.exportUrl,
      exportUrlPdf: resultado.links.exportUrl,
      editUrl: resultado.links.editUrl,
    });
  }
}

/**
 * Baixa o PDF/DOCX já gerado no Drive, via servidor (sem abrir outra guia no navegador).
 * Só aceita o documentId cacheado da própria proposta.
 */
export async function baixarArquivoMinutaJaGerada(
  userId: number,
  propostaId: number,
  options: { formato?: MinutaDownloadFormato; documentId?: string },
): Promise<MinutaGeracaoArquivo> {
  const formato: MinutaDownloadFormato = options.formato === "pdf" ? "pdf" : "docx";
  await validarGeracaoMinutaProposta(userId, propostaId);

  const proposta = await findNegotiationProposalById(propostaId);
  if (!proposta) throw new MinutaServiceError("Proposta não encontrada.", 404);

  const documentIdPedido = options.documentId?.trim() ?? "";
  const documentIdCache = proposta.minutaGoogleDocumentId?.trim() ?? "";
  const documentId = documentIdPedido || documentIdCache;
  if (!documentId) {
    throw new MinutaServiceError("Gere a minuta antes de baixar o arquivo.", 400);
  }
  if (documentIdCache && documentIdPedido && documentIdPedido !== documentIdCache) {
    throw new MinutaServiceError("Documento da minuta inválido para esta proposta.", 400);
  }

  const exportUrl = urlExportarGoogleDocumento(documentId, formato);
  return comRetryMinuta(async () => {
    let response: Response;
    try {
      response = await fetch(exportUrl, {
        method: "GET",
        redirect: "follow",
        signal: AbortSignal.timeout(120_000),
      });
    } catch {
      throw new MinutaServiceError("Não foi possível baixar o arquivo no Google Docs. Tente de novo.", 502);
    }
    if (!response.ok) {
      throw new MinutaServiceError(
        "Não foi possível baixar o arquivo no Google Docs. Confira o compartilhamento do documento e tente de novo.",
        502,
      );
    }
    const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
    if (contentType.includes("text/html")) {
      throw new MinutaServiceError(
        "O Google Docs pediu login para exportar. Confira se a cópia da minuta está compartilhada com link e tente de novo.",
        502,
      );
    }
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength < 100) {
      throw new MinutaServiceError("Arquivo da minuta veio vazio do Google Docs.", 502);
    }
    return {
      bytes,
      nomeArquivo: nomeArquivoMinuta(propostaId, formato),
      contentType: MIME_MINUTA[formato],
    };
  });
}

async function postMinutaGoogleScriptUmaVez(corpo: Record<string, unknown>): Promise<MinutaScriptRespostaJson> {
  const { webAppUrl, token } = configWebAppMinuta();
  const timeoutMs = Number(process.env.MINUTA_GOOGLE_SCRIPT_TIMEOUT_MS?.trim() || 10 * 60 * 1000);
  let response: Response;
  try {
    response = await fetch(webAppUrl, {
      method: "POST",
      redirect: "follow",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ token, ...corpo }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new MinutaServiceError(
      "O aplicativo da Web do Google Docs não respondeu. Confira a implantação e tente de novo.",
      502,
    );
  }
  const tipo = response.headers.get("content-type") ?? "";
  const corpoTexto = Buffer.from(await response.arrayBuffer()).toString("utf8");
  let json: MinutaScriptRespostaJson;
  try {
    json = JSON.parse(corpoTexto) as MinutaScriptRespostaJson;
  } catch {
    const trecho = corpoTexto.replace(/\s+/g, " ").trim().slice(0, 200);
    if (tipo.includes("text/html") || trecho.startsWith("<!")) {
      throw new MinutaServiceError(
        "O aplicativo da Web do Google Docs não respondeu. Confira a implantação (doPost, Versão mais recente) e tente de novo.",
        502,
      );
    }
    throw new MinutaServiceError(
      trecho ? `Resposta inesperada ao gerar o termo: ${trecho}` : "Não foi possível gerar o termo.",
      502,
    );
  }
  if (!response.ok) {
    throw new MinutaServiceError(
      mensagemErroMinutaScript(json.error?.trim() || "Não foi possível gerar o termo."),
      response.status >= 400 && response.status < 600 ? response.status : 502,
    );
  }
  if (json.error?.trim()) {
    throw new MinutaServiceError(mensagemErroMinutaScript(json.error.trim()), 502);
  }
  return json;
}

async function postMinutaGoogleScript(corpo: Record<string, unknown>): Promise<MinutaScriptRespostaJson> {
  return comRetryMinuta(() => postMinutaGoogleScriptUmaVez(corpo));
}

function mensagemErroMinutaScript(erro: string): string {
  if (/quota exceeded/i.test(erro) || /rate limit/i.test(erro) || /docs\.documents\.batchUpdate/i.test(erro)) {
    return "Cota da API do Google Docs esgotada. Aguarde cerca de 1 minuto e tente baixar a minuta de novo.";
  }
  return erro;
}

/** Preenche o termo no Google Docs (uma vez) e devolve URLs de exportação nativas do Google. */
export async function obterExportMinutaProposta(
  userId: number,
  propostaId: number,
  options?: MinutaVariaveisOpcoes & { formato?: MinutaDownloadFormato; regenerar?: boolean },
): Promise<MinutaExportLinks> {
  const resultado = await processarDownloadMinutaProposta(userId, propostaId, options);
  if (resultado.modo === "google") {
    return resultado.links;
  }
  return {
    exportUrl: "",
    editUrl: "",
    fileName: resultado.arquivo.nomeArquivo,
    documentId: "",
    emCache: false,
    usarDownloadArquivo: true,
    avisoScriptDesatualizado: resultado.arquivo.avisoScriptDesatualizado,
  };
}

export async function obterVariaveisMinutaProposta(
  userId: number,
  propostaId: number,
  options?: MinutaVariaveisOpcoes,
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
  propostaId: number,
  options?: MinutaVariaveisOpcoes,
): Promise<MinutaPropostaVariaveis> {
  return carregarVariaveisParaProposta(propostaId, options);
}
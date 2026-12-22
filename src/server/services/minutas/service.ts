import type { acordo_modelo_minuta } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { permissionsForUserId } from "@/lib/db/repositories/identity-repository";
import { listDebtsByUnit } from "@/lib/db/repositories/debt-repository";
import { listResponsiblePartiesByIds } from "@/lib/db/repositories/responsible-party-repository";
import { listUnitLinksByUnit } from "@/lib/db/repositories/unit-repository";
import {
  findNegotiationProposalById,
  listAgreementInstallmentsByProposal,
  listAgreementPayments,
} from "@/lib/db/repositories/negotiation-repository";
import { calcularResumoAcordo } from "@/lib/acordos/resumo";
import {
  exibirAvisoMinutaSemParcelasCronograma,
  MENSAGEM_AVISO_MINUTA_SEM_PARCELAS,
} from "@/lib/negociacoes/helpers";
import { primeiroVencimentoPadraoAcordo } from "@/lib/negociacoes/gerar-cronograma";
import type { PropostaNegociacao } from "@/data/catalogo";
import { hojeIsoOperacional } from "@/lib/datetime/fuso-operacional";
import { loadCadastrosForScope } from "@/lib/db/cadastros-scope";
import {
  montarAnexoComposicaoDebitos,
  resolverDebitoIdsVinculadosProposta,
  type AnexoComposicaoDebitos,
} from "@/lib/minutas/composicao-anexo-debitos";
import { aplicarAnexoComposicaoNoDocx } from "@/lib/minutas/docx-anexo-injetar";
import { converterDocxParaPdfLocal } from "@/lib/minutas/docx-para-pdf-local";
import { listProposalDebtLinksByProposal } from "@/lib/db/repositories/negotiation-proposal-debt-repository";
import {
  aplicarComplementoCadastroMinuta,
  type MinutaComplementoInput,
} from "@/lib/minutas/complementar-cadastro-minuta";
import { montarTituloBaseArquivoMinuta } from "@/lib/minutas/formatar-documento";
import { montarMapaVariaveisMinuta } from "@/lib/minutas/preencher-variaveis";
import {
  filtrarPendenciasParcelamentoSemCronograma,
  cnpjCredorCondominioParaMinuta,
  identificadorExternoParaCnpjCredorMinuta,
  listarPendenciasVariaveisMinuta,
  type MinutaVariavelPendente,
} from "@/lib/minutas/pendencias-variaveis";
import { contatoResponsavelDaUnidade } from "@/shared/lib/contato-responsavel";
import { writeAuditLog } from "@/lib/db/repositories/audit-repository";
import { temPermissao } from "@/lib/permissions/check";
import { assertLeituraProposta } from "@/lib/negociacoes/service";
import { parseCondominioIdsJson, serializarCondominioIds } from "@/lib/minutas/json-condominios";
import {
  extrairIdGoogleDocumento,
  urlEditarGoogleDocumento,
  urlExportarGoogleDocumento,
} from "@/lib/minutas/google-document";
import { tituloEhModeloMinutaListavel } from "@/lib/minutas/filtro-titulo-modelo";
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

export type GoogleDocsModeloMinuta = {
  id: string;
  titulo: string;
  editUrl: string;
  atualizadoEm: string;
};

/** URLs distintas para tentar listar modelos no Drive (dedicada, depois principal). */
function urlsWebAppListagemMinutaModelos(): string[] {
  const dedicada = process.env.MINUTA_GOOGLE_DOCS_LIST_WEB_APP_URL?.trim() || "";
  const principal = process.env.MINUTA_GOOGLE_SCRIPT_WEB_APP_URL?.trim() || "";
  const urls: string[] = [];
  if (dedicada) urls.push(dedicada);
  if (principal && principal !== dedicada) urls.push(principal);
  return urls;
}

export function minutaErroListagemDriveRecuperavel(mensagem: string): boolean {
  if (/listarModelosGoogleDocs/i.test(mensagem) && /desconhecida/i.test(mensagem)) return true;
  if (/ainda não está disponível/i.test(mensagem)) return true;
  if (/versão antiga/i.test(mensagem)) return true;
  return false;
}

function normalizarDocumentosListagemScript(json: MinutaScriptRespostaJson): GoogleDocsModeloMinuta[] {
  const lista = json.documentos;
  if (!Array.isArray(lista)) {
    throw new MinutaServiceError("Resposta inválida ao listar documentos no Google Drive.", 502);
  }
  return lista
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const row = item as Record<string, unknown>;
      const id = typeof row.id === "string" ? row.id.trim() : "";
      const titulo = typeof row.titulo === "string" ? row.titulo.trim() : "";
      const editUrl =
        typeof row.editUrl === "string" && row.editUrl.trim()
          ? row.editUrl.trim()
          : id
            ? urlEditarGoogleDocumento(id)
            : "";
      const atualizadoEm = typeof row.atualizadoEm === "string" ? row.atualizadoEm : "";
      if (!id || !titulo || !tituloEhModeloMinutaListavel(titulo)) return null;
      return { id, titulo, editUrl, atualizadoEm };
    })
    .filter((item): item is GoogleDocsModeloMinuta => item !== null);
}

export async function listarGoogleDocsModelosMinuta(
  userId: number,
  options?: { busca?: string; limite?: number },
): Promise<GoogleDocsModeloMinuta[]> {
  await assertPermissao(userId, "ler");
  const payload = {
    ...(options?.busca?.trim() ? { busca: options.busca.trim() } : {}),
    ...(options?.limite != null ? { limite: options.limite } : {}),
  };
  const urls = urlsWebAppListagemMinutaModelos();
  if (urls.length === 0) {
    throw new MinutaServiceError("Geração automática do termo indisponível. Peça ao administrador do escritório.", 503);
  }
  let ultimoErro: MinutaServiceError | null = null;
  for (const url of urls) {
    for (const metodo of ["get", "post"] as const) {
      try {
        const json =
          metodo === "get"
            ? await getMinutaGoogleScriptListagem(payload, url)
            : await postMinutaGoogleScriptListagem(payload, url);
        return normalizarDocumentosListagemScript(json);
      } catch (error) {
        if (error instanceof MinutaServiceError && minutaErroListagemDriveRecuperavel(error.message)) {
          ultimoErro = error;
          continue;
        }
        throw error;
      }
    }
  }
  throw ultimoErro ?? new MinutaServiceError("Não foi possível listar os documentos no Google Drive.", 502);
}

const TIPO_MINUTA_PADRAO_DRIVE = "termo_acordo_extrajudicial";

/** Item da tela Minutas: documento no Drive + configuração opcional no banco. */
export type MinutaDoGoogleDrive = {
  id: string | null;
  titulo: string;
  tipo: string;
  googleDocumentId: string;
  urlGoogleDocs: string;
  padrao: boolean;
  condominioIds: number[];
  vinculada: boolean;
  atualizadoEmDrive: string | null;
};

export type ResultadoListagemMinutasDrive = {
  minutas: MinutaDoGoogleDrive[];
  avisoListagemDrive?: string;
};

async function listarMinutasDoGoogleDriveApartirDoBanco(
  userId: number,
  options?: { busca?: string },
): Promise<MinutaDoGoogleDrive[]> {
  await assertPermissao(userId, "ler");
  const busca = options?.busca?.trim().toLowerCase() ?? "";
  const rows = await prisma.acordo_modelo_minuta.findMany({
    orderBy: { titulo: "asc" },
    select: {
      id: true,
      titulo: true,
      tipo: true,
      id_documento_google: true,
      padrao: true,
      condominios_json: true,
      atualizado_em: true,
    },
  });
  const lista: MinutaDoGoogleDrive[] = [];
  for (const row of rows) {
    const docId = row.id_documento_google?.trim();
    if (!docId) continue;
    const titulo = row.titulo.trim();
    if (busca && !titulo.toLowerCase().includes(busca)) continue;
    lista.push({
      id: row.id,
      titulo,
      tipo: row.tipo,
      googleDocumentId: docId,
      urlGoogleDocs: urlEditarGoogleDocumento(docId),
      padrao: row.padrao,
      condominioIds: parseCondominioIdsJson(row.condominios_json),
      vinculada: true,
      atualizadoEmDrive: row.atualizado_em.toISOString(),
    });
  }
  return lista;
}

function cruzarDocumentosDriveComVinculos(
  documentos: GoogleDocsModeloMinuta[],
  rows: Array<{
    id: string;
    titulo: string;
    tipo: string;
    id_documento_google: string | null;
    padrao: boolean;
    condominios_json: string | null;
  }>,
): MinutaDoGoogleDrive[] {
  const porDocId = new Map<string, (typeof rows)[number]>();
  for (const row of rows) {
    const docId = row.id_documento_google?.trim();
    if (docId) porDocId.set(docId, row);
  }

  const lista: MinutaDoGoogleDrive[] = documentos.map((doc) => {
    const vinculo = porDocId.get(doc.id);
    if (vinculo) {
      return {
        id: vinculo.id,
        titulo: doc.titulo,
        tipo: vinculo.tipo,
        googleDocumentId: doc.id,
        urlGoogleDocs: doc.editUrl || urlEditarGoogleDocumento(doc.id),
        padrao: vinculo.padrao,
        condominioIds: parseCondominioIdsJson(vinculo.condominios_json),
        vinculada: true,
        atualizadoEmDrive: doc.atualizadoEm || null,
      };
    }
    return {
      id: null,
      titulo: doc.titulo,
      tipo: TIPO_MINUTA_PADRAO_DRIVE,
      googleDocumentId: doc.id,
      urlGoogleDocs: doc.editUrl || urlEditarGoogleDocumento(doc.id),
      padrao: false,
      condominioIds: [],
      vinculada: false,
      atualizadoEmDrive: doc.atualizadoEm || null,
    };
  });

  lista.sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"));
  return lista;
}

/** Lista Google Docs da conta do escritório e cruza com vínculos salvos no sistema. */
export async function listarMinutasDoGoogleDrive(
  userId: number,
  options?: { busca?: string; limite?: number },
): Promise<ResultadoListagemMinutasDrive> {
  await assertPermissao(userId, "ler");
  const rows = await prisma.acordo_modelo_minuta.findMany({
    select: {
      id: true,
      titulo: true,
      tipo: true,
      id_documento_google: true,
      padrao: true,
      condominios_json: true,
    },
  });

  try {
    const documentos = await listarGoogleDocsModelosMinuta(userId, options);
    return { minutas: cruzarDocumentosDriveComVinculos(documentos, rows) };
  } catch (error) {
    if (!(error instanceof MinutaServiceError) || !minutaErroListagemDriveRecuperavel(error.message)) {
      throw error;
    }
    const minutas = await listarMinutasDoGoogleDriveApartirDoBanco(userId, options);
    if (minutas.length === 0) {
      throw error;
    }
    return {
      minutas,
      avisoListagemDrive:
        "Não foi possível sincronizar com o Google Drive neste momento. Exibindo os modelos já cadastrados no sistema. " +
        "Para listar todos os Docs do Drive, reimplante o Apps Script (ação listarModelosGoogleDocs) ou configure MINUTA_GOOGLE_DOCS_LIST_WEB_APP_URL.",
    };
  }
}

/** Salva tipo / padrão / condomínios para um documento que já existe no Google Drive. */
export async function vincularMinutaDocumentoGoogle(
  actorUserId: number,
  googleDocumentId: string,
  input: Omit<MinutaInput, "linkGoogleDocs"> & { linkGoogleDocs?: string },
  meta?: { ip?: string; userAgent?: string },
): Promise<MinutaTemplate> {
  const docId = extrairIdGoogleDocumento(googleDocumentId) ?? googleDocumentId.trim();
  if (!docId) {
    throw new MinutaServiceError("ID do Google Docs inválido.", 400);
  }
  const linkGoogleDocs = input.linkGoogleDocs?.trim() || urlEditarGoogleDocumento(docId);
  const dados = validarEntrada({ ...input, linkGoogleDocs });

  const existente = await prisma.acordo_modelo_minuta.findFirst({
    where: { id_documento_google: docId },
    select: { id: true },
  });

  if (existente) {
    return atualizarMinuta(actorUserId, existente.id, { ...input, linkGoogleDocs }, meta);
  }

  const perm = await permissionsForUserId(actorUserId);
  if (!temPermissao(perm, "minutas", "criar") && !temPermissao(perm, "minutas", "editar")) {
    throw new MinutaServiceError("Sem permissão para configurar minutas.", 403);
  }

  return criarMinuta(actorUserId, { ...input, linkGoogleDocs }, meta);
}

export async function desvincularMinutaDocumentoGoogle(
  actorUserId: number,
  googleDocumentId: string,
  meta?: { ip?: string; userAgent?: string },
): Promise<void> {
  await assertPermissao(actorUserId, "excluir");
  const docId = extrairIdGoogleDocumento(googleDocumentId) ?? googleDocumentId.trim();
  if (!docId) throw new MinutaServiceError("ID do Google Docs inválido.", 400);
  const row = await prisma.acordo_modelo_minuta.findFirst({
    where: { id_documento_google: docId },
    select: { id: true, padrao: true },
  });
  if (!row) return;
  await excluirMinuta(actorUserId, row.id, meta);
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
  const datasMinuta = await opcoesDatasMinutaEfetivas(proposta, options);
  const parcelasCronograma = (await listAgreementInstallmentsByProposal(propostaId))
    .filter((item) => !item.canceladoEm?.trim())
    .map((item) => ({ numero: item.numero, valorPrevisto: item.valorPrevisto }));
  const variaveis = montarMapaVariaveisMinuta({
    proposta,
    cadastros,
    primeiroVencimento: datasMinuta.primeiroVencimento,
    vencimentoBoletoHonorarios: datasMinuta.vencimentoBoletoHonorarios,
    parcelasCronograma,
  });
  const vinculosDebito = await listProposalDebtLinksByProposal(propostaId);
  const debitoIdsAnexo = resolverDebitoIdsVinculadosProposta(
    proposta,
    vinculosDebito.map((item) => item.debtId),
  );
  const anexoComposicaoDebitos = montarAnexoComposicaoDebitos(
    proposta,
    cadastros,
    variaveis.UNIDADE_TITULO?.trim() || "—",
    hojeIsoOperacional(),
    debitoIdsAnexo,
  );
  if (
    debitoIdsAnexo.length > 0 &&
    anexoComposicaoDebitos.linhas.length !== debitoIdsAnexo.length
  ) {
    throw new MinutaServiceError(
      `Nem todos os débitos vinculados entraram no Anexo I (${anexoComposicaoDebitos.linhas.length} de ${debitoIdsAnexo.length}). Confira os débitos da unidade e salve a proposta de novo.`,
      400,
    );
  }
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
  if (/PDF com o Anexo corrigido/i.test(error.message)) return false;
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
  build?: string;
  documentos?: unknown[];
  documentId?: string;
  fileName?: string;
  editUrl?: string;
  exportUrlDocx?: string;
  exportUrlPdf?: string;
  contentBase64?: string;
  pdfBase64?: string;
  linhasAnexoPayload?: number;
  linhasAnexoInseridas?: number;
  anexoInserido?: boolean;
};

function avisoScriptMinutaAnexoDesatualizado(
  json: MinutaScriptRespostaJson,
  linhasEsperadas: number,
): string | undefined {
  const build = json.build?.trim() ?? "";
  if (build && !/anexo-tabela-completa-v29|anexo-servidor/i.test(build)) {
    return "O Apps Script do termo está desatualizado (reimplante o Code.gs do repositório no Google). O Anexo I pode não listar todos os débitos.";
  }
  const payload = json.linhasAnexoPayload;
  const inseridas = json.linhasAnexoInseridas;
  const anexoNoServidor =
    /anexo-servidor/i.test(build) || (linhasEsperadas > 0 && json.anexoInserido === false && payload === linhasEsperadas);
  if (
    !anexoNoServidor &&
    linhasEsperadas > 0 &&
    typeof payload === "number" &&
    typeof inseridas === "number" &&
    (payload !== linhasEsperadas || inseridas !== linhasEsperadas)
  ) {
    return `O Google Docs inseriu ${inseridas} de ${linhasEsperadas} linhas no Anexo I. Reimplante o Apps Script e gere o termo de novo.`;
  }
  return undefined;
}

function configWebAppMinuta(): { webAppUrl: string; token: string } {
  const webAppUrl = process.env.MINUTA_GOOGLE_SCRIPT_WEB_APP_URL?.trim();
  const token = process.env.MINUTA_GOOGLE_SCRIPT_TOKEN?.trim();
  if (!webAppUrl || !token) {
    throw new MinutaServiceError("Geração automática do termo indisponível. Peça ao administrador do escritório.", 503);
  }
  return { webAppUrl, token };
}

/** URL do aplicativo da Web que lista modelos no Drive (opcional; padrão = MINUTA_GOOGLE_SCRIPT_WEB_APP_URL). */
function webAppUrlListagemMinutaModelos(): string {
  return (
    process.env.MINUTA_GOOGLE_DOCS_LIST_WEB_APP_URL?.trim() ||
    process.env.MINUTA_GOOGLE_SCRIPT_WEB_APP_URL?.trim() ||
    ""
  );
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

async function baixarExportGoogleDocumento(documentId: string, formato: MinutaDownloadFormato): Promise<ArrayBuffer> {
  const exportUrl = urlExportarGoogleDocumento(documentId, formato);
  const response = await fetch(exportUrl, {
    method: "GET",
    redirect: "follow",
    signal: AbortSignal.timeout(120_000),
  });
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
  return bytes;
}

/**
 * Corrige o Anexo I no DOCX com todos os débitos vinculados (no servidor, sem depender do layout do Apps Script).
 */
async function docxMinutaComAnexoCorrigido(
  documentId: string,
  anexo: AnexoComposicaoDebitos,
): Promise<ArrayBuffer> {
  const docx = await baixarExportGoogleDocumento(documentId, "docx");
  return aplicarAnexoComposicaoNoDocx(docx, anexo);
}

async function entregarMinutaComAnexoCorrigido(
  propostaId: number,
  documentId: string,
  formato: MinutaDownloadFormato,
  anexo: AnexoComposicaoDebitos,
  nomeBase?: string,
): Promise<MinutaGeracaoArquivo> {
  const nomeDocx = nomeArquivoMinuta(propostaId, "docx", nomeBase);
  const docxCorrigido = await docxMinutaComAnexoCorrigido(documentId, anexo);
  if (formato === "docx") {
    return {
      bytes: docxCorrigido,
      nomeArquivo: nomeDocx,
      contentType: MIME_MINUTA.docx,
    };
  }

  const nomePdf = nomeArquivoMinuta(propostaId, "pdf", nomeBase);
  try {
    const json = await postMinutaGoogleScript({
      modo: "importarDocx",
      propostaId,
      tituloArquivo: nomeBase?.replace(/\.(pdf|docx)$/i, "") ?? undefined,
      contentBase64: Buffer.from(docxCorrigido).toString("base64"),
      linhasAnexoEsperadas: anexo.linhas.length,
    });
    const exportUrl = json.exportUrlPdf?.trim();
    if (exportUrl) {
      const pdfResponse = await fetch(exportUrl, {
        method: "GET",
        redirect: "follow",
        signal: AbortSignal.timeout(120_000),
      });
      if (pdfResponse.ok) {
        const pdf = await pdfResponse.arrayBuffer();
        if (pdf.byteLength >= 100) {
          return {
            bytes: pdf,
            nomeArquivo: nomeArquivoMinuta(propostaId, "pdf", json.fileName ?? nomeBase),
            contentType: MIME_MINUTA.pdf,
          };
        }
      }
    }
  } catch {
    // Tenta conversão local (LibreOffice) abaixo.
  }

  try {
    const pdf = await converterDocxParaPdfLocal(docxCorrigido);
    return {
      bytes: pdf,
      nomeArquivo: nomePdf,
      contentType: MIME_MINUTA.pdf,
    };
  } catch {
    throw new MinutaServiceError(
      "Não foi possível gerar o PDF com o Anexo corrigido. Use DOCX, instale o LibreOffice no servidor (soffice) ou reimplante o Code.gs do repositório no Apps Script (modo importarDocx e Drive API v2 ou v3).",
      502,
    );
  }
}

function nomeArquivoMinuta(propostaId: number, formato: MinutaDownloadFormato, tituloBase?: string): string {
  const ext = formato === "pdf" ? ".pdf" : ".docx";
  const bruto = tituloBase?.trim() || `termo-acordo_proposta_${propostaId}`;
  const semExt = bruto.replace(/\.(pdf|docx)$/i, "");
  const nome = semExt + ext;
  return nome;
}

type MinutaGeracaoArquivo = {
  bytes: ArrayBuffer;
  nomeArquivo: string;
  contentType: string;
  avisoScriptDesatualizado?: string;
};

function combinarAvisosMinuta(...partes: Array<string | undefined>): string | undefined {
  const texto = partes.map((item) => item?.trim()).filter(Boolean).join(" ");
  return texto || undefined;
}

async function avisoMinutaCronogramaSemParcelas(proposta: PropostaNegociacao): Promise<string | undefined> {
  const parcelas = await listAgreementInstallmentsByProposal(proposta.id);
  const pagamentos = (await listAgreementPayments()).filter((item) => item.propostaId === proposta.id);
  const resumo = calcularResumoAcordo(proposta, parcelas, pagamentos);
  return exibirAvisoMinutaSemParcelasCronograma(proposta, resumo)
    ? MENSAGEM_AVISO_MINUTA_SEM_PARCELAS
    : undefined;
}

function corpoScriptMinuta(
  propostaId: number,
  payload: Awaited<ReturnType<typeof carregarVariaveisParaProposta>>,
  extras?: { regenerar?: boolean; primeiroVencimento?: string; vencimentoBoletoHonorarios?: string },
): Record<string, unknown> {
  const linhasAnexo = payload.anexoComposicaoDebitos.linhas.length;
  const corpo: Record<string, unknown> = {
    propostaId,
    googleDocumentId: payload.googleDocumentId,
    variaveis: payload.variaveis,
    anexoComposicaoDebitos: payload.anexoComposicaoDebitos,
    tituloModelo: payload.tituloModelo,
    dataArquivoIso: hojeIsoOperacional(),
    tituloArquivo: montarTituloBaseArquivoMinuta(payload.variaveis, hojeIsoOperacional()),
    // Sempre nova cópia ao gerar/baixar: evita termo no Drive sem recomposição completa do Anexo I.
    regenerar: true,
    // Anexo I completo é montado no servidor (DOCX); evita tabela pesada no Apps Script.
    anexoSomenteNoServidor: linhasAnexo > 0,
  };
  if (extras?.regenerar === false) corpo.regenerar = false;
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

  let bytes = bytesFromBase64Minuta(base64);
  if (formato === "docx") {
    bytes = await aplicarAnexoComposicaoNoDocx(bytes, payload.anexoComposicaoDebitos);
  }
  return {
    bytes,
    nomeArquivo: nomeArquivoMinuta(propostaId, formato, json.fileName),
    contentType: MIME_MINUTA[formato],
    avisoScriptDesatualizado: scriptNovo
      ? undefined
      : "Apps Script desatualizado: o arquivo passou pelo servidor (mais lento). Reimplante o Code.gs para download direto pelo Google.",
  };
}

type MinutaDownloadProcessado =
  | { modo: "google"; links: MinutaExportLinks; avisoScriptDesatualizado?: string }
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
  const avisoAnexoScript = avisoScriptMinutaAnexoDesatualizado(
    json,
    payload.anexoComposicaoDebitos.linhas.length,
  );
  const links = linksExportFromScriptJson(json, propostaId, formato);
  if (links?.documentId) {
    await persistirCacheMinutaProposta(propostaId, links.documentId);
    return { modo: "google", links, avisoScriptDesatualizado: avisoAnexoScript };
  }
  if (links) {
    return { modo: "google", links, avisoScriptDesatualizado: avisoAnexoScript };
  }

  const arquivo = await completarMinutaArquivoDesdeScript(propostaId, payload, formato, json);
  return {
    modo: "arquivo",
    arquivo: {
      ...arquivo,
      avisoScriptDesatualizado: combinarAvisosMinuta(avisoAnexoScript, arquivo.avisoScriptDesatualizado),
    },
  };
}

/** Gera o termo e devolve o arquivo; se o export do Google falhar, pede o binário ao Apps Script. */
export async function gerarArquivoMinutaProposta(
  userId: number,
  propostaId: number,
  options?: MinutaVariaveisOpcoes & { formato?: MinutaDownloadFormato; regenerar?: boolean },
): Promise<MinutaGeracaoArquivo> {
  const formato: MinutaDownloadFormato = options?.formato === "pdf" ? "pdf" : "docx";
  const proposta = await findNegotiationProposalById(propostaId);
  const avisoSemParcelas = proposta ? await avisoMinutaCronogramaSemParcelas(proposta) : undefined;
  const resultado = await processarDownloadMinutaProposta(userId, propostaId, options);
  if (resultado.modo === "arquivo") {
    return {
      ...resultado.arquivo,
      avisoScriptDesatualizado: combinarAvisosMinuta(
        avisoSemParcelas,
        resultado.arquivo.avisoScriptDesatualizado,
      ),
    };
  }

  try {
    const documentId = resultado.links.documentId?.trim();
    if (!documentId) {
      throw new MinutaServiceError("Documento da minuta não retornou ID do Google Docs.", 502);
    }
    const payload = await carregarVariaveisParaProposta(propostaId, options);
    const arquivo = await entregarMinutaComAnexoCorrigido(
      propostaId,
      documentId,
      formato,
      payload.anexoComposicaoDebitos,
      resultado.links.fileName,
    );
    return {
      ...arquivo,
      avisoScriptDesatualizado: combinarAvisosMinuta(
        avisoSemParcelas,
        resultado.avisoScriptDesatualizado,
        arquivo.avisoScriptDesatualizado,
      ),
    };
  } catch (error) {
    if (!erroMinutaRetentavel(error)) throw error;
    const payload = await carregarVariaveisParaProposta(propostaId, options);
    const fallback = await completarMinutaArquivoDesdeScript(propostaId, payload, formato, {
      documentId: resultado.links.documentId,
      fileName: resultado.links.fileName,
      exportUrlDocx: resultado.links.exportUrl,
      exportUrlPdf: resultado.links.exportUrl,
      editUrl: resultado.links.editUrl,
    });
    return {
      ...fallback,
      avisoScriptDesatualizado: combinarAvisosMinuta(avisoSemParcelas, fallback.avisoScriptDesatualizado),
    };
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
    const payload = await carregarVariaveisParaProposta(propostaId);
    const titulo = montarTituloBaseArquivoMinuta(payload.variaveis, hojeIsoOperacional());
    return {
      bytes,
      nomeArquivo: nomeArquivoMinuta(propostaId, formato, titulo),
      contentType: MIME_MINUTA[formato],
    };
  });
}

async function postMinutaGoogleScriptListagem(
  options: { busca?: string; limite?: number },
  webAppUrl: string,
): Promise<MinutaScriptRespostaJson> {
  const { token } = configWebAppMinuta();
  return postMinutaGoogleScriptUmaVez(
    {
      token,
      acao: "listarModelosGoogleDocs",
      ...(options.busca ? { busca: options.busca } : {}),
      ...(options.limite != null ? { limite: options.limite } : {}),
    },
    webAppUrl,
  );
}

/** Listagem de Docs no Drive (doGet); POST costuma falhar em alguns web apps do Apps Script. */
async function getMinutaGoogleScriptListagem(
  options: { busca?: string; limite?: number },
  webAppUrl: string,
): Promise<MinutaScriptRespostaJson> {
  const { token } = configWebAppMinuta();
  const params = new URLSearchParams({ token, acao: "listarModelosGoogleDocs" });
  if (options.busca) params.set("busca", options.busca);
  if (options.limite != null) params.set("limite", String(options.limite));
  const timeoutMs = Number(process.env.MINUTA_GOOGLE_SCRIPT_TIMEOUT_MS?.trim() || 10 * 60 * 1000);
  const url = `${webAppUrl.replace(/\/$/, "")}?${params.toString()}`;
  let response: Response;
  try {
    response = await fetch(url, {
      method: "GET",
      redirect: "follow",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new MinutaServiceError(
      "O aplicativo da Web que lista os documentos no Google Drive não respondeu. Confira MINUTA_GOOGLE_DOCS_LIST_WEB_APP_URL e a implantação.",
      502,
    );
  }
  const corpoTexto = Buffer.from(await response.arrayBuffer()).toString("utf8");
  let json: MinutaScriptRespostaJson;
  try {
    json = JSON.parse(corpoTexto) as MinutaScriptRespostaJson;
  } catch {
    const trecho = corpoTexto.replace(/\s+/g, " ").trim().slice(0, 200);
    throw new MinutaServiceError(
      trecho ? `Resposta inesperada ao listar documentos: ${trecho}` : "Não foi possível listar os documentos no Google Drive.",
      502,
    );
  }
  if (!response.ok || json.error?.trim()) {
    throw new MinutaServiceError(
      mensagemErroMinutaScript(json.error?.trim() || "Não foi possível listar os documentos no Google Drive."),
      502,
    );
  }
  return json;
}

async function postMinutaGoogleScriptUmaVez(
  corpo: Record<string, unknown>,
  webAppUrlOverride?: string,
): Promise<MinutaScriptRespostaJson> {
  const { webAppUrl: webAppUrlPadrao, token } = configWebAppMinuta();
  const webAppUrl = webAppUrlOverride?.trim() || webAppUrlPadrao;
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

async function postMinutaGoogleScript(
  corpo: Record<string, unknown>,
  webAppUrlOverride?: string,
): Promise<MinutaScriptRespostaJson> {
  return comRetryMinuta(() => postMinutaGoogleScriptUmaVez(corpo, webAppUrlOverride));
}

function mensagemErroMinutaScript(erro: string): string {
  if (/quota exceeded/i.test(erro) || /rate limit/i.test(erro) || /docs\.documents\.batchUpdate/i.test(erro)) {
    return "Cota da API do Google Docs esgotada. Aguarde cerca de 1 minuto e tente baixar a minuta de novo.";
  }
  if (/listarModelosGoogleDocs/i.test(erro) && /desconhecida/i.test(erro)) {
    return (
      "A listagem de minutas no Google Drive ainda não está disponível neste Apps Script (versão antiga). " +
      "Implante uma nova versão com a ação listarModelosGoogleDocs ou configure MINUTA_GOOGLE_DOCS_LIST_WEB_APP_URL " +
      "apontando para o aplicativo da Web de listagem (veja docs/modulos/minutas-google-script.md)."
    );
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

export type MinutaPendenciasContexto = {
  condominioId: number;
  condominioNome: string;
  unidadeId: number;
  responsavelId: number | null;
  condominio: {
    cnpjCredor: string;
    logradouro: string;
    numero: string;
    complemento: string;
    cidade: string;
    estado: string;
    cep: string;
  };
  responsavel: {
    nome: string;
    cpfCnpj: string;
    endereco: string;
  } | null;
  opcoesMinuta: MinutaVariaveisOpcoes;
};

export type MinutaPendenciasProposta = {
  pendencias: MinutaVariavelPendente[];
  contexto: MinutaPendenciasContexto;
};

export async function obterPendenciasMinutaProposta(
  userId: number,
  propostaId: number,
  options?: MinutaVariaveisOpcoes,
): Promise<MinutaPendenciasProposta> {
  const payload = await obterVariaveisMinutaProposta(userId, propostaId, options);
  const proposta = await findNegotiationProposalById(propostaId);
  if (!proposta) throw new MinutaServiceError("Proposta não encontrada.", 404);
  const cadastros = await cadastrosParaMinutaProposta(proposta);
  const condominio = cadastros.condominios.find((item) => item.id === proposta.condominioId);
  const contato = contatoResponsavelDaUnidade(cadastros, proposta.unidadeId);
  const responsavel = contato.responsavelId
    ? cadastros.responsaveis.find((item) => item.id === contato.responsavelId)
    : undefined;
  const datasMinuta = await opcoesDatasMinutaEfetivas(proposta, options);
  const parcelas = await listAgreementInstallmentsByProposal(proposta.id);
  const pagamentos = (await listAgreementPayments()).filter((item) => item.propostaId === proposta.id);
  const resumoAcordo = calcularResumoAcordo(proposta, parcelas, pagamentos);
  let pendencias = listarPendenciasVariaveisMinuta(payload.variaveis);
  if (exibirAvisoMinutaSemParcelasCronograma(proposta, resumoAcordo)) {
    pendencias = filtrarPendenciasParcelamentoSemCronograma(pendencias);
  }
  return {
    pendencias,
    contexto: {
      condominioId: proposta.condominioId,
      condominioNome: condominio?.nome?.trim() ?? "",
      unidadeId: proposta.unidadeId,
      responsavelId: contato.responsavelId,
      condominio: {
        cnpjCredor: cnpjCredorCondominioParaMinuta(condominio),
        logradouro: condominio?.logradouro?.trim() ?? "",
        numero: condominio?.numero?.trim() ?? "",
        complemento: condominio?.complemento?.trim() ?? "",
        cidade: condominio?.cidade?.trim() ?? "",
        estado: condominio?.estado?.trim() ?? "",
        cep: condominio?.cep?.trim() ?? "",
      },
      responsavel: responsavel
        ? {
            nome: responsavel.nome?.trim() ?? "",
            cpfCnpj: identificadorExternoParaCnpjCredorMinuta(responsavel.cpfCnpj),
            endereco: responsavel.endereco?.trim() ?? "",
          }
        : null,
      opcoesMinuta: datasMinuta,
    },
  };
}

export type { MinutaComplementoInput } from "@/lib/minutas/complementar-cadastro-minuta";
export type { MinutaVariavelPendente } from "@/lib/minutas/pendencias-variaveis";

export async function complementarMinutaProposta(
  userId: number,
  propostaId: number,
  input: MinutaComplementoInput,
  meta?: { ip?: string; userAgent?: string },
): Promise<MinutaPendenciasProposta> {
  await validarGeracaoMinutaProposta(userId, propostaId);
  const proposta = await findNegotiationProposalById(propostaId);
  if (!proposta) throw new MinutaServiceError("Proposta não encontrada.", 404);
  const cadastros = await cadastrosParaMinutaProposta(proposta);
  const contato = contatoResponsavelDaUnidade(cadastros, proposta.unidadeId);
  await aplicarComplementoCadastroMinuta(
    userId,
    input,
    {
      condominioId: proposta.condominioId,
      unidadeId: proposta.unidadeId,
      responsavelId: contato.responsavelId,
    },
    meta,
  );
  return obterPendenciasMinutaProposta(userId, propostaId, {
    primeiroVencimento: input.primeiroVencimento,
    vencimentoBoletoHonorarios: input.vencimentoBoletoHonorarios,
  });
}
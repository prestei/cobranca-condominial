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
import { aplicarCifraoFullwidthNoDocx, gerarMinutaArquivoLocal } from "@/lib/minutas/docx";
import { listProposalDebtLinksByProposal } from "@/lib/db/repositories/negotiation-proposal-debt-repository";
import {
  aplicarComplementoCadastroMinuta,
  type MinutaComplementoInput,
} from "@/lib/minutas/complementar-cadastro-minuta";
import {
  montarTituloBaseArquivoMinuta,
  montarMapaVariaveisMinuta,
  tituloAnexoUnidadeDevedorMinuta,
  filtrarPendenciasParcelamentoSemCronograma,
  cnpjCredorCondominioParaMinuta,
  identificadorExternoParaCnpjCredorMinuta,
  listarPendenciasVariaveisMinuta,
  type MinutaVariavelPendente,
} from "@/lib/minutas/variaveis";
import { contatoResponsavelDaUnidade } from "@/shared/lib/contato-responsavel";
import { writeAuditLog } from "@/lib/db/repositories/audit-repository";
import { temPermissao } from "@/lib/permissions/check";
import { assertLeituraProposta } from "@/lib/negociacoes/service";
import {
  parseCondominioIdsJson,
  serializarCondominioIds,
  extrairIdGoogleDocumento,
  GoogleDocumentoMinutaErro,
  urlEditarGoogleDocumento,
  tituloEhModeloMinutaListavel,
  idMinutaEhPadraoFabrica,
  removerCondominiosDeOutrasMinutas,
  selecionarMinutaParaCondominio,
  tipoMinutaValido,
  type MinutaTemplate,
  rotuloTipoMinuta,
  MinutaServiceError,
  type MinutaDownloadFormato,
  type MinutaExportLinks,
  resolverUrlWebAppMinutaScript,
  MINUTA_GOOGLE_SCRIPT_TIMEOUT_MS,
} from "@/lib/minutas/modelo";
import { lancarErroPdfMinutaUsuario } from "@/lib/minutas/erro-pdf";
import { converterDocxParaPdfLocal } from "@/lib/minutas/docx-para-pdf-local";
import { registrarLogSistema } from "@/server/lib/log-sistema";
import { gravarPdfTempClicksign } from "@/lib/integracao-clicksign/pdf-temp-proposta";
import { findUnitById } from "@/lib/db/repositories/unit-repository";
import { scopeCondominiumIds } from "@/lib/db/service-context";
import { montarPropostaIndicativaParaMinutaUnidade } from "@/lib/minutas/proposta-indicativa-unidade";

export { MinutaServiceError };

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
  const principal = resolverUrlWebAppMinutaScript();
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
  const busca = options?.busca?.trim().toLowerCase() ?? "";
  const limite = options?.limite;

  const porId = new Map<string, GoogleDocsModeloMinuta>();

  const payload = {
    ...(options?.busca?.trim() ? { busca: options.busca.trim() } : {}),
    ...(options?.limite != null ? { limite: options.limite } : {}),
  };
  const urls = urlsWebAppListagemMinutaModelos();
  if (urls.length > 0) {
    let ultimoErro: MinutaServiceError | null = null;
    let listouViaScript = false;
    for (const url of urls) {
      for (const metodo of ["get", "post"] as const) {
        try {
          const json =
            metodo === "get"
              ? await getMinutaGoogleScriptListagem(payload, url)
              : await postMinutaGoogleScriptListagem(payload, url);
          for (const doc of normalizarDocumentosListagemScript(json)) {
            if (!porId.has(doc.id)) porId.set(doc.id, doc);
          }
          listouViaScript = true;
          ultimoErro = null;
          break;
        } catch (error) {
          if (error instanceof MinutaServiceError && minutaErroListagemDriveRecuperavel(error.message)) {
            ultimoErro = error;
            continue;
          }
          throw error;
        }
      }
      if (listouViaScript) break;
    }
    if (!listouViaScript && porId.size === 0) {
      throw ultimoErro ?? new MinutaServiceError("Não foi possível listar os documentos no Google Drive.", 502);
    }
  } else if (porId.size === 0) {
    throw new MinutaServiceError("Geração automática do termo indisponível. Peça ao administrador do escritório.", 503);
  }

  let merged = [...porId.values()];
  if (busca) {
    merged = merged.filter((doc) => doc.titulo.toLowerCase().includes(busca));
  }
  if (limite != null && limite > 0) {
    merged = merged.slice(0, limite);
  }
  merged.sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"));
  return merged;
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

  const idsNaLista = new Set(lista.map((item) => item.googleDocumentId));
  for (const row of rows) {
    const docId = row.id_documento_google?.trim();
    if (!docId || idsNaLista.has(docId)) continue;
    if (!tituloEhModeloMinutaListavel(row.titulo)) continue;
    lista.push({
      id: row.id,
      titulo: row.titulo,
      tipo: row.tipo,
      googleDocumentId: docId,
      urlGoogleDocs: urlEditarGoogleDocumento(docId),
      padrao: row.padrao,
      condominioIds: parseCondominioIdsJson(row.condominios_json),
      vinculada: true,
      atualizadoEmDrive: null,
    });
  }

  const somentePrefixoMinuta = lista.filter((item) => tituloEhModeloMinutaListavel(item.titulo));
  somentePrefixoMinuta.sort((a, b) => {
    if (a.padrao !== b.padrao) return a.padrao ? -1 : 1;
    return a.titulo.localeCompare(b.titulo, "pt-BR");
  });
  return somentePrefixoMinuta;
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
        "Para listar todos os Docs do Drive, reimplante o Apps Script (ação listarModelosGoogleDocs) ou confira a URL em modelo.ts (MINUTA_GOOGLE_SCRIPT_WEB_APP_URL_PADRAO).",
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

async function montarPayloadVariaveisMinuta(
  proposta: PropostaNegociacao,
  options?: MinutaVariaveisOpcoes,
): Promise<MinutaPropostaVariaveis> {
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
  const parcelasCronograma =
    proposta.id > 0
      ? (await listAgreementInstallmentsByProposal(proposta.id))
          .filter((item) => !item.canceladoEm?.trim())
          .map((item) => ({ numero: item.numero, valorPrevisto: item.valorPrevisto }))
      : [];
  const variaveis = montarMapaVariaveisMinuta({
    proposta,
    cadastros,
    primeiroVencimento: datasMinuta.primeiroVencimento,
    vencimentoBoletoHonorarios: datasMinuta.vencimentoBoletoHonorarios,
    parcelasCronograma,
  });
  const unidadeAnexo = cadastros.unidades.find((item) => item.id === proposta.unidadeId);
  const tituloAnexo = tituloAnexoUnidadeDevedorMinuta(
    unidadeAnexo?.identificacao,
    variaveis.DEVEDOR_NOME,
  );
  const vinculosDebito =
    proposta.id > 0 ? await listProposalDebtLinksByProposal(proposta.id) : [];
  const debitoIdsAnexo = resolverDebitoIdsVinculadosProposta(
    proposta,
    vinculosDebito.map((item) => item.debtId),
  );
  const anexoComposicaoDebitos = montarAnexoComposicaoDebitos(
    proposta,
    cadastros,
    tituloAnexo.trim() || "—",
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
    propostaId: proposta.id,
    tituloModelo: modelo.titulo,
    googleDocumentId,
    variaveis,
    anexoComposicaoDebitos,
  };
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
  return montarPayloadVariaveisMinuta(proposta, options);
}

async function assertLeituraMinutaUnidade(userId: number, unidadeId: number) {
  const perm = await permissionsForUserId(userId);
  if (!temPermissao(perm, "negociacoes", "ler") && !temPermissao(perm, "atendimentos", "ler")) {
    throw new MinutaServiceError("Sem permissão para gerar o termo.", 403);
  }
  const unidade = await findUnitById(unidadeId);
  if (!unidade) throw new MinutaServiceError("Unidade não encontrada.", 404);
  const escopo = await scopeCondominiumIds(userId);
  if (!escopo.has(unidade.condominioId)) {
    throw new MinutaServiceError("Unidade fora do seu escopo.", 403);
  }
  return unidade;
}

async function carregarVariaveisParaUnidade(
  userId: number,
  unidadeId: number,
  options?: MinutaVariaveisOpcoes,
): Promise<MinutaPropostaVariaveis> {
  const unidade = await assertLeituraMinutaUnidade(userId, unidadeId);
  const cadastros = await cadastrosParaMinutaProposta({
    unidadeId: unidade.id,
    condominioId: unidade.condominioId,
  } as PropostaNegociacao);
  const proposta = montarPropostaIndicativaParaMinutaUnidade(unidade, cadastros.debitos, userId);
  return montarPayloadVariaveisMinuta(proposta, options);
}

export type { MinutaDownloadFormato, MinutaExportLinks };

type MinutaListRow = {
  id: string;
  titulo: string;
  tipo: string;
  id_documento_google: string | null;
  padrao: boolean;
  condominios_json: string | null;
  criado_em: Date;
  atualizado_em: Date;
  criado_por_id: number | null;
};

function mapRowListagem(row: MinutaListRow): MinutaTemplate {
  const googleDocumentId = row.id_documento_google?.trim() || null;
  return {
    id: row.id,
    titulo: row.titulo,
    tipo: row.tipo,
    googleDocumentId,
    urlGoogleDocs: googleDocumentId ? urlEditarGoogleDocumento(googleDocumentId) : null,
    padrao: row.padrao,
    condominioIds: parseCondominioIdsJson(row.condominios_json),
    criadoEm: row.criado_em.toISOString(),
    atualizadoEm: row.atualizado_em.toISOString(),
    criadoPorId: row.criado_por_id,
  };
}

export async function listarMinutas(userId: number): Promise<MinutaTemplate[]> {
  await assertPermissao(userId, "ler");
  const rows = await prisma.acordo_modelo_minuta.findMany({
    orderBy: { titulo: "asc" },
    select: {
      id: true,
      titulo: true,
      tipo: true,
      id_documento_google: true,
      padrao: true,
      condominios_json: true,
      criado_em: true,
      atualizado_em: true,
      criado_por_id: true,
    },
  });
  return rows.map((row) => mapRowListagem(row));
}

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

type MinutaScriptRespostaJson = {
  ok?: boolean;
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

function configWebAppMinuta(webAppUrl: string): { webAppUrl: string; token: string } {
  const token = process.env.MINUTA_GOOGLE_SCRIPT_TOKEN?.trim();
  if (!token) {
    throw new MinutaServiceError("Token do Apps Script não configurado (MINUTA_GOOGLE_SCRIPT_TOKEN).", 503);
  }
  return { webAppUrl, token };
}

function tokenMinutaScriptParaPdf(webAppUrl: string): string {
  const token = process.env.MINUTA_GOOGLE_SCRIPT_TOKEN?.trim();
  if (!token) {
    lancarErroPdfMinutaUsuario(
      "MINUTA_GOOGLE_SCRIPT_TOKEN ausente no servidor (necessário para exportar PDF via Google Docs).",
      503,
    );
  }
  return token;
}

function lancarErroScriptPdfSeNaoForMensagemOperacional(erroBruto: string, fallback: string): void {
  const amigavel = mensagemErroMinutaScript(erroBruto.trim() || fallback);
  if (/cota|quota|rate limit|esgotada|aguarde cerca/i.test(amigavel)) {
    throw new MinutaServiceError(amigavel, 502);
  }
  lancarErroPdfMinutaUsuario(`Apps Script: ${erroBruto.trim() || fallback}`);
}

class MinutaScriptCallError extends Error {
  readonly build?: string;

  constructor(mensagem: string, build?: string) {
    super(mensagem);
    this.name = "MinutaScriptCallError";
    this.build = build;
  }
}

/** POST no web app; erros brutos (para retry/fallback), sem mensagem genérica ao usuário. */
async function postMinutaGoogleScriptWebAppInterno(corpo: Record<string, unknown>): Promise<MinutaScriptRespostaJson> {
  const webAppUrl = resolverUrlWebAppMinutaScript();
  if (!webAppUrl.includes("/macros/s/") || !webAppUrl.endsWith("/exec")) {
    throw new MinutaScriptCallError(`URL do Apps Script inválida: ${webAppUrl}`);
  }
  void registrarLogSistema({
    nivel: "info",
    origem: "minutas/pdf",
    mensagem: `POST Apps Script modo=${String(corpo.modo ?? corpo.formato ?? "—")}`,
    detalhe: webAppUrl,
  });
  const token = tokenMinutaScriptParaPdf(webAppUrl);
  const timeoutMs = MINUTA_GOOGLE_SCRIPT_TIMEOUT_MS;
  let response: Response;
  try {
    response = await fetch(webAppUrl.replace(/\/$/, ""), {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ token, ...corpo }),
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const detalhe = error instanceof Error ? error.message : String(error);
    throw new MinutaScriptCallError(`Falha de rede ao chamar Apps Script (${webAppUrl}): ${detalhe}`);
  }
  const corpoTexto = Buffer.from(await response.arrayBuffer()).toString("utf8");
  let json: MinutaScriptRespostaJson;
  try {
    json = JSON.parse(corpoTexto) as MinutaScriptRespostaJson;
  } catch {
    const trecho = corpoTexto.replace(/\s+/g, " ").trim().slice(0, 400);
    throw new MinutaScriptCallError(
      trecho ? `Resposta não JSON do Apps Script (HTTP ${response.status}): ${trecho}` : `Resposta não JSON (HTTP ${response.status}).`,
    );
  }
  if (!response.ok || json.error?.trim()) {
    const erroBruto = json.error?.trim() || `HTTP ${response.status}`;
    const amigavel = mensagemErroMinutaScript(erroBruto);
    if (/cota|quota|rate limit|esgotada|aguarde cerca/i.test(amigavel)) {
      throw new MinutaServiceError(amigavel, 502);
    }
    throw new MinutaScriptCallError(`Apps Script: ${erroBruto}`, json.build);
  }
  return json;
}

async function postMinutaGoogleScriptWebApp(corpo: Record<string, unknown>): Promise<MinutaScriptRespostaJson> {
  try {
    return await postMinutaGoogleScriptWebAppInterno(corpo);
  } catch (error) {
    if (error instanceof MinutaServiceError) throw error;
    const detalhe = error instanceof Error ? error.message : String(error);
    lancarErroPdfMinutaUsuario(detalhe);
  }
}

function deveTentarPdfLegadoAppsScript(mensagem: string): boolean {
  const m = mensagem.toLowerCase();
  return (
    /modelo sem documento google vinculado/.test(m) ||
    /informe contentbase64/.test(m) ||
    /servi[cç]o avan[cç]ado drive api/.test(m) ||
    /drive\.files/.test(m) ||
    /urlfetchapp/.test(m) ||
    /não retornou exporturlpdf/.test(m)
  );
}

function parecePdfValido(bytes: ArrayBuffer): boolean {
  if (bytes.byteLength < 100) return false;
  const head = new Uint8Array(bytes, 0, 4);
  return head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46;
}

async function baixarExportacaoNativaGoogle(url: string): Promise<ArrayBuffer> {
  const timeoutMs = MINUTA_GOOGLE_SCRIPT_TIMEOUT_MS;
  let response: Response;
  try {
    response = await fetch(url, {
      method: "GET",
      redirect: "follow",
      headers: { Accept: "application/pdf" },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const detalhe = error instanceof Error ? error.message : String(error);
    lancarErroPdfMinutaUsuario(`Falha ao baixar export PDF do Google (${url}): ${detalhe}`);
  }
  const bytes = await response.arrayBuffer();
  if (!response.ok || !parecePdfValido(bytes)) {
    const trecho = Buffer.from(bytes).toString("utf8").replace(/\s+/g, " ").trim().slice(0, 400);
    lancarErroPdfMinutaUsuario(
      trecho
        ? `Exportação PDF inválida (HTTP ${response.status}) url=${url}: ${trecho}`
        : `Exportação PDF inválida (HTTP ${response.status}) url=${url}`,
    );
  }
  return bytes;
}

async function pdfDaRespostaAppsScript(
  json: MinutaScriptRespostaJson,
  contexto: string,
): Promise<ArrayBuffer> {
  const exportUrlPdf = json.exportUrlPdf?.trim();
  if (exportUrlPdf) {
    return baixarExportacaoNativaGoogle(exportUrlPdf);
  }
  const base64 = json.pdfBase64?.trim() || json.contentBase64?.trim();
  if (base64) {
    const bytes = Buffer.from(base64, "base64");
    const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    if (parecePdfValido(buf)) return buf;
    lancarErroPdfMinutaUsuario(`${contexto}: pdfBase64/contentBase64 não é um PDF válido.`);
  }
  lancarErroPdfMinutaUsuario(
    `${contexto}: Apps Script não retornou exportUrlPdf nem pdfBase64 (documentId=${json.documentId ?? "—"}, build=${json.build ?? "—"}).`,
  );
}

/** Implantação antiga: copia o modelo no Drive e exporta PDF (sem republicar o DOCX do Node). */
async function exportarMinutaPdfLegadoAppsScript(
  propostaId: number,
  opcoes: {
    tituloArquivo: string;
    variaveis: Record<string, string>;
    googleDocumentId: string;
    anexoComposicaoDebitos: AnexoComposicaoDebitos;
  },
): Promise<ArrayBuffer> {
  const tituloArquivo = opcoes.tituloArquivo.replace(/\.(docx|pdf)$/i, "");
  const comum = {
    propostaId: String(propostaId),
    googleDocumentId: opcoes.googleDocumentId,
    variaveis: opcoes.variaveis,
    anexoComposicaoDebitos: opcoes.anexoComposicaoDebitos,
    tituloArquivo,
    dataArquivoIso: hojeIsoOperacional(),
    regenerar: true,
  };
  let json = await postMinutaGoogleScriptWebAppInterno({ modo: "exportar", ...comum });
  if (json.exportUrlPdf?.trim()) {
    return baixarExportacaoNativaGoogle(json.exportUrlPdf.trim());
  }
  json = await postMinutaGoogleScriptWebAppInterno({ formato: "pdf", ...comum });
  return pdfDaRespostaAppsScript(json, `PDF legado formato=pdf proposta ${propostaId}`);
}

/**
 * PDF a partir do DOCX já preenchido.
 * LibreOffice primeiro: o Drive `getAs(PDF)` duplica `$` (R$$675,60) e ignora `w:sz` pequeno da tabela.
 */
async function exportarMinutaPdfViaGoogleDocs(
  propostaId: number,
  docx: ArrayBuffer,
  opcoes: {
    tituloArquivo: string;
    variaveis: Record<string, string>;
    linhasAnexoEsperadas: number;
    googleDocumentId: string;
    anexoComposicaoDebitos: AnexoComposicaoDebitos;
  },
): Promise<ArrayBuffer> {
  if (docx.byteLength < 100) {
    lancarErroPdfMinutaUsuario(`DOCX vazio ou inválido para proposta ${propostaId}.`);
  }
  const tituloArquivo = opcoes.tituloArquivo.replace(/\.(docx|pdf)$/i, "");
  try {
    const pdfLocal = await converterDocxParaPdfLocal(docx);
    void registrarLogSistema({
      nivel: "info",
      origem: "minutas/pdf",
      mensagem: `PDF da minuta gerado no LibreOffice (proposta ${propostaId})`,
    });
    return pdfLocal;
  } catch (local) {
    const msgLocal = local instanceof Error ? local.message : String(local);
    void registrarLogSistema({
      nivel: "aviso",
      origem: "minutas/pdf",
      mensagem: `LibreOffice indisponível para proposta ${propostaId}; tentando Google Drive`,
      detalhe: msgLocal,
    });
  }

  const docxGoogle = aplicarCifraoFullwidthNoDocx(docx);
  try {
    const json = await postMinutaGoogleScriptWebAppInterno({
      modo: "importardocx",
      propostaId: String(propostaId),
      contentBase64: Buffer.from(docxGoogle).toString("base64"),
      tituloArquivo,
      variaveis: opcoes.variaveis,
      linhasAnexoEsperadas: opcoes.linhasAnexoEsperadas,
      dataArquivoIso: hojeIsoOperacional(),
    });
    return pdfDaRespostaAppsScript(json, `importardocx proposta ${propostaId}`);
  } catch (error) {
    const detalhe =
      error instanceof MinutaScriptCallError
        ? error.message
        : error instanceof Error
          ? error.message
          : String(error);
    const buildScript = error instanceof MinutaScriptCallError ? error.build : undefined;
    const detalheBuild = `${detalhe}${buildScript ? ` | build=${buildScript}` : ""}`;
    const tentarLegado = deveTentarPdfLegadoAppsScript(detalhe);
    if (tentarLegado) {
      void registrarLogSistema({
        nivel: "aviso",
        origem: "minutas/pdf",
        mensagem: `Apps Script importardocx falhou (proposta ${propostaId}); tentando exportação legada no Drive`,
        detalhe: detalheBuild,
      });
      try {
        return await exportarMinutaPdfLegadoAppsScript(propostaId, {
          tituloArquivo: opcoes.tituloArquivo,
          variaveis: opcoes.variaveis,
          googleDocumentId: opcoes.googleDocumentId,
          anexoComposicaoDebitos: opcoes.anexoComposicaoDebitos,
        });
      } catch (legado) {
        const msgLegado = legado instanceof Error ? legado.message : String(legado);
        lancarErroPdfMinutaUsuario(
          `PDF a partir do DOCX falhou (proposta ${propostaId}): LibreOffice e Google indisponíveis | google: ${detalheBuild} | legado: ${msgLegado}`,
        );
      }
    }
    lancarErroPdfMinutaUsuario(
      `PDF a partir do DOCX falhou (proposta ${propostaId}): LibreOffice: ver log | google: ${detalheBuild}`,
    );
  }
}

/** URL do aplicativo da Web que lista modelos no Drive (opcional `MINUTA_GOOGLE_DOCS_LIST_WEB_APP_URL`; senão o script do termo). */
function webAppUrlListagemMinutaModelos(): string {
  return resolverUrlWebAppMinutaScript();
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

async function avisoMinutaCronogramaSemParcelas(proposta: PropostaNegociacao): Promise<string | undefined> {
  const parcelas = await listAgreementInstallmentsByProposal(proposta.id);
  const pagamentos = (await listAgreementPayments()).filter((item) => item.propostaId === proposta.id);
  const resumo = calcularResumoAcordo(proposta, parcelas, pagamentos);
  return exibirAvisoMinutaSemParcelasCronograma(proposta, resumo)
    ? MENSAGEM_AVISO_MINUTA_SEM_PARCELAS
    : undefined;
}

function erroGeracaoMinutaLocal(error: unknown): MinutaServiceError {
  if (error instanceof MinutaServiceError) return error;
  if (error instanceof GoogleDocumentoMinutaErro) {
    return new MinutaServiceError(error.message, error.status);
  }
  if (error instanceof Error && error.message.trim()) {
    return new MinutaServiceError(error.message.trim(), 502);
  }
  return new MinutaServiceError("Não foi possível gerar o termo.", 502);
}

export function requestMeta(request: Request) {
  return {
    ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "",
    userAgent: request.headers.get("user-agent") ?? "",
  };
}

async function auditarGeracaoMinuta(
  userId: number,
  input: {
    origem: "proposta" | "unidade";
    registroId: string;
    formato: MinutaDownloadFormato;
    nomeArquivo: string;
    propostaId?: number;
    unidadeId?: number;
  },
  meta?: { ip?: string; userAgent?: string },
): Promise<void> {
  await writeAuditLog({
    entity: "agreement_minuta",
    recordId: input.registroId,
    action: "GENERATE",
    previousData: "",
    newData: JSON.stringify({
      origem: input.origem,
      ...(input.propostaId != null ? { proposta_id: input.propostaId } : {}),
      ...(input.unidadeId != null ? { unidade_id: input.unidadeId } : {}),
      formato: input.formato,
      nome_arquivo: input.nomeArquivo,
    }),
    changedFields: "formato, nome_arquivo",
    userId,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });
}

async function gerarArquivoMinutaPropostaInterno(
  userId: number,
  propostaId: number,
  options?: MinutaVariaveisOpcoes & { formato?: MinutaDownloadFormato },
  meta?: { ip?: string; userAgent?: string },
): Promise<MinutaGeracaoArquivo> {
  const formato: MinutaDownloadFormato = options?.formato === "pdf" ? "pdf" : "docx";
  await validarGeracaoMinutaProposta(userId, propostaId);

  const proposta = await findNegotiationProposalById(propostaId);
  if (!proposta) throw new MinutaServiceError("Proposta não encontrada.", 404);

  const avisoSemParcelas = await avisoMinutaCronogramaSemParcelas(proposta);
  const payload = await carregarVariaveisParaProposta(propostaId, options);
  if (!payload.googleDocumentId) {
    throw new MinutaServiceError("O modelo desta proposta não tem documento vinculado. Peça ao administrador.", 400);
  }

  const tituloBase = montarTituloBaseArquivoMinuta(payload.variaveis, hojeIsoOperacional());
  const nomeArquivo = nomeArquivoMinuta(propostaId, "docx", tituloBase);
  const exportarPdf =
    formato === "pdf"
      ? (docx: ArrayBuffer) =>
          exportarMinutaPdfViaGoogleDocs(propostaId, docx, {
            tituloArquivo: tituloBase,
            variaveis: payload.variaveis,
            linhasAnexoEsperadas: payload.anexoComposicaoDebitos.linhas.length,
            googleDocumentId: payload.googleDocumentId,
            anexoComposicaoDebitos: payload.anexoComposicaoDebitos,
          })
      : undefined;

  try {
    const arquivo = await comRetryMinuta(() =>
      gerarMinutaArquivoLocal({
        googleDocumentId: payload.googleDocumentId,
        variaveis: payload.variaveis,
        anexo: payload.anexoComposicaoDebitos,
        formato,
        nomeArquivo,
        exportarPdf,
      }),
    );
    if (formato === "pdf") {
      await gravarPdfTempClicksign(propostaId, arquivo.bytes, arquivo.nomeArquivo).catch(() => undefined);
    }
    await auditarGeracaoMinuta(
      userId,
      {
        origem: "proposta",
        registroId: String(propostaId),
        formato,
        nomeArquivo: arquivo.nomeArquivo,
        propostaId,
        unidadeId: proposta.unidadeId,
      },
      meta,
    );
    return {
      ...arquivo,
      avisoScriptDesatualizado: avisoSemParcelas,
    };
  } catch (error) {
    throw erroGeracaoMinutaLocal(error);
  }
}

/** Gera o termo no servidor (modelo do Drive → DOCX preenchido → Anexo I → DOCX/PDF). */
export async function gerarArquivoMinutaProposta(
  userId: number,
  propostaId: number,
  options?: MinutaVariaveisOpcoes & { formato?: MinutaDownloadFormato; regenerar?: boolean },
  meta?: { ip?: string; userAgent?: string },
): Promise<MinutaGeracaoArquivo> {
  return gerarArquivoMinutaPropostaInterno(userId, propostaId, options, meta);
}

/** Alias para compatibilidade: sempre gera o arquivo localmente (sem cópia preenchida no Drive). */
export async function baixarArquivoMinutaJaGerada(
  userId: number,
  propostaId: number,
  options: { formato?: MinutaDownloadFormato; documentId?: string },
  meta?: { ip?: string; userAgent?: string },
): Promise<MinutaGeracaoArquivo> {
  return gerarArquivoMinutaPropostaInterno(userId, propostaId, { formato: options.formato }, meta);
}

async function postMinutaGoogleScriptListagem(
  options: { busca?: string; limite?: number },
  webAppUrl: string,
): Promise<MinutaScriptRespostaJson> {
  const { token } = configWebAppMinuta(webAppUrl);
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
  const { token } = configWebAppMinuta(webAppUrl);
  const params = new URLSearchParams({ token, acao: "listarModelosGoogleDocs" });
  if (options.busca) params.set("busca", options.busca);
  if (options.limite != null) params.set("limite", String(options.limite));
  const timeoutMs = MINUTA_GOOGLE_SCRIPT_TIMEOUT_MS;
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
      "O aplicativo da Web que lista os documentos no Google Drive não respondeu. Confira a implantação do Apps Script (URL em modelo.ts).",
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

function mensagemErroMinutaScript(erro: string): string {
  if (/quota exceeded/i.test(erro) || /rate limit/i.test(erro) || /docs\.documents\.batchUpdate/i.test(erro)) {
    return "Cota da API do Google Docs esgotada. Aguarde cerca de 1 minuto e tente baixar a minuta de novo.";
  }
  if (/listarModelosGoogleDocs/i.test(erro) && /desconhecida/i.test(erro)) {
    return "A listagem de minutas no Google Drive ainda não está disponível.";
  }
  return erro;
}

/** Metadados do termo: link para editar o modelo no Drive e download via API do sistema. */
export async function obterExportMinutaProposta(
  userId: number,
  propostaId: number,
  options?: MinutaVariaveisOpcoes & { formato?: MinutaDownloadFormato; regenerar?: boolean },
): Promise<MinutaExportLinks> {
  const formato: MinutaDownloadFormato = options?.formato === "pdf" ? "pdf" : "docx";
  await validarGeracaoMinutaProposta(userId, propostaId);
  const payload = await carregarVariaveisParaProposta(propostaId, options);
  if (!payload.googleDocumentId) {
    throw new MinutaServiceError("O modelo desta proposta não tem documento vinculado. Peça ao administrador.", 400);
  }
  const tituloBase = montarTituloBaseArquivoMinuta(payload.variaveis, hojeIsoOperacional());
  const params = new URLSearchParams({ formato, regenerar: "1" });
  if (options?.primeiroVencimento?.trim()) params.set("primeiroVencimento", options.primeiroVencimento.trim());
  if (options?.vencimentoBoletoHonorarios?.trim()) {
    params.set("vencimentoBoletoHonorarios", options.vencimentoBoletoHonorarios.trim());
  }
  return {
    exportUrl: `/api/propostas/${propostaId}/minuta/download?${params.toString()}`,
    editUrl: urlEditarGoogleDocumento(payload.googleDocumentId),
    fileName: nomeArquivoMinuta(propostaId, formato, tituloBase),
    documentId: payload.googleDocumentId,
    emCache: false,
    usarDownloadArquivo: true,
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
  /** Responsável escolhido para contato (mesma regra dos atalhos de WhatsApp). */
  contato: {
    responsavelId: number | null;
    nome: string;
    telefone: string;
    whatsapp: string;
    email: string;
  };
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
      contato: {
        responsavelId: contato.responsavelId,
        nome: contato.nome,
        telefone: contato.telefone,
        whatsapp: contato.whatsapp,
        email: contato.email,
      },
      opcoesMinuta: datasMinuta,
    },
  };
}

export type { MinutaComplementoInput } from "@/lib/minutas/complementar-cadastro-minuta";
export type { MinutaVariavelPendente };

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

export async function obterVariaveisMinutaUnidade(
  userId: number,
  unidadeId: number,
  options?: MinutaVariaveisOpcoes,
): Promise<MinutaPropostaVariaveis> {
  return carregarVariaveisParaUnidade(userId, unidadeId, options);
}

export async function obterPendenciasMinutaUnidade(
  userId: number,
  unidadeId: number,
  options?: MinutaVariaveisOpcoes,
): Promise<MinutaPendenciasProposta> {
  const payload = await carregarVariaveisParaUnidade(userId, unidadeId, options);
  const unidade = await findUnitById(unidadeId);
  if (!unidade) throw new MinutaServiceError("Unidade não encontrada.", 404);
  const cadastros = await cadastrosParaMinutaProposta({
    unidadeId: unidade.id,
    condominioId: unidade.condominioId,
  } as PropostaNegociacao);
  const propostaIndicativa = montarPropostaIndicativaParaMinutaUnidade(
    unidade,
    cadastros.debitos,
    userId,
  );
  const condominio = cadastros.condominios.find((item) => item.id === unidade.condominioId);
  const contato = contatoResponsavelDaUnidade(cadastros, unidadeId);
  const responsavel = contato.responsavelId
    ? cadastros.responsaveis.find((item) => item.id === contato.responsavelId)
    : undefined;
  const datasMinuta = await opcoesDatasMinutaEfetivas(propostaIndicativa, options);
  let pendencias = listarPendenciasVariaveisMinuta(payload.variaveis);
  pendencias = filtrarPendenciasParcelamentoSemCronograma(pendencias);
  return {
    pendencias,
    contexto: {
      condominioId: unidade.condominioId,
      condominioNome: condominio?.nome?.trim() ?? "",
      unidadeId: unidade.id,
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
      contato: {
        responsavelId: contato.responsavelId,
        nome: contato.nome,
        telefone: contato.telefone,
        whatsapp: contato.whatsapp,
        email: contato.email,
      },
      opcoesMinuta: datasMinuta,
    },
  };
}

/** Gera o termo a partir do cadastro da unidade (sem acordo confirmado). */
export async function gerarArquivoMinutaUnidade(
  userId: number,
  unidadeId: number,
  options?: MinutaVariaveisOpcoes & { formato?: MinutaDownloadFormato; regenerar?: boolean },
  meta?: { ip?: string; userAgent?: string },
): Promise<MinutaGeracaoArquivo> {
  const formato: MinutaDownloadFormato = options?.formato === "pdf" ? "pdf" : "docx";
  const payload = await carregarVariaveisParaUnidade(userId, unidadeId, options);
  if (!payload.googleDocumentId) {
    throw new MinutaServiceError("O modelo desta unidade não tem documento vinculado. Peça ao administrador.", 400);
  }

  const tituloBase = montarTituloBaseArquivoMinuta(payload.variaveis, hojeIsoOperacional());
  const nomeArquivo = nomeArquivoMinuta(unidadeId, "docx", tituloBase);
  const exportarPdf =
    formato === "pdf"
      ? (docx: ArrayBuffer) =>
          exportarMinutaPdfViaGoogleDocs(unidadeId, docx, {
            tituloArquivo: tituloBase,
            variaveis: payload.variaveis,
            linhasAnexoEsperadas: payload.anexoComposicaoDebitos.linhas.length,
            googleDocumentId: payload.googleDocumentId,
            anexoComposicaoDebitos: payload.anexoComposicaoDebitos,
          })
      : undefined;

  try {
    const arquivo = await comRetryMinuta(() =>
      gerarMinutaArquivoLocal({
        googleDocumentId: payload.googleDocumentId,
        variaveis: payload.variaveis,
        anexo: payload.anexoComposicaoDebitos,
        formato,
        nomeArquivo,
        exportarPdf,
      }),
    );
    await auditarGeracaoMinuta(
      userId,
      {
        origem: "unidade",
        registroId: String(unidadeId),
        formato,
        nomeArquivo: arquivo.nomeArquivo,
        unidadeId,
      },
      meta,
    );
    return arquivo;
  } catch (error) {
    throw erroGeracaoMinutaLocal(error);
  }
}

export async function complementarMinutaUnidade(
  userId: number,
  unidadeId: number,
  input: MinutaComplementoInput,
  meta?: { ip?: string; userAgent?: string },
): Promise<MinutaPendenciasProposta> {
  const unidade = await assertLeituraMinutaUnidade(userId, unidadeId);
  const cadastros = await cadastrosParaMinutaProposta({
    unidadeId: unidade.id,
    condominioId: unidade.condominioId,
  } as PropostaNegociacao);
  const contato = contatoResponsavelDaUnidade(cadastros, unidadeId);
  await aplicarComplementoCadastroMinuta(
    userId,
    input,
    {
      condominioId: unidade.condominioId,
      unidadeId: unidade.id,
      responsavelId: contato.responsavelId,
    },
    meta,
  );
  return obterPendenciasMinutaUnidade(userId, unidadeId, {
    primeiroVencimento: input.primeiroVencimento,
    vencimentoBoletoHonorarios: input.vencimentoBoletoHonorarios,
  });
}
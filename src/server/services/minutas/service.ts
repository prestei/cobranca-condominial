import type { AgreementMinutaTemplate } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { permissionsForUserId } from "@/lib/db/repositories/identity-repository";
import { findNegotiationProposalById, updateNegotiationProposal } from "@/lib/db/repositories/negotiation-repository";
import { loadCadastrosForScope } from "@/lib/db/cadastros-scope";
import { writeAuditLog } from "@/lib/db/repositories/audit-repository";
import { temPermissao } from "@/lib/permissions/check";
import { assertLeituraProposta } from "@/lib/negociacoes/service";
import { parseCondominioIdsJson, serializarCondominioIds } from "@/lib/minutas/json-condominios";
import { montarContextoPdfTermoAcordo } from "@/lib/minutas/contexto-pdf-termo";
import { arquivoPdfValido, bufferPdfTemplate } from "@/lib/minutas/pdf-template-buffer";
import { gerarPdfMinutaHtml, gerarPdfTermoAcordo } from "@/lib/minutas/gerar-pdf-termo-acordo";
import { preencherMarcadoresNoPdf } from "@/lib/minutas/preencher-pdf-minuta";
import { conteudoMinutaEPlaceholder, resolverHtmlMinuta } from "@/lib/minutas/template-termo-padrao-html";
import { gravarPdfNoModelo } from "@/lib/minutas/gravar-pdf-modelo";
import { lerOuPersistirPdfMinuta } from "@/lib/minutas/persistir-pdf-minuta";
import { sanitizarHtmlMinuta } from "@/lib/minutas/sanitize-html";
import { idMinutaEhPadraoFabrica } from "@/lib/minutas/ids";
import { removerCondominiosDeOutrasMinutas, selecionarMinutaParaCondominio } from "@/lib/minutas/resolver";
import { tipoMinutaValido, type MinutaTemplate, rotuloTipoMinuta } from "@/lib/minutas/tipos";

export class MinutaServiceError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export type MinutaInput = {
  titulo: string;
  tipo: string;
  conteudoHtml: string;
  padrao: boolean;
  condominioIds: number[];
  pdfBase64?: string;
};

const MAX_PDF_BYTES = 12 * 1024 * 1024;

function decodificarPdfBase64(bruto: string): Buffer {
  const normalizado = bruto.replace(/^data:application\/pdf;base64,/i, "").trim();
  if (!normalizado) throw new MinutaServiceError("PDF inválido.", 400);
  let pdf: Buffer;
  try {
    pdf = Buffer.from(normalizado, "base64");
  } catch {
    throw new MinutaServiceError("PDF inválido.", 400);
  }
  if (pdf.byteLength <= 0 || pdf.byteLength > MAX_PDF_BYTES) {
    throw new MinutaServiceError("PDF inválido ou muito grande.", 400);
  }
  if (!arquivoPdfValido(pdf)) throw new MinutaServiceError("O arquivo não é um PDF válido.", 400);
  return pdf;
}

function isoDateTime(value: Date): string {
  return value.toISOString();
}

function mapRow(row: AgreementMinutaTemplate): MinutaTemplate {
  return {
    id: row.id,
    titulo: row.title,
    tipo: row.type,
    conteudoHtml: row.contentHtml,
    temPdf: Boolean(bufferPdfTemplate(row)),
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

function validarEntrada(input: MinutaInput): MinutaInput {
  const titulo = input.titulo.trim();
  if (!titulo) throw new MinutaServiceError("Informe o título da minuta.", 400);
  const tipo = input.tipo.trim();
  if (!tipoMinutaValido(tipo)) throw new MinutaServiceError("Tipo de minuta inválido.", 400);
  const brutoHtml = input.conteudoHtml.trim();
  let conteudoHtml =
    brutoHtml === "<!-- pdf -->" ? "<!-- pdf -->" : sanitizarHtmlMinuta(input.conteudoHtml);
  if (!conteudoHtml.trim()) conteudoHtml = "<!-- pdf -->";
  const padrao = input.padrao === true;
  let condominioIds = [...new Set(input.condominioIds.filter((id) => id > 0))];
  if (padrao) condominioIds = [];
  const pdfBase64 = input.pdfBase64?.trim() || undefined;
  return { titulo, tipo, conteudoHtml, padrao, condominioIds, pdfBase64 };
}

async function aplicarRegrasPadraoECondominios(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  minutaId: string,
  padrao: boolean,
  condominioIds: number[],
) {
  const todas = await tx.agreementMinutaTemplate.findMany();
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
  const patches = removerCondominiosDeOutrasMinutas(todas, minutaId, condominioIds);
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

export async function listarMinutas(userId: number): Promise<MinutaTemplate[]> {
  await assertPermissao(userId, "ler");
  const rows = await prisma.agreementMinutaTemplate.findMany({ orderBy: { title: "asc" } });
  return rows.map(mapRow);
}

export async function obterMinuta(userId: number, id: string): Promise<MinutaTemplate> {
  await assertPermissao(userId, "ler");
  const row = await prisma.agreementMinutaTemplate.findUnique({ where: { id } });
  if (!row) throw new MinutaServiceError("Minuta não encontrada.", 404);
  return mapRow(row);
}

export async function obterMinutaPadraoFabrica(userId: number): Promise<MinutaTemplate> {
  await assertPermissao(userId, "ler");
  const row = await prisma.agreementMinutaTemplate.findFirst({ where: { isDefault: true } });
  if (!row) {
    throw new MinutaServiceError("Minuta padrão não encontrada. Execute as migrations do banco.", 500);
  }
  return mapRow(row);
}

export async function atualizarMinutaPadraoFabrica(
  actorUserId: number,
  input: Omit<MinutaInput, "padrao" | "condominioIds"> & { pdfBase64?: string },
  meta?: { ip?: string; userAgent?: string },
): Promise<MinutaTemplate> {
  const atual = await prisma.agreementMinutaTemplate.findFirst({ where: { isDefault: true } });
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

export async function importarMinutaPdf(
  actorUserId: number,
  input: MinutaInput,
  pdf: Buffer,
  meta?: { ip?: string; userAgent?: string },
  opcoes?: { atualizarPadrao?: boolean },
): Promise<MinutaTemplate> {
  const perm = await permissionsForUserId(actorUserId);
  if (!temPermissao(perm, "minutas", "criar") && !temPermissao(perm, "minutas", "editar")) {
    throw new MinutaServiceError("Sem permissão para importar minuta.", 403);
  }
  if (!arquivoPdfValido(pdf)) throw new MinutaServiceError("O arquivo não é um PDF válido.", 400);
  if (pdf.byteLength > MAX_PDF_BYTES) throw new MinutaServiceError("PDF muito grande. Limite de 12 MiB.", 400);
  const dados = validarEntrada(input);

  const atualizarPadrao =
    opcoes?.atualizarPadrao === true ||
    (!dados.padrao && dados.condominioIds.length === 0 && opcoes?.atualizarPadrao !== false);

  if (atualizarPadrao) {
    const padraoAtual = await prisma.agreementMinutaTemplate.findFirst({ where: { isDefault: true } });
    if (padraoAtual) {
      await gravarPdfNoModelo(padraoAtual.id, pdf);
      const row = await prisma.agreementMinutaTemplate.findUniqueOrThrow({ where: { id: padraoAtual.id } });
      await writeAuditLog({
        entity: "agreement_minuta_template",
        recordId: padraoAtual.id,
        action: "UPDATE",
        previousData: JSON.stringify({ titulo: padraoAtual.title }),
        newData: JSON.stringify({ titulo: row.title, pdf: "importado" }),
        changedFields: "template_pdf",
        userId: actorUserId,
        ip: meta?.ip,
        userAgent: meta?.userAgent,
      });
      return mapRow(row);
    }
  }

  const id = crypto.randomUUID();
  const row = await prisma.$transaction(async (tx) => {
    const criada = await tx.agreementMinutaTemplate.create({
      data: {
        id,
        title: dados.titulo,
        type: dados.tipo,
        contentHtml: dados.conteudoHtml,
        templatePdf: pdf,
        isDefault: false,
        condominiumsJson: dados.padrao ? null : serializarCondominioIds(dados.condominioIds),
        createdById: actorUserId,
      },
    });
    await aplicarRegrasPadraoECondominios(tx, criada.id, dados.padrao, dados.condominioIds);
    return tx.agreementMinutaTemplate.findUniqueOrThrow({ where: { id: criada.id } });
  });
  await writeAuditLog({
    entity: "agreement_minuta_template",
    recordId: id,
    action: "INSERT",
    previousData: "",
    newData: JSON.stringify({ titulo: dados.titulo, tipo: rotuloTipoMinuta(dados.tipo), padrao: dados.padrao }),
    changedFields: "titulo, tipo, template_pdf, padrao, condominios_json",
    userId: actorUserId,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });
  return mapRow(row);
}

async function bufferPdfMinutaObrigatorio(row: AgreementMinutaTemplate, mensagemSemArquivo: string): Promise<Buffer> {
  const buffer = await lerOuPersistirPdfMinuta(row);
  if (!buffer) throw new MinutaServiceError(mensagemSemArquivo, row.isDefault ? 500 : 400);
  return buffer;
}

export async function obterPdfMinutaModelo(userId: number, id: string): Promise<Buffer> {
  await assertPermissao(userId, "ler");
  const row = await prisma.agreementMinutaTemplate.findUnique({ where: { id } });
  if (!row) throw new MinutaServiceError("Minuta não encontrada.", 404);
  return bufferPdfMinutaObrigatorio(row, "Este modelo não tem PDF. Importe um arquivo.");
}

export async function obterPdfMinutaPadrao(userId: number): Promise<Buffer> {
  await assertPermissao(userId, "ler");
  const row = await prisma.agreementMinutaTemplate.findFirst({ where: { isDefault: true } });
  if (!row) throw new MinutaServiceError("Minuta padrão não encontrada.", 404);
  return bufferPdfMinutaObrigatorio(row, "PDF da minuta padrão indisponível.");
}

export async function atualizarMinuta(
  actorUserId: number,
  id: string,
  input: MinutaInput,
  meta?: { ip?: string; userAgent?: string },
): Promise<MinutaTemplate> {
  await assertPermissao(actorUserId, "editar");
  const anterior = await prisma.agreementMinutaTemplate.findUnique({ where: { id } });
  if (!anterior) throw new MinutaServiceError("Minuta não encontrada.", 404);
  const dados = validarEntrada(input);
  const pdfAtualizado = dados.pdfBase64 ? decodificarPdfBase64(dados.pdfBase64) : undefined;
  const row = await prisma.$transaction(async (tx) => {
    await tx.agreementMinutaTemplate.update({
      where: { id },
      data: {
        title: dados.titulo,
        type: dados.tipo,
        contentHtml: dados.conteudoHtml,
      },
    });
    await aplicarRegrasPadraoECondominios(tx, id, dados.padrao, dados.condominioIds);
    return tx.agreementMinutaTemplate.findUniqueOrThrow({ where: { id } });
  });
  if (pdfAtualizado) {
    await gravarPdfNoModelo(id, pdfAtualizado);
  }
  const rowAtualizada = pdfAtualizado
    ? await prisma.agreementMinutaTemplate.findUniqueOrThrow({ where: { id } })
    : row;
  await writeAuditLog({
    entity: "agreement_minuta_template",
    recordId: id,
    action: "UPDATE",
    previousData: JSON.stringify({ titulo: anterior.title, padrao: anterior.isDefault }),
    newData: JSON.stringify({ titulo: dados.titulo, padrao: dados.padrao }),
    changedFields: "titulo, tipo, conteudo_html, padrao, condominios_json",
    userId: actorUserId,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });
  return mapRow(rowAtualizada);
}

export async function excluirMinuta(
  actorUserId: number,
  id: string,
  meta?: { ip?: string; userAgent?: string },
): Promise<void> {
  await assertPermissao(actorUserId, "excluir");
  const anterior = await prisma.agreementMinutaTemplate.findUnique({ where: { id } });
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
  const conteudoHtml = typeof record.conteudoHtml === "string" ? record.conteudoHtml : "";
  const pdfBase64 = typeof record.pdfBase64 === "string" ? record.pdfBase64 : undefined;
  const padrao = record.padrao === true;
  let condominioIds: number[] = [];
  if (Array.isArray(record.condominioIds)) {
    condominioIds = record.condominioIds.map((item) => Number(item)).filter((id) => Number.isInteger(id) && id > 0);
  }
  return { titulo, tipo, conteudoHtml, padrao, condominioIds, pdfBase64 };
}

export type GeracaoMinutaProposta = {
  minutaId: string;
  tituloModelo: string;
  pdfBase64: string;
  minutaSalvaPdfBase64: string;
  nomeArquivo: string;
};

async function pdfTermoParaProposta(
  proposta: Awaited<ReturnType<typeof findNegotiationProposalById>>,
  modelo: AgreementMinutaTemplate,
  options?: { primeiroVencimento?: string },
): Promise<Buffer> {
  if (!proposta) throw new MinutaServiceError("Proposta não encontrada.", 404);
  const cadastros = await loadCadastrosForScope();
  const ctx = montarContextoPdfTermoAcordo({
    proposta,
    cadastros,
    primeiroVencimento: options?.primeiroVencimento,
  });
  if (!conteudoMinutaEPlaceholder(modelo.contentHtml)) {
    return gerarPdfMinutaHtml(resolverHtmlMinuta(modelo.contentHtml), ctx);
  }
  const base = bufferPdfTemplate(modelo) ?? (await lerOuPersistirPdfMinuta(modelo));
  if (base) {
    const preenchido = preencherMarcadoresNoPdf(base, ctx.variaveis);
    if (preenchido !== base) return preenchido;
  }
  return gerarPdfTermoAcordo(ctx);
}

function nomeArquivoMinutaPdf(titulo: string): string {
  const base = titulo.trim().replace(/[^\w\s-áàâãéèêíóôõúçÁÀÂÃÉÈÊÍÓÔÕÚÇ]/g, "").trim().slice(0, 80);
  return `${base || "minuta"}.pdf`;
}

export async function gerarMinutaParaProposta(
  userId: number,
  propostaId: string,
  options?: { primeiroVencimento?: string },
): Promise<GeracaoMinutaProposta> {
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
  const templates = await prisma.agreementMinutaTemplate.findMany();
  const modelo = selecionarMinutaParaCondominio(templates, proposta.condominioId);
  if (!modelo) {
    throw new MinutaServiceError("Cadastre uma minuta padrão em Minutas.", 400);
  }
  if (modelo.type !== "termo_acordo_extrajudicial") {
    throw new MinutaServiceError("Modelo de minuta não suportado para PDF.", 400);
  }
  const pdf = await pdfTermoParaProposta(proposta, modelo, options);
  const salvaBuf = await buscarMinutaPdfSalva(propostaId);
  return {
    minutaId: modelo.id,
    tituloModelo: modelo.title,
    pdfBase64: pdf.toString("base64"),
    minutaSalvaPdfBase64: salvaBuf ? salvaBuf.toString("base64") : "",
    nomeArquivo: nomeArquivoMinutaPdf(modelo.title),
  };
}

async function buscarMinutaPdfSalva(propostaId: string): Promise<Buffer | null> {
  const row = await prisma.negotiationProposal.findUnique({
    where: { id: propostaId },
    select: { minutaPdf: true },
  });
  if (!row?.minutaPdf || row.minutaPdf.byteLength === 0) return null;
  return Buffer.from(row.minutaPdf);
}

export async function obterPdfMinutaProposta(
  userId: number,
  propostaId: string,
  options?: { usarSalva?: boolean; primeiroVencimento?: string },
): Promise<{ buffer: Buffer; titulo: string; nomeArquivo: string }> {
  const perm = await permissionsForUserId(userId);
  if (!temPermissao(perm, "negociacoes", "ler") && !temPermissao(perm, "atendimentos", "ler")) {
    throw new MinutaServiceError("Sem permissão para consultar a minuta.", 403);
  }
  const proposta = await findNegotiationProposalById(propostaId);
  if (!proposta) throw new MinutaServiceError("Proposta não encontrada.", 404);
  await assertLeituraProposta(userId, proposta);
  const templates = await prisma.agreementMinutaTemplate.findMany();
  const modelo = selecionarMinutaParaCondominio(templates, proposta.condominioId);
  const titulo = modelo?.title ?? "Minuta de acordo";
  if (options?.usarSalva) {
    const salva = await buscarMinutaPdfSalva(propostaId);
    if (salva) {
      return { buffer: salva, titulo, nomeArquivo: nomeArquivoMinutaPdf(titulo) };
    }
  }
  if (!modelo) throw new MinutaServiceError("Cadastre uma minuta padrão em Minutas.", 400);
  const buffer = await pdfTermoParaProposta(proposta, modelo, options);
  return { buffer, titulo, nomeArquivo: nomeArquivoMinutaPdf(titulo) };
}

export async function salvarMinutaProposta(
  userId: number,
  propostaId: string,
  pdfBase64: string,
  meta?: { ip?: string; userAgent?: string },
): Promise<string> {
  const perm = await permissionsForUserId(userId);
  const podeEditar =
    temPermissao(perm, "negociacoes", "editar") ||
    temPermissao(perm, "negociacoes", "criar") ||
    temPermissao(perm, "atendimentos", "editar");
  if (!podeEditar) throw new MinutaServiceError("Sem permissão para salvar a minuta.", 403);
  const proposta = await findNegotiationProposalById(propostaId);
  if (!proposta) throw new MinutaServiceError("Proposta não encontrada.", 404);
  await assertLeituraProposta(userId, proposta);
  const bruto = pdfBase64.trim();
  if (!bruto) throw new MinutaServiceError("A minuta está vazia.", 400);
  let pdf: Buffer;
  try {
    pdf = Buffer.from(bruto, "base64");
  } catch {
    throw new MinutaServiceError("Arquivo da minuta inválido.", 400);
  }
  if (pdf.byteLength < 64 || pdf.subarray(0, 5).toString("utf8") !== "%PDF-") {
    throw new MinutaServiceError("Arquivo da minuta inválido.", 400);
  }
  const atualizado = { ...proposta, minutaSalvaBase64: bruto, minutaHtml: "" };
  await updateNegotiationProposal(atualizado);
  await writeAuditLog({
    entity: "negotiation_proposal",
    recordId: propostaId,
    action: "UPDATE",
    previousData: "",
    newData: JSON.stringify({ minuta_pdf: "atualizado" }),
    changedFields: "minuta_pdf",
    userId,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });
  return bruto;
}

export { htmlParaTextoPlano };
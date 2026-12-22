import type { acordo_modelo_minuta } from "@prisma/client";
import type { PropostaNegociacao } from "@/data/catalogo";

/** ID fixo da minuta padrão de fábrica (único registro no seed da migration inicial). */
export const MINUTA_PADRAO_FABRICA_ID = "c3d4e5f6-7a8b-4c9d-8e1f-2a3b4c5d6e7f";

/** Identificador legado — redirecionar para `/minutas/padrao/editar`. */
export const MINUTA_PADRAO_ID_LEGADO = "seed-minuta-padrao-termo-extrajudicial";

export function idMinutaEhPadraoFabrica(id: string): boolean {
  return id === MINUTA_PADRAO_FABRICA_ID || id === MINUTA_PADRAO_ID_LEGADO;
}

export const TIPOS_MINUTA = [
  {
    id: "termo_acordo_extrajudicial",
    label: "Termo de acordo extrajudicial",
  },
] as const;

export type TipoMinutaId = (typeof TIPOS_MINUTA)[number]["id"];

export type MinutaTemplate = {
  id: string;
  titulo: string;
  tipo: TipoMinutaId | string;
  googleDocumentId: string | null;
  urlGoogleDocs: string | null;
  padrao: boolean;
  condominioIds: number[];
  criadoEm: string;
  atualizadoEm: string;
  criadoPorId: number | null;
};

export function rotuloTipoMinuta(tipo: string): string {
  const item = TIPOS_MINUTA.find((t) => t.id === tipo);
  return item?.label ?? tipo;
}

export function tipoMinutaValido(tipo: string): boolean {
  return TIPOS_MINUTA.some((t) => t.id === tipo);
}

export const MARCADORES_MINUTA = [
  { token: "[CREDOR_NOME]", rotulo: "Nome do condomínio (credor)" },
  { token: "[CREDOR_CNPJ]", rotulo: "CNPJ do condomínio" },
  { token: "[CREDOR_ENDERECO]", rotulo: "Endereço do condomínio" },
  { token: "[DEVEDOR_NOME]", rotulo: "Nome do devedor" },
  { token: "[DEVEDOR_DOCUMENTO]", rotulo: "CPF/CNPJ do devedor" },
  { token: "[DEVEDOR_ENDERECO]", rotulo: "Endereço do devedor" },
  { token: "[UNIDADE]", rotulo: "Identificação da unidade" },
  {
    token: "[UNIDADE_TITULO]",
    rotulo: "Unidade e responsável (ex.: UNIDADE 132 - NOME DO DEVEDOR)",
  },
  { token: "[VALOR_DIVIDA_ORIGINAL]", rotulo: "Valor original da dívida" },
  { token: "[VALOR_NEGOCIADO]", rotulo: "Valor negociado" },
  { token: "[VALOR_NEGOCIADO_EXTENSO]", rotulo: "Valor negociado por extenso" },
  { token: "[VALOR_ENTRADA]", rotulo: "Valor de entrada" },
  { token: "[VALOR_ENTRADA_EXTENSO]", rotulo: "Entrada por extenso" },
  { token: "[QTD_PARCELAS]", rotulo: "Quantidade de parcelas" },
  { token: "[QTD_PARCELAS_EXTENSO]", rotulo: "Quantidade de parcelas por extenso" },
  { token: "[VALOR_PARCELA]", rotulo: "Valor da parcela" },
  { token: "[VALOR_PARCELA_EXTENSO]", rotulo: "Valor da parcela por extenso" },
  { token: "[PRIMEIRO_VENCIMENTO]", rotulo: "Primeiro vencimento" },
  {
    token: "[DIA_VENCIMENTO_PARCELAS]",
    rotulo: "Dia do mês das parcelas (ex.: 20 — item b)",
  },
  {
    token: "[ADVOGADO_CPF]",
    rotulo: "Advogado (texto fixo — honorários, item a)",
  },
  { token: "[VENCIMENTO_BOLETO_HONORARIOS]", rotulo: "Vencimento do boleto de honorários (item a)" },
  { token: "[COMPOSICAO_DEBITOS]", rotulo: "Composição dos débitos (texto)" },
  {
    token: "[ANEXO_COMPOSICAO_DEBITOS]",
    rotulo: "Anexo I – tabela de composição (montada na geração do termo)",
  },
  {
    token: "[PERIODO_DEBITOS]",
    rotulo: "Período dos débitos (ex.: junho/2026 a setembro/2026)",
  },
  { token: "[DATA_ATUAL]", rotulo: "Data atual" },
] as const;

/** Texto completo do advogado no item (a) — use só `[ADVOGADO_CPF]` no modelo. */
export const ADVOGADO_IDENTIFICACAO_MINUTA =
  "DANIEL CÂMERA JORGE OAB-BA 23-242, brasileiro, inscrito no CPF sob o n° 005.625.515-22";

export function parseCondominioIdsJson(raw: string | null | undefined): number[] {
  if (!raw?.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.map((item) => Number(item)).filter((id) => Number.isInteger(id) && id > 0))];
  } catch {
    return [];
  }
}

export function serializarCondominioIds(ids: number[]): string | null {
  const unicos = [...new Set(ids.filter((id) => Number.isInteger(id) && id > 0))].sort((a, b) => a - b);
  return unicos.length > 0 ? JSON.stringify(unicos) : null;
}

/** Modelos listados em Minutas: nome do Doc começa com "minuta" (ex.: minuta-oficial). */
export function tituloEhModeloMinutaListavel(titulo: string): boolean {
  return /^minuta/i.test(titulo.trim());
}

export function extrairIdGoogleDocumento(valor: string): string | null {
  const texto = valor.trim();
  if (!texto) return null;
  const daUrl = /\/document\/d\/([a-zA-Z0-9_-]+)/.exec(texto);
  if (daUrl?.[1]) return daUrl[1];
  if (/^[a-zA-Z0-9_-]{10,}$/.test(texto)) return texto;
  return null;
}

export function urlEditarGoogleDocumento(documentId: string): string {
  return `https://docs.google.com/document/d/${documentId}/edit`;
}

export function urlExportarGoogleDocumento(
  documentId: string,
  formato: "docx" | "pdf",
): string {
  return `https://docs.google.com/document/d/${documentId}/export?format=${formato}`;
}

/** Timeout das chamadas ao Apps Script (PDF, listagem, importardocx). */
export const MINUTA_GOOGLE_SCRIPT_TIMEOUT_MS = 600_000;

/** Timeout do export nativo do Google Docs (download do modelo DOCX). */
export const MINUTA_GOOGLE_EXPORT_DOCX_TIMEOUT_MS = 120_000;

/** URL do aplicativo da Web (termo) — alinhada ao seed e ao deploy na VPS. */
export const MINUTA_GOOGLE_SCRIPT_WEB_APP_URL_PADRAO =
  "https://script.google.com/macros/s/AKfycbxR8MSwn-jIdYHFX-ZcnkY_DffB_Kjg5cTb9KsuHCYEMf_qg1FCNfvXoGuwb_H494B95Q/exec";

/** `MINUTA_GOOGLE_SCRIPT_WEB_APP_URL` → listagem opcional → padrão do escritório. */
export function resolverUrlWebAppMinutaScript(): string {
  return (
    process.env.MINUTA_GOOGLE_SCRIPT_WEB_APP_URL?.trim() ||
    process.env.MINUTA_GOOGLE_DOCS_LIST_WEB_APP_URL?.trim() ||
    MINUTA_GOOGLE_SCRIPT_WEB_APP_URL_PADRAO
  );
}

export class GoogleDocumentoMinutaErro extends Error {
  constructor(
    message: string,
    readonly status = 502,
  ) {
    super(message);
    this.name = "GoogleDocumentoMinutaErro";
  }
}

const MIME_DOCX =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function pareceDocxZip(bytes: ArrayBuffer): boolean {
  if (bytes.byteLength < 100) return false;
  const head = new Uint8Array(bytes, 0, 4);
  return head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04;
}

/** Export nativo do Google Docs (sem Apps Script). Exige link com permissão de leitura. */
async function baixarModeloDocxViaExportacaoDrive(documentId: string): Promise<ArrayBuffer | null> {
  const timeoutMs = MINUTA_GOOGLE_EXPORT_DOCX_TIMEOUT_MS;
  const url = urlExportarGoogleDocumento(documentId, "docx");
  try {
    const response = await fetch(url, {
      method: "GET",
      redirect: "follow",
      headers: { Accept: MIME_DOCX },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return null;
    const tipo = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "";
    const bytes = await response.arrayBuffer();
    if (!pareceDocxZip(bytes)) return null;
    if (tipo && tipo !== MIME_DOCX && tipo !== "application/octet-stream" && tipo !== "binary/octet-stream") {
      return null;
    }
    return bytes;
  } catch {
    return null;
  }
}

export type GoogleDocsModeloMinutaEnv = {
  id: string;
  titulo: string;
  editUrl: string;
  atualizadoEm: string;
};

/**
 * Modelos declarados no servidor (sem Apps Script).
 * Formato: `idDoGoogleDocs|minuta-oficial` — vários separados por vírgula ou ponto e vírgula.
 */
export function listarGoogleDocsModelosMinutaNoEnv(): GoogleDocsModeloMinutaEnv[] {
  const raw = process.env.MINUTA_GOOGLE_DOCS_MODELOS?.trim();
  if (!raw) return [];
  const documentos: GoogleDocsModeloMinutaEnv[] = [];
  for (const parte of raw.split(/[,;\n]+/)) {
    const chunk = parte.trim();
    if (!chunk) continue;
    const [idBruto, tituloBruto] = chunk.split("|").map((s) => s.trim());
    const id = extrairIdGoogleDocumento(idBruto ?? "") ?? idBruto?.trim() ?? "";
    const titulo = tituloBruto || "";
    if (!id || !titulo || !tituloEhModeloMinutaListavel(titulo)) continue;
    documentos.push({
      id,
      titulo,
      editUrl: urlEditarGoogleDocumento(id),
      atualizadoEm: "",
    });
  }
  return documentos;
}

/**
 * Baixa o modelo DOCX do Google Docs para o servidor preencher (docxtemplater).
 * Usa o export nativo do Docs — o arquivo precisa permitir leitura por link.
 */
export async function baixarGoogleDocumentoComoDocx(documentId: string): Promise<ArrayBuffer> {
  const id = documentId.trim();
  if (!id) {
    throw new GoogleDocumentoMinutaErro("Modelo sem ID do Google Docs.", 400);
  }

  const viaExport = await baixarModeloDocxViaExportacaoDrive(id);
  if (viaExport) return viaExport;

  throw new GoogleDocumentoMinutaErro(
    `Não foi possível baixar o modelo (${id}) no Google Docs. Em Minutas, confira se o documento vinculado é o correto (ex.: minuta-oficial) e compartilhe com «Qualquer pessoa com o link» (leitor).`,
    502,
  );
}

export type MinutaDownloadFormato = "docx" | "pdf";

export type MinutaExportLinks = {
  exportUrl: string;
  editUrl: string;
  fileName: string;
  documentId: string;
  /** Termo reutilizado do Drive (sem chamar o Apps Script). */
  emCache?: boolean;
  /** Apps Script antigo: baixar via GET …/minuta/download (arquivo na resposta). */
  usarDownloadArquivo?: boolean;
  avisoScriptDesatualizado?: string;
};

export function cacheMinutaAindaValida(proposta: PropostaNegociacao): boolean {
  const documentId = proposta.minutaGoogleDocumentId?.trim();
  const geradoEm = proposta.minutaGoogleDocumentEm?.trim();
  if (!documentId || !geradoEm) return false;
  const ref = proposta.acordoConfirmadoEm?.trim() || proposta.criadoEm?.trim();
  if (!ref) return true;
  return geradoEm >= ref;
}

export function montarLinksExportMinuta(
  documentId: string,
  propostaId: number,
  formato: MinutaDownloadFormato,
  tituloBase?: string,
): MinutaExportLinks {
  const bruto = tituloBase?.trim() || `termo-acordo_proposta_${propostaId}`;
  const ext = formato === "pdf" ? ".pdf" : ".docx";
  const semExt = bruto.replace(/\.(pdf|docx)$/i, "");
  const fileName = `${semExt}${ext}`;
  return {
    documentId,
    exportUrl: urlExportarGoogleDocumento(documentId, formato),
    editUrl: urlEditarGoogleDocumento(documentId),
    fileName,
    emCache: true,
  };
}

export function selecionarMinutaParaCondominio(
  templates: acordo_modelo_minuta[],
  condominioId: number,
): acordo_modelo_minuta | null {
  const especifica = templates.find(
    (item) => !item.padrao && parseCondominioIdsJson(item.condominios_json).includes(condominioId),
  );
  if (especifica) return especifica;
  return templates.find((item) => item.padrao) ?? null;
}

/** Remove IDs de outras minutas não padrão (exclusividade). */
export function removerCondominiosDeOutrasMinutas(
  templates: acordo_modelo_minuta[],
  minutaId: string,
  condominioIds: number[],
): Array<{ id: string; condominios_json: string | null }> {
  const idsAlvo = new Set(condominioIds);
  const patches: Array<{ id: string; condominios_json: string | null }> = [];
  for (const item of templates) {
    if (item.id === minutaId || item.padrao) continue;
    const atuais = parseCondominioIdsJson(item.condominios_json);
    const filtrados = atuais.filter((id) => !idsAlvo.has(id));
    if (filtrados.length !== atuais.length) {
      patches.push({
        id: item.id,
        condominios_json: filtrados.length > 0 ? JSON.stringify(filtrados) : null,
      });
    }
  }
  return patches;
}

export class MinutaServiceError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
/** Limites de processamento de arquivos de importação (Fase 2 — recebimento). */
export const LIMITES_ARQUIVO_IMPORTACAO = {
  /** 15 MiB — evita carregar relatórios enormes na memória do processo. */
  tamanhoMaximoBytes: 15 * 1024 * 1024,
  /** Folga para envelope multipart (nome, boundary) ao checar Content-Length. */
  folgaMultipartBytes: 1024 * 1024,
  /** Linhas de dados (exclui cabeçalho) após leitura estrutural. */
  registrosMaximos: 50_000,
  /** Processos temporários expiram após 1 hora. */
  retencaoTemporariaMs: 60 * 60 * 1000,
  /** Intervalo da limpeza automática em background. */
  intervaloLimpezaMs: 5 * 60 * 1000,
} as const;

export function mensagemTamanhoMaximoArquivo(): string {
  return `O arquivo excede o tamanho máximo de ${Math.round(LIMITES_ARQUIVO_IMPORTACAO.tamanhoMaximoBytes / (1024 * 1024))} MiB.`;
}

export function mensagemLimiteRegistros(): string {
  return `O arquivo excede o limite de ${LIMITES_ARQUIVO_IMPORTACAO.registrosMaximos.toLocaleString("pt-BR")} registros.`;
}

export function tamanhoRequisicaoExcedeLimite(contentLength: number): boolean {
  return (
    Number.isFinite(contentLength) &&
    contentLength > LIMITES_ARQUIVO_IMPORTACAO.tamanhoMaximoBytes + LIMITES_ARQUIVO_IMPORTACAO.folgaMultipartBytes
  );
}

export type ModuloImportacaoArquivo =
  | "debitos"
  | "contatos-unidades"
  | "unidades"
  | "condominios"
  | "responsaveis";

export type FormatoArquivoImportacao = "csv" | "xlsx" | "xls-xml" | "pdf";

const extensoesPorFormato: Record<FormatoArquivoImportacao, readonly string[]> = {
  csv: [".csv", ".txt"],
  xlsx: [".xlsx"],
  "xls-xml": [".xls"],
  pdf: [".pdf"],
};

const mimesPorFormato: Record<FormatoArquivoImportacao, readonly string[]> = {
  csv: ["text/csv", "text/plain", "application/csv", "application/vnd.ms-excel"],
  xlsx: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  "xls-xml": ["application/vnd.ms-excel", "text/xml", "application/xml"],
  pdf: ["application/pdf"],
};

/**
 * Formatos que o módulo processa nativamente.
 * PDF de inadimplência pode ser enviado em qualquer módulo: o recebimento detecta o
 * conteúdo e redireciona para `debitos`, gravando condomínio/unidade/responsável/débito
 * cada um no cadastro certo.
 */
export const FORMATOS_AUTORIZADOS_POR_MODULO: Record<
  ModuloImportacaoArquivo,
  readonly FormatoArquivoImportacao[]
> = {
  debitos: ["csv", "xlsx", "xls-xml", "pdf"],
  "contatos-unidades": ["pdf"],
  unidades: ["csv", "xlsx", "xls-xml", "pdf"],
  condominios: ["csv", "xlsx", "xls-xml", "pdf"],
  responsaveis: ["csv", "xlsx", "xls-xml", "pdf"],
};

/** Qualquer formato conhecido de importação (independente do módulo escolhido na UI). */
export const FORMATOS_IMPORTACAO_CONHECIDOS: readonly FormatoArquivoImportacao[] = [
  "csv",
  "xlsx",
  "xls-xml",
  "pdf",
];

export function extensoesPermitidas(modulo: ModuloImportacaoArquivo): string[] {
  const formatos = FORMATOS_AUTORIZADOS_POR_MODULO[modulo];
  const extensoes = new Set<string>();
  for (const formato of formatos) {
    for (const ext of extensoesPorFormato[formato]) extensoes.add(ext);
  }
  return [...extensoes];
}

export function mimePermitidoParaFormato(formato: FormatoArquivoImportacao, mimeDeclarado: string): boolean {
  const mime = mimeDeclarado.split(";")[0]?.trim().toLowerCase() ?? "";
  if (!mime || mime === "application/octet-stream") return true;
  return mimesPorFormato[formato].includes(mime);
}

export function extensaoDoNome(nomeArquivo: string): string {
  const base = nomeArquivo.trim().split(/[/\\]/).pop() ?? "";
  const ponto = base.lastIndexOf(".");
  if (ponto <= 0) return "";
  return base.slice(ponto).toLowerCase();
}

export function formatoPorExtensao(ext: string, modulo: ModuloImportacaoArquivo): FormatoArquivoImportacao | null {
  const normalizada = ext.startsWith(".") ? ext : `.${ext}`;
  for (const formato of FORMATOS_AUTORIZADOS_POR_MODULO[modulo]) {
    if (extensoesPorFormato[formato].includes(normalizada)) return formato;
  }
  return null;
}

/** Aceita extensão de qualquer formato de importação (o servidor decide o módulo efetivo). */
export function formatoPorExtensaoConhecida(ext: string): FormatoArquivoImportacao | null {
  const normalizada = ext.startsWith(".") ? ext : `.${ext}`;
  for (const formato of FORMATOS_IMPORTACAO_CONHECIDOS) {
    if (extensoesPorFormato[formato].includes(normalizada)) return formato;
  }
  return null;
}

// --- detecção por assinatura binária ---
export type AssinaturaArquivo = {
  formato: FormatoArquivoImportacao;
  confianca: "assinatura" | "conteudo";
};

function inicioAscii(buffer: Buffer, quantidade: number, offset = 0): string {
  const fatia = buffer.subarray(offset, Math.min(buffer.length, offset + quantidade));
  return fatia.toString("latin1");
}

function offsetAposBom(buffer: Buffer): number {
  if (buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) return 3;
  return 0;
}

/** Compound File Binary (Excel 97-2003 / XLSX criptografado). */
export function eAssinaturaOleComposto(buffer: Buffer): boolean {
  return (
    buffer.length >= 8 &&
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0 &&
    buffer[4] === 0xa1 &&
    buffer[5] === 0xb1 &&
    buffer[6] === 0x1a &&
    buffer[7] === 0xe1
  );
}

export function eAssinaturaExecutavel(buffer: Buffer): boolean {
  if (buffer.length >= 2 && buffer[0] === 0x4d && buffer[1] === 0x5a) return true;
  if (buffer.length >= 4 && buffer[0] === 0x7f && buffer[1] === 0x45 && buffer[2] === 0x4c && buffer[3] === 0x46) {
    return true;
  }
  return false;
}

export function eAssinaturaZip(buffer: Buffer): boolean {
  return buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
}

function zipPareceXlsx(buffer: Buffer): boolean {
  const amostra = buffer.subarray(0, Math.min(buffer.length, 65536));
  return amostra.includes(Buffer.from("xl/"));
}

export function detectarFormatoPorAssinatura(buffer: Buffer): AssinaturaArquivo | null {
  if (buffer.length === 0) return null;
  if (eAssinaturaExecutavel(buffer) || eAssinaturaOleComposto(buffer)) return null;

  if (eAssinaturaZip(buffer)) {
    if (zipPareceXlsx(buffer)) return { formato: "xlsx", confianca: "assinatura" };
    return null;
  }

  const inicio = offsetAposBom(buffer);
  const prefixo = inicioAscii(buffer, 8, inicio);
  if (prefixo.startsWith("%PDF-")) {
    return { formato: "pdf", confianca: "assinatura" };
  }

  const textoInicio = inicioAscii(buffer, 512, inicio).trimStart();
  if (textoInicio.startsWith("<?xml") || textoInicio.includes("<Workbook")) {
    return { formato: "xls-xml", confianca: "assinatura" };
  }

  if (pareceTextoPlanilha(buffer.subarray(inicio))) {
    return { formato: "csv", confianca: "conteudo" };
  }

  return null;
}

function pareceTextoPlanilha(buffer: Buffer): boolean {
  if (buffer.includes(0)) return false;
  const amostra = buffer.subarray(0, Math.min(buffer.length, 4096));
  let imprimiveis = 0;
  for (const byte of amostra) {
    if (byte === 9 || byte === 10 || byte === 13 || (byte >= 32 && byte <= 126) || byte >= 128) imprimiveis += 1;
  }
  return amostra.length > 0 && imprimiveis / amostra.length >= 0.9;
}

export function pdfProtegidoOuCriptografado(buffer: Buffer): boolean {
  const trecho = buffer.subarray(0, Math.min(buffer.length, 65536)).toString("latin1");
  return /\/Encrypt\b/i.test(trecho);
}

export function pdfPareceCorrompido(buffer: Buffer): boolean {
  const inicio = offsetAposBom(buffer);
  if (!inicioAscii(buffer, 5, inicio).startsWith("%PDF-")) return true;
  const fim = buffer.subarray(Math.max(0, buffer.length - 2048)).toString("latin1");
  return !/%%EOF/.test(fim) && buffer.length > 128;
}

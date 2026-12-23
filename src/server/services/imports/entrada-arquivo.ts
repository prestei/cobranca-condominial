import type { AcaoConflitoImportacao, DecisaoLinhaImportacao } from "@/lib/importacao-centro/detecao-duplicidades";

const ACOES_CONFLITO = new Set<AcaoConflitoImportacao>([
  "importar_novo",
  "ignorar_existente",
  "atualizar_existente",
  "solicitar_correcao",
  "revisao_manual",
]);

function parseAcaoConflito(acao: string): AcaoConflitoImportacao {
  return ACOES_CONFLITO.has(acao as AcaoConflitoImportacao) ? (acao as AcaoConflitoImportacao) : "revisao_manual";
}

export type CorpoPreviewConfirmarImportacao = {
  origem: string;
  arquivo?: string;
  conteudo?: string;
  processoId?: string;
  hashArquivo?: string;
  decisoesLinha?: DecisaoLinhaImportacao[];
  confirmacaoExplicita?: boolean;
  cienciaImportacaoParcial?: boolean;
  linhasIgnoradas?: number[];
};

export function parseCorpoPreviewConfirmarImportacao(body: unknown): CorpoPreviewConfirmarImportacao | null {
  if (!body || typeof body !== "object") return null;
  const record = body as Record<string, unknown>;
  const origem = typeof record.origem === "string" ? record.origem : "";
  const arquivo = typeof record.arquivo === "string" ? record.arquivo : undefined;
  const conteudo = typeof record.conteudo === "string" ? record.conteudo : undefined;
  const processoId = typeof record.processoId === "string" ? record.processoId : undefined;
  const hashArquivo = typeof record.hashArquivo === "string" ? record.hashArquivo : undefined;
  const decisoesRaw = record.decisoesLinha;
  const decisoesLinha = Array.isArray(decisoesRaw)
    ? decisoesRaw
        .filter(
          (item): item is { linha: number; acao: string; motivo?: string } =>
            Boolean(item && typeof item === "object" && typeof (item as { linha?: unknown }).linha === "number"),
        )
        .map((item) => ({
          linha: item.linha,
          acao: parseAcaoConflito(item.acao),
          motivo: typeof item.motivo === "string" ? item.motivo : undefined,
        }))
    : undefined;
  const confirmacaoExplicita = record.confirmacaoExplicita === true ? true : undefined;
  const cienciaImportacaoParcial = record.cienciaImportacaoParcial === true ? true : undefined;
  const linhasIgnoradas = Array.isArray(record.linhasIgnoradas)
    ? record.linhasIgnoradas.filter((item): item is number => typeof item === "number" && Number.isFinite(item))
    : undefined;
  return {
    origem,
    arquivo,
    conteudo,
    processoId,
    hashArquivo,
    decisoesLinha,
    confirmacaoExplicita,
    cienciaImportacaoParcial,
    linhasIgnoradas,
  };
}

export function parseCorpoPreviewImportacao(body: unknown): Omit<CorpoPreviewConfirmarImportacao, "decisoesLinha" | "confirmacaoExplicita" | "cienciaImportacaoParcial" | "linhasIgnoradas"> | null {
  const parsed = parseCorpoPreviewConfirmarImportacao(body);
  if (!parsed) return null;
  return {
    origem: parsed.origem,
    arquivo: parsed.arquivo,
    conteudo: parsed.conteudo,
    processoId: parsed.processoId,
    hashArquivo: parsed.hashArquivo,
  };
}

import { interpretarPdfContatosUnidades } from "@/lib/importacoes/contatos-unidades/interpretar-relatorio-contatos";
import { interpretarPdfInadimplencia } from "@/lib/importacoes/inadimplencia/interpretar-relatorio-gestao-condominial";
import { tentarLeituraContatosPdfComIaEstrutura } from "@/lib/importacoes/contatos-unidades/tentar-leitura-pdf-contatos-ia-estrutura";
import { classificarEstruturaInadimplenciaPdf } from "@/lib/importacoes/inadimplencia/classificar-estrutura-inadimplencia-pdf";
import { montarContextoFalhaLeituraDeterministicaInadimplencia } from "@/lib/importacoes/inadimplencia/contexto-falha-leitura-deterministica";
import {
  detalheFalhaLeituraPdfInadimplencia,
  montarLeituraInadimplenciaComEstruturaIa,
  type DetalheFalhaLeituraPdfImportacao,
} from "@/lib/importacoes/inadimplencia/tentar-leitura-pdf-ia-estrutura";
import type { LeituraArquivoObservacaoImportacao } from "@/lib/importacoes/hash-arquivo";
import { LIMITES_ARQUIVO_IMPORTACAO, type FormatoArquivoImportacao } from "@/lib/importacoes/limites";
import { lerMatrizPlanilha, PlanilhaLimiteError } from "@/server/services/spreadsheet";
import { lerMatrizXlsx } from "@/server/services/spreadsheet";
import { ZipMinimoError } from "@/server/services/spreadsheet";

export type { DetalheFalhaLeituraPdfImportacao };

export class LeituraArquivoImportacaoError extends Error {
  constructor(
    message: string,
    readonly codigo: string,
    readonly detalhe?: DetalheFalhaLeituraPdfImportacao,
  ) {
    super(message);
  }
}

export type MetadadosRelatorioInadimplenciaLido = {
  tipo: string;
  condominioNome: string;
  paginas: number;
  /** Data a que se referem os valores do relatório (`AAAA-MM-DD`). */
  dataBase?: string;
  inconsistencias: import("@/lib/importacao-centro/motor-validacao/types").InconsistenciaValidacao[];
  /** Observação técnica interna (ex.: estrutura inferida por IA). */
  leituraArquivo?: LeituraArquivoObservacaoImportacao;
  /** Resumo legível quando a leitura usou perfil inferido por IA. */
  resumoEstruturaIa?: string;
};

export type ConteudoPlanilhaLido = {
  formato: FormatoArquivoImportacao;
  conteudoTexto?: string;
  matriz: string[][];
  quantidadeRegistros: number;
  metadadosRelatorio?: MetadadosRelatorioInadimplenciaLido;
};

function decodificarTexto(buffer: Buffer): string {
  if (buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) {
    return buffer.subarray(3).toString("utf8");
  }
  return buffer.toString("utf8");
}

function contarRegistros(matriz: string[][]): number {
  if (matriz.length <= 1) return 0;
  let total = 0;
  for (let i = 1; i < matriz.length; i += 1) {
    if (matriz[i].some((celula) => celula.trim())) total += 1;
  }
  return total;
}

export async function lerConteudoPlanilha(
  buffer: Buffer,
  formato: FormatoArquivoImportacao,
): Promise<ConteudoPlanilhaLido> {
  if (formato === "pdf") {
    const contatos = await interpretarPdfContatosUnidades(buffer);
    const registrosContatos = contatos ? contarRegistros(contatos.matriz) : 0;
    if (contatos && registrosContatos > 0) {
      return {
        formato,
        matriz: contatos.matriz,
        quantidadeRegistros: registrosContatos,
        metadadosRelatorio: {
          tipo: contatos.formato,
          condominioNome: contatos.condominioNome,
          paginas: contatos.paginas,
          inconsistencias: contatos.inconsistencias,
        },
      };
    }

    const relatorio = await interpretarPdfInadimplencia(buffer);
    const registrosDeterministicos = relatorio ? contarRegistros(relatorio.matriz) : 0;
    if (relatorio && registrosDeterministicos > 0) {
      return {
        formato,
        matriz: relatorio.matriz,
        quantidadeRegistros: registrosDeterministicos,
        metadadosRelatorio: {
          tipo: relatorio.formato,
          condominioNome: relatorio.condominioNome,
          paginas: relatorio.paginas,
          dataBase: relatorio.dataBase,
          inconsistencias: relatorio.inconsistencias,
        },
      };
    }

    const leituraIaContatos = await tentarLeituraContatosPdfComIaEstrutura(buffer);
    if (leituraIaContatos) {
      return {
        formato,
        matriz: leituraIaContatos.matriz,
        quantidadeRegistros: leituraIaContatos.quantidadeRegistros,
        metadadosRelatorio: leituraIaContatos.metadadosRelatorio,
      };
    }

    const contextoFalhaDeterministica = montarContextoFalhaLeituraDeterministicaInadimplencia(
      relatorio,
      registrosDeterministicos,
    );
    const classificacaoInadimplencia = await classificarEstruturaInadimplenciaPdf(
      buffer,
      undefined,
      contextoFalhaDeterministica,
    );
    if (
      classificacaoInadimplencia &&
      !classificacaoInadimplencia.iaIndisponivel &&
      classificacaoInadimplencia.quantidadeRegistros > 0
    ) {
      const leituraIa = montarLeituraInadimplenciaComEstruturaIa(classificacaoInadimplencia);
      return {
        formato,
        matriz: leituraIa.matriz,
        quantidadeRegistros: leituraIa.quantidadeRegistros,
        metadadosRelatorio: leituraIa.metadadosRelatorio,
      };
    }

    throw new LeituraArquivoImportacaoError(
      "Não foi possível extrair o relatório deste PDF. Envie inadimplência ou contatos das unidades com texto selecionável.",
      "pdf_sem_texto",
      detalheFalhaLeituraPdfInadimplencia(classificacaoInadimplencia),
    );
  }

  if (formato === "xlsx") {
    try {
      const matriz = lerMatrizXlsx(buffer, LIMITES_ARQUIVO_IMPORTACAO.registrosMaximos);
      if (matriz.length === 0) {
        throw new LeituraArquivoImportacaoError("Arquivo vazio.", "arquivo_vazio");
      }
      return { formato, matriz, quantidadeRegistros: contarRegistros(matriz) };
    } catch (error) {
      if (error instanceof LeituraArquivoImportacaoError) throw error;
      if (error instanceof PlanilhaLimiteError) {
        throw new LeituraArquivoImportacaoError(
          `O arquivo excede o limite de ${LIMITES_ARQUIVO_IMPORTACAO.registrosMaximos.toLocaleString("pt-BR")} registros.`,
          "muitos_registros",
        );
      }
      if (error instanceof ZipMinimoError) {
        const macros = /macro/i.test(error.message);
        const protegido = /senha|protegido/i.test(error.message);
        throw new LeituraArquivoImportacaoError(
          macros
            ? error.message
            : protegido
              ? "Planilha protegida por senha ou que não pode ser lida. Envie uma versão desbloqueada."
              : error.message,
          macros || protegido ? "arquivo_protegido" : "arquivo_corrompido",
        );
      }
      throw new LeituraArquivoImportacaoError("Arquivo Excel inválido ou corrompido.", "arquivo_corrompido");
    }
  }

  const conteudoTexto = decodificarTexto(buffer).replace(/^\uFEFF/, "");
  if (!conteudoTexto.trim()) {
    throw new LeituraArquivoImportacaoError("Arquivo vazio.", "arquivo_vazio");
  }

  let matriz: string[][];
  try {
    matriz = lerMatrizPlanilha(conteudoTexto, LIMITES_ARQUIVO_IMPORTACAO.registrosMaximos);
  } catch (error) {
    if (error instanceof PlanilhaLimiteError) {
      throw new LeituraArquivoImportacaoError(
        `O arquivo excede o limite de ${LIMITES_ARQUIVO_IMPORTACAO.registrosMaximos.toLocaleString("pt-BR")} registros.`,
        "muitos_registros",
      );
    }
    throw new LeituraArquivoImportacaoError("Arquivo corrompido ou ilegível.", "arquivo_corrompido");
  }

  if (matriz.length === 0 || !matriz.some((linha) => linha.some((celula) => celula.trim()))) {
    throw new LeituraArquivoImportacaoError("Arquivo vazio.", "arquivo_vazio");
  }

  return { formato, conteudoTexto, matriz, quantidadeRegistros: contarRegistros(matriz) };
}

import { obterProcessoArquivoTemporario } from "@/lib/importacoes/armazenamento-temporario";
import type { MetadadosRelatorioInadimplenciaLido } from "@/lib/importacoes/entrada-arquivo";
import { hashConteudoArquivo } from "@/lib/importacoes/hash-arquivo";
import { ImportacaoCentroError } from "@/lib/importacao-centro/types";
import { assertPermissaoAcaoImportacao } from "@/lib/importacoes/permissoes";
import { FORMATOS_AUTORIZADOS_POR_MODULO, type ModuloImportacaoArquivo } from "@/lib/importacoes/limites";
import { RecebimentoArquivoError, receberArquivoImportacao, receberArquivoLegadoTexto } from "@/lib/importacoes/receber-arquivo";

function moduloComRecebimentoSeguro(modulo: string): modulo is ModuloImportacaoArquivo {
  return Object.hasOwn(FORMATOS_AUTORIZADOS_POR_MODULO, modulo);
}

export type EntradaImportacaoResolvida = {
  origem: string;
  arquivo: string;
  conteudo: string;
  hashArquivo: string;
  processoId?: string;
  matrizPlanilha?: string[][];
  metadadosRelatorio?: MetadadosRelatorioInadimplenciaLido;
};

export async function resolverEntradaImportacao(
  modulo: string,
  userId: number,
  input: {
    origem: string;
    arquivo?: string;
    conteudo?: string;
    processoId?: string;
    hashArquivo?: string;
  },
): Promise<EntradaImportacaoResolvida> {
  const origem = input.origem.trim();

  if (input.processoId?.trim()) {
    const processo = obterProcessoArquivoTemporario(input.processoId.trim(), userId);
    if (!processo) {
      throw new ImportacaoCentroError(
        "Processo de importação inválido ou expirado. Envie o arquivo novamente.",
        400,
      );
    }
    if (!moduloComRecebimentoSeguro(modulo)) {
      throw new ImportacaoCentroError("Módulo de importação não suportado.", 400);
    }
    if (processo.modulo !== modulo) {
      throw new ImportacaoCentroError(
        "O destino da conferência não corresponde ao arquivo enviado. Volte à etapa Arquivo e valide novamente.",
        400,
      );
    }
    if (input.hashArquivo && input.hashArquivo !== processo.hashArquivo) {
      throw new ImportacaoCentroError("O arquivo não confere com a validação anterior.", 409);
    }
    return {
      origem,
      arquivo: processo.nomeArquivo,
      conteudo: processo.conteudoTexto ?? "",
      hashArquivo: processo.hashArquivo,
      processoId: processo.id,
      matrizPlanilha: processo.matrizPlanilha,
      metadadosRelatorio: processo.metadadosRelatorio,
    };
  }

  const arquivo = input.arquivo?.trim() ?? "";
  const conteudo = input.conteudo ?? "";
  if (!conteudo.trim()) {
    throw new ImportacaoCentroError("Envie o arquivo ou o identificador do processo de importação.", 400);
  }

  if (!moduloComRecebimentoSeguro(modulo)) {
    return {
      origem,
      arquivo: arquivo || "importacao.csv",
      conteudo,
      hashArquivo: hashConteudoArquivo(conteudo),
    };
  }

  try {
    const recebido = await receberArquivoLegadoTexto({
      userId,
      modulo,
      nomeArquivo: arquivo || `importacao-${modulo}.csv`,
      conteudo,
    });
    const processo = obterProcessoArquivoTemporario(recebido.processoId, userId);
    return {
      origem,
      arquivo: recebido.nomeArquivo,
      conteudo,
      hashArquivo: recebido.hashArquivo,
      processoId: recebido.processoId,
      matrizPlanilha: processo?.matrizPlanilha,
      metadadosRelatorio: processo?.metadadosRelatorio,
    };
  } catch (error) {
    if (error instanceof RecebimentoArquivoError) {
      throw new ImportacaoCentroError(error.message, error.status, error.detalhe);
    }
    throw error;
  }
}

export async function receberUploadImportacao(
  modulo: ModuloImportacaoArquivo,
  userId: number,
  input: { nomeArquivo: string; buffer: Buffer; mimeDeclarado?: string },
) {
  await assertPermissaoAcaoImportacao(userId, "iniciarImportacao");
  try {
    return await receberArquivoImportacao({
      userId,
      modulo,
      nomeArquivo: input.nomeArquivo,
      buffer: input.buffer,
      mimeDeclarado: input.mimeDeclarado,
    });
  } catch (error) {
    if (error instanceof RecebimentoArquivoError) {
      throw new ImportacaoCentroError(error.message, error.status, error.detalhe);
    }
    throw error;
  }
}

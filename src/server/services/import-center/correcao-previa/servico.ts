import {
  enriquecerLinhasConferenciaDebitos,
  montarResumoLinhaDebitoImportacao,
} from "@/lib/importacao-centro/adaptadores/debitos";
import { escopoCondominios } from "@/data/catalogo";
import { aplicarMotorValidacaoImportacao } from "@/lib/importacao-centro/motor-validacao";
import { CODIGO_INCONSISTENCIA_CONDOMINIO_AUSENTE } from "@/lib/importacao-centro/resumo-aprovacao";
import type { ContextoImportacaoContatosUnidades } from "@/lib/importacao-centro/adaptadores/contatos-unidades-types";
import { aplicarCorrecoesPayloadDebitos } from "@/lib/importacao-centro/correcao-previa/modulos/debitos";
import { aplicarCorrecoesPayloadContatosUnidades } from "@/lib/importacao-centro/correcao-previa/modulos/contatos-unidades";
import type { RegistroHistoricoCorrecaoPrevia } from "@/lib/importacao-centro/correcao-previa/types";
import {
  atualizarSessaoPreviaImportacao,
  obterSessaoPreviaImportacao,
  registrarSessaoPreviaImportacao,
  removerSessaoPreviaImportacao,
  type SessaoPreviaImportacao,
} from "@/lib/importacao-centro/correcao-previa/sessao";
import { montarPreview, pipelineConferencia } from "@/lib/importacao-centro/conferencia";
import { revalidarLinhaMotorImportacao } from "@/lib/importacao-centro/motor-validacao/revalidar-linha";
import { agoraIso } from "@/data/catalogo";
import type { AdaptadorImportacao, LinhaConferencia, LinhaParseada, PreviewImportacaoCentral } from "@/lib/importacao-centro/types";
import { ImportacaoCentroError } from "@/lib/importacao-centro/types";
import { assertPermissaoAcaoImportacao } from "@/lib/importacoes/permissoes";
import type { DebitoImportRow } from "@/lib/importacoes/importar-debitos-planilha";
import type { ContextoLeituraImportacao } from "@/lib/importacao-centro/contexto-leitura-importacao";
import type { ResponsavelVinculoImportPayload } from "@/shared/types/spreadsheet-import";

function leituraDoContextoImportacao<TContexto>(contexto: TContexto): ContextoLeituraImportacao {
  return (contexto as { leitura: ContextoLeituraImportacao }).leitura;
}

export type EntradaRegistrarSessaoPrevia<TPayload, TContexto> = {
  sessaoPreviaId: string;
  userId: number;
  hashArquivo: string;
  origem: string;
  arquivo: string;
  matriz: string[][];
  contexto: TContexto;
  adapter: AdaptadorImportacao<TPayload, TContexto>;
  parseadas: LinhaParseada<TPayload>[];
  linhasInternas: LinhaConferencia<TPayload>[];
  inconsistenciasArquivo: import("@/lib/importacao-centro/motor-validacao/types").InconsistenciaValidacao[];
};

export function criarSessaoPreviaAposPreview<TPayload, TContexto>(
  entrada: EntradaRegistrarSessaoPrevia<TPayload, TContexto>,
): void {
  const sessao: SessaoPreviaImportacao<TPayload, TContexto> = {
    sessaoPreviaId: entrada.sessaoPreviaId,
    userId: entrada.userId,
    hashArquivo: entrada.hashArquivo,
    modulo: entrada.adapter.modulo,
    origem: entrada.origem,
    arquivo: entrada.arquivo,
    matriz: entrada.matriz,
    contexto: entrada.contexto,
    parseadas: entrada.parseadas,
    linhasInternas: entrada.linhasInternas,
    inconsistenciasArquivo: entrada.inconsistenciasArquivo,
    historicoCorrecoes: [],
    correcoesPorLinha: new Map(),
    criadoEm: Date.now(),
  };
  registrarSessaoPreviaImportacao(sessao);
}

export function obterPreviewDaSessao<TPayload, TContexto>(
  userId: number,
  sessaoPreviaId: string,
  hashArquivo: string,
  adapter: AdaptadorImportacao<TPayload, TContexto>,
): PreviewImportacaoCentral | null {
  const sessao = obterSessaoPreviaImportacao<TPayload, TContexto>(userId, sessaoPreviaId, hashArquivo);
  if (!sessao) return null;

  return montarPreview({
    hashArquivo: sessao.hashArquivo,
    origem: sessao.origem,
    arquivo: sessao.arquivo,
    adapter,
    contexto: sessao.contexto,
    leitura: leituraDoContextoImportacao(sessao.contexto),
    linhas: sessao.linhasInternas,
    inconsistenciasArquivo: sessao.inconsistenciasArquivo,
  });
}

export type ResultadoCorrecaoLinhaPrevia<TPayload = DebitoImportRow> = {
  preview: PreviewImportacaoCentral;
  linha: LinhaConferencia<TPayload>;
  historicoCorrecoes: RegistroHistoricoCorrecaoPrevia[];
  correcaoAceita: boolean;
  mensagens?: string[];
};

export async function corrigirLinhaPreviaDebitos(
  userId: number,
  input: {
    sessaoPreviaId: string;
    hashArquivo: string;
    linha: number;
    campos: Record<string, string>;
  },
  adapter: AdaptadorImportacao<DebitoImportRow, import("@/lib/importacao-centro/adaptadores/debitos").ContextoImportacaoDebitos>,
): Promise<ResultadoCorrecaoLinhaPrevia<DebitoImportRow>> {
  await assertPermissaoAcaoImportacao(userId, "corrigirRegistros");
  const sessao = obterSessaoPreviaImportacao<DebitoImportRow, import("@/lib/importacao-centro/adaptadores/debitos").ContextoImportacaoDebitos>(
    userId,
    input.sessaoPreviaId,
    input.hashArquivo,
  );
  if (!sessao) {
    throw new ImportacaoCentroError("Sessão de pré-visualização expirada ou inválida. Valide o arquivo novamente.", 404);
  }

  if (adapter.modulo !== "debitos") {
    throw new ImportacaoCentroError("Correção na prévia não suportada para este módulo.", 400);
  }

  const indice = sessao.parseadas.findIndex((item) => item.linha === input.linha);
  if (indice < 0) {
    throw new ImportacaoCentroError(`Linha ${input.linha} não encontrada na pré-visualização.`, 404);
  }

  const atual = sessao.parseadas[indice];
  const payloadBase =
    atual.payload ??
    (atual.validacao?.dadosNormalizados && typeof atual.validacao.dadosNormalizados === "object"
      ? (atual.validacao.dadosNormalizados as DebitoImportRow)
      : undefined);
  if (!payloadBase) {
    throw new ImportacaoCentroError("Esta linha não possui dados corrigíveis.", 400);
  }

  const { payload: payloadCorrigido, aplicadas, erros } = aplicarCorrecoesPayloadDebitos(payloadBase, input.campos, {
    contexto: {
      condominios: sessao.contexto.condominios,
      unidades: sessao.contexto.unidades,
    },
  });
  if (aplicadas.length === 0 && erros.length === 0) {
    throw new ImportacaoCentroError("Nenhuma alteração válida foi informada.", 400);
  }
  if (erros.length > 0) {
    throw new ImportacaoCentroError(erros.join(" "), 400);
  }

  const dadosOriginaisPreservados = atual.validacao?.dadosOriginais ?? {};
  const linhaRevalidada = revalidarLinhaMotorImportacao(
    { ...atual, payload: payloadCorrigido, erro: undefined },
    {
      modulo: adapter.modulo,
      matriz: sessao.matriz,
      contexto: sessao.contexto,
      inconsistenciasArquivo: sessao.inconsistenciasArquivo,
      dadosOriginaisPreservados,
    },
  );

  const parseadas = [...sessao.parseadas];
  parseadas[indice] = linhaRevalidada;

  const linhasInternas = (await pipelineConferencia(parseadas, adapter, sessao.contexto)).map((item) => {
    if (item.linha !== input.linha) return item;
    if (!item.payload) return item;
    return {
      ...item,
      resumo: montarResumoLinhaDebitoImportacao(item.payload),
    };
  });

  const agora = agoraIso();
  const novosHistoricos: RegistroHistoricoCorrecaoPrevia[] = aplicadas.map((item) => ({
    linha: input.linha,
    campo: item.campo,
    valorOriginal: item.valorOriginal,
    valorCorrigido: item.valorCorrigido,
    aplicadoEm: agora,
    usuarioId: userId,
    revalidacao: linhaRevalidada.validacao?.resultado ?? "erro",
  }));

  const historicoCorrecoes = [...sessao.historicoCorrecoes, ...novosHistoricos];
  const correcoesPorLinha = new Map(sessao.correcoesPorLinha);
  const linhaCorrecoes = { ...(correcoesPorLinha.get(input.linha) ?? {}) };
  for (const item of aplicadas) {
    const existente = linhaCorrecoes[item.campo];
    linhaCorrecoes[item.campo] = {
      original: existente?.original ?? item.valorOriginal,
      corrigido: item.valorCorrigido,
    };
  }
  correcoesPorLinha.set(input.linha, linhaCorrecoes);

  atualizarSessaoPreviaImportacao(userId, input.sessaoPreviaId, {
    parseadas,
    linhasInternas,
    historicoCorrecoes,
    correcoesPorLinha,
  });

  const preview = montarPreview({
    hashArquivo: sessao.hashArquivo,
    origem: sessao.origem,
    arquivo: sessao.arquivo,
    adapter,
    contexto: sessao.contexto,
    leitura: leituraDoContextoImportacao(sessao.contexto),
    linhas: linhasInternas,
    inconsistenciasArquivo: sessao.inconsistenciasArquivo,
  });

  const linhaAtualizada = linhasInternas.find((item) => item.linha === input.linha);
  if (!linhaAtualizada) {
    throw new ImportacaoCentroError("Não foi possível atualizar a linha após a correção.", 500);
  }

  const correcaoAceita = linhaRevalidada.validacao?.resultado !== "erro";

  return {
    preview,
    linha: linhaAtualizada,
    historicoCorrecoes: novosHistoricos,
    correcaoAceita,
    mensagens: linhaRevalidada.validacao?.inconsistencias.map((item) => item.mensagem),
  };
}

export async function corrigirLinhaPreviaContatosUnidades(
  userId: number,
  input: {
    sessaoPreviaId: string;
    hashArquivo: string;
    linha: number;
    campos: Record<string, string>;
  },
  adapter: AdaptadorImportacao<ResponsavelVinculoImportPayload, ContextoImportacaoContatosUnidades>,
): Promise<ResultadoCorrecaoLinhaPrevia<ResponsavelVinculoImportPayload>> {
  await assertPermissaoAcaoImportacao(userId, "corrigirRegistros");
  const sessao = obterSessaoPreviaImportacao<ResponsavelVinculoImportPayload, ContextoImportacaoContatosUnidades>(
    userId,
    input.sessaoPreviaId,
    input.hashArquivo,
  );
  if (!sessao) {
    throw new ImportacaoCentroError("Sessão de pré-visualização expirada ou inválida. Valide o arquivo novamente.", 404);
  }

  if (adapter.modulo !== "contatos-unidades") {
    throw new ImportacaoCentroError("Correção na prévia não suportada para este módulo.", 400);
  }

  const indice = sessao.parseadas.findIndex((item) => item.linha === input.linha);
  if (indice < 0) {
    throw new ImportacaoCentroError(`Linha ${input.linha} não encontrada na pré-visualização.`, 404);
  }

  const atual = sessao.parseadas[indice]!;
  const payloadBase =
    atual.payload ??
    (atual.validacao?.dadosNormalizados && typeof atual.validacao.dadosNormalizados === "object"
      ? (atual.validacao.dadosNormalizados as ResponsavelVinculoImportPayload)
      : undefined);
  const dadosOriginais = atual.validacao?.dadosOriginais;

  if (!payloadBase && (!dadosOriginais || Object.keys(dadosOriginais).length === 0)) {
    throw new ImportacaoCentroError("Esta linha não possui dados corrigíveis.", 400);
  }

  const { payload: payloadCorrigido, erroParse, aplicadas, erros } = aplicarCorrecoesPayloadContatosUnidades(
    payloadBase,
    dadosOriginais,
    input.campos,
    {
      condominios: sessao.contexto.condominios,
      unidades: sessao.contexto.unidades,
    },
  );
  if (aplicadas.length === 0 && erros.length === 0) {
    throw new ImportacaoCentroError("Nenhuma alteração válida foi informada.", 400);
  }
  if (erros.length > 0) {
    throw new ImportacaoCentroError(erros.join(" "), 400);
  }

  const dadosOriginaisPreservados = atual.validacao?.dadosOriginais ?? {};
  const linhaRevalidada = revalidarLinhaMotorImportacao(
    {
      ...atual,
      payload: payloadCorrigido,
      erro: erroParse,
    },
    {
      modulo: adapter.modulo,
      matriz: sessao.matriz,
      contexto: sessao.contexto,
      inconsistenciasArquivo: sessao.inconsistenciasArquivo,
      dadosOriginaisPreservados,
    },
  );

  const parseadas = [...sessao.parseadas];
  parseadas[indice] = linhaRevalidada;

  let linhasInternas = await pipelineConferencia(parseadas, adapter, sessao.contexto);
  if (adapter.aposConferencia) {
    linhasInternas = adapter.aposConferencia(linhasInternas, sessao.contexto);
  }

  const agora = agoraIso();
  const novosHistoricos: RegistroHistoricoCorrecaoPrevia[] = aplicadas.map((item) => ({
    linha: input.linha,
    campo: item.campo,
    valorOriginal: item.valorOriginal,
    valorCorrigido: item.valorCorrigido,
    aplicadoEm: agora,
    usuarioId: userId,
    revalidacao: linhaRevalidada.validacao?.resultado ?? "erro",
  }));

  const historicoCorrecoes = [...sessao.historicoCorrecoes, ...novosHistoricos];
  const correcoesPorLinha = new Map(sessao.correcoesPorLinha);
  const linhaCorrecoes = { ...(correcoesPorLinha.get(input.linha) ?? {}) };
  for (const item of aplicadas) {
    const existente = linhaCorrecoes[item.campo];
    linhaCorrecoes[item.campo] = {
      original: existente?.original ?? item.valorOriginal,
      corrigido: item.valorCorrigido,
    };
  }
  correcoesPorLinha.set(input.linha, linhaCorrecoes);

  atualizarSessaoPreviaImportacao(userId, input.sessaoPreviaId, {
    parseadas,
    linhasInternas,
    historicoCorrecoes,
    correcoesPorLinha,
  });

  const preview = montarPreview({
    hashArquivo: sessao.hashArquivo,
    origem: sessao.origem,
    arquivo: sessao.arquivo,
    adapter,
    contexto: sessao.contexto,
    leitura: leituraDoContextoImportacao(sessao.contexto),
    linhas: linhasInternas,
    inconsistenciasArquivo: sessao.inconsistenciasArquivo,
  });

  const linhaAtualizada = linhasInternas.find((item) => item.linha === input.linha);
  if (!linhaAtualizada) {
    throw new ImportacaoCentroError("Não foi possível atualizar a linha após a correção.", 500);
  }

  const correcaoAceita = linhaRevalidada.validacao?.resultado !== "erro";

  return {
    preview,
    linha: linhaAtualizada,
    historicoCorrecoes: novosHistoricos,
    correcaoAceita,
    mensagens: linhaRevalidada.validacao?.inconsistencias.map((item) => item.mensagem),
  };
}

export function obterEstadoSessaoPreviaParaConfirmacao<TPayload, TContexto>(
  userId: number,
  sessaoPreviaId: string | undefined,
  hashArquivo: string,
): {
  parseadas: LinhaParseada<TPayload>[];
  linhasInternas: LinhaConferencia<TPayload>[];
  contexto: TContexto;
  historicoCorrecoes: RegistroHistoricoCorrecaoPrevia[];
  origem: string;
  arquivo: string;
} | null {
  if (!sessaoPreviaId) return null;
  const sessao = obterSessaoPreviaImportacao<TPayload, TContexto>(userId, sessaoPreviaId, hashArquivo);
  if (!sessao) return null;
  return {
    parseadas: sessao.parseadas,
    linhasInternas: sessao.linhasInternas,
    contexto: sessao.contexto,
    historicoCorrecoes: sessao.historicoCorrecoes,
    origem: sessao.origem,
    arquivo: sessao.arquivo,
  };
}

export function encerrarSessaoPrevia(userId: number, sessaoPreviaId: string | undefined): void {
  if (!sessaoPreviaId) return;
  removerSessaoPreviaImportacao(userId, sessaoPreviaId);
}

function filtrarInconsistenciaCondominioAusente(
  inconsistencias: import("@/lib/importacao-centro/motor-validacao/types").InconsistenciaValidacao[],
): import("@/lib/importacao-centro/motor-validacao/types").InconsistenciaValidacao[] {
  return inconsistencias.filter((item) => item.codigo !== CODIGO_INCONSISTENCIA_CONDOMINIO_AUSENTE);
}

function aplicarNomeCondominioNaMatrizImportacao(matriz: string[][], nomeCondominio: string): void {
  if (matriz.length < 2 || !nomeCondominio.trim()) return;
  const cabecalho = matriz[0] ?? [];
  const idx = cabecalho.findIndex((celula) => {
    const norm = celula.trim().toLocaleLowerCase("pt-BR");
    return norm === "condomínio" || norm === "condominio";
  });
  if (idx < 0) return;
  for (let i = 1; i < matriz.length; i += 1) {
    const linha = matriz[i];
    if (!linha) continue;
    while (linha.length <= idx) linha.push("");
    const atual = (linha[idx] ?? "").trim();
    if (!atual || atual === "—" || atual === "-") {
      linha[idx] = nomeCondominio;
    }
  }
}

export async function atribuirCondominioArquivoPreviaDebitos(
  userId: number,
  input: {
    sessaoPreviaId: string;
    hashArquivo: string;
    condominioId: number;
  },
  adapter: AdaptadorImportacao<DebitoImportRow, import("@/lib/importacao-centro/adaptadores/debitos").ContextoImportacaoDebitos>,
): Promise<{ preview: PreviewImportacaoCentral }> {
  await assertPermissaoAcaoImportacao(userId, "corrigirRegistros");
  const sessao = obterSessaoPreviaImportacao<
    DebitoImportRow,
    import("@/lib/importacao-centro/adaptadores/debitos").ContextoImportacaoDebitos
  >(userId, input.sessaoPreviaId, input.hashArquivo);
  if (!sessao) {
    throw new ImportacaoCentroError("Sessão de pré-visualização expirada ou inválida. Valide o arquivo novamente.", 404);
  }
  if (adapter.modulo !== "debitos") {
    throw new ImportacaoCentroError("Atribuição de condomínio não suportada para este módulo.", 400);
  }
  if (!Number.isFinite(input.condominioId) || input.condominioId <= 0) {
    throw new ImportacaoCentroError("Selecione um condomínio válido.", 400);
  }

  const contexto = sessao.contexto;
  const condominio = contexto.condominios.find((item) => item.id === input.condominioId);
  if (!condominio) {
    throw new ImportacaoCentroError("Condomínio inválido ou fora do escopo.", 400);
  }

  const leitura = leituraDoContextoImportacao(contexto);
  const permitido = escopoCondominios(leitura.cadastros, userId).some((item) => item.id === input.condominioId);
  if (!permitido) {
    throw new ImportacaoCentroError("Condomínio fora do seu escopo operacional.", 403);
  }

  const nomeCondominio = condominio.nome.trim();
  if (!nomeCondominio) {
    throw new ImportacaoCentroError("Condomínio sem nome cadastrado.", 400);
  }

  aplicarNomeCondominioNaMatrizImportacao(sessao.matriz, nomeCondominio);
  contexto.inconsistenciasRelatorio = filtrarInconsistenciaCondominioAusente(
    contexto.inconsistenciasRelatorio ?? [],
  );

  const interpretadas = adapter.interpretarMatriz(sessao.matriz, contexto);
  const resultadoMotor = await aplicarMotorValidacaoImportacao(interpretadas, {
    modulo: adapter.modulo,
    matriz: sessao.matriz,
    contexto,
  });
  const extras = adapter.inconsistenciasArquivo?.(contexto) ?? [];
  const inconsistenciasArquivo = filtrarInconsistenciaCondominioAusente([
    ...resultadoMotor.inconsistenciasArquivo,
    ...extras,
  ]);

  let linhasInternas = await pipelineConferencia(resultadoMotor.linhas, adapter, contexto);
  linhasInternas = enriquecerLinhasConferenciaDebitos(linhasInternas);

  atualizarSessaoPreviaImportacao(userId, input.sessaoPreviaId, {
    parseadas: resultadoMotor.linhas,
    linhasInternas,
    historicoCorrecoes: sessao.historicoCorrecoes,
    correcoesPorLinha: new Map(),
    matriz: sessao.matriz,
    inconsistenciasArquivo,
    contexto,
  });

  const preview = montarPreview({
    hashArquivo: sessao.hashArquivo,
    origem: sessao.origem,
    arquivo: sessao.arquivo,
    adapter,
    contexto,
    leitura,
    linhas: linhasInternas,
    inconsistenciasArquivo,
  });

  return { preview };
}

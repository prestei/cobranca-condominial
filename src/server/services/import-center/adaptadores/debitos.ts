import {
  agoraIso,
  escopoCondominios,
  nomeCondominio,
  SITUACAO_INADIMPLENCIA_ATIVA,
  situacaoCobrancaUnidade,
  type Debito,
  type Importacao,
} from "@/data/catalogo";
import {
  alocarIdDebito,
  registrarAuditoriaLeitura,
  resolverIdRegistroImportacao,
  type ContextoLeituraImportacao,
} from "@/lib/importacao-centro/contexto-leitura-importacao";
import { situacaoDestinoAposDebitoEmAberto } from "@/lib/debitos/promover-unidade-cobranca";
import {
  detectarDuplicidadeDebito,
  encontrarDebitoCorrespondente,
} from "@/lib/importacao-centro/detecao-duplicidades";
import { situacaoAPartirDaDetecao } from "@/lib/importacao-centro/detecao-duplicidades/mapear-linha";
import { idsDebitosEmNegociacaoAtiva } from "@/lib/debitos/operational-situation";
import { totalComposicaoDebitoGravada } from "@/data/catalogo";
import type { InconsistenciaValidacao } from "@/lib/importacao-centro/motor-validacao/types";
import {
  FORMATO_IMPORTACAO_DEBITOS_V1,
  interpretarPlanilhaDebitos,
  origemImportacaoValida,
  realinharIdsCadastroDebitoImportRow,
  type DebitoImportRow,
} from "@/lib/importacoes/importar-debitos-planilha";
import { montarCamposHistoricoFinal } from "@/lib/importacao-centro/historico-auditoria";
import { resolverSituacaoFinalImportacao, importacaoConcluidaOuParcial } from "@/lib/importacao-centro/situacao-importacao";
import { parseObservacaoImportacao } from "@/lib/importacoes/hash-arquivo";
import {
  atualizarCadastrosLeituraImportacaoDebitos,
  provisionarCadastrosImportacaoDebitos,
  registrarProvisionamentoPendenteObservacao,
} from "@/lib/importacoes/inadimplencia/provisionar-cadastros-debitos";
import { assertEscopoGravacaoImportacaoDebitos } from "@/lib/importacoes/permissoes";
import type {
  AdaptadorImportacao,
  CadastrosGravacaoImportacao,
  ContadoresImportacao,
  EscopoPersistenciaImportacao,
  ExtrasGravacaoConfirmacaoImportacao,
  LinhaConferencia,
  LinhaParseada,
} from "@/lib/importacao-centro/types";

export type ContextoImportacaoDebitos = {
  leitura: ContextoLeituraImportacao;
  condominios: Array<{ id: number; nome: string; identificadorExterno: string; status?: string }>;
  unidades: Array<{
    id: number;
    condominioId: number;
    identificacao: string;
    bloco: string;
    status: string;
    situacao?: string;
  }>;
  debitos: Debito[];
  debitosMutaveis: Debito[];
  /** Condomínios do escopo operacional (carteira/vínculo); usado no merge ao gravar. */
  idsCondominioEscopo: Set<number>;
  /** Unidades que receberam débito novo/atualizado nesta confirmação → entram em cobrança. */
  unidadeIdsComDebitoImportado: Set<number>;
  debitoIdsNovos: Set<number>;
  debitoIdsAtualizados: Set<number>;
  formatoDetectado?: string;
  /** Data a que se referem os valores do arquivo (`AAAA-MM-DD`). */
  dataBase?: string;
  inconsistenciasRelatorio?: InconsistenciaValidacao[];
};

/** Código da unidade (ex.: MB-0102) — sem prefixar o condomínio (já vai em `condominio`). */
export function identificacaoUnidadeResumoDebito(unidadeId: number, leitura?: ContextoLeituraImportacao): string {
  const unidade = leitura?.cadastros.unidades.find((item) => item.id === unidadeId);
  const codigo = unidade?.identificacao?.trim();
  return codigo && codigo.length > 0 ? codigo : "—";
}

export function montarResumoLinhaDebitoImportacao(row: DebitoImportRow): Record<string, string> {
  return {
    condominio: nomeCondominio(row.condominioId),
    unidade: identificacaoUnidadeResumoDebito(row.unidadeId),
    responsavel: row.metaOrigem?.responsavel?.trim() || "—",
    categoria: row.descricao.trim() || row.status.trim() || "—",
    referencia: row.referencia,
    vencimento: row.dataVencimento,
    valorOriginal: row.valorOriginal || row.valor,
    multa: row.multa,
    juros: row.juros,
    correcao: row.correcao,
    honorarios: row.honorarios?.trim() || "—",
    total: row.valorAtualizado,
    valorAtualizado: row.valorAtualizado,
    identificadorExterno: row.identificadorExterno,
  };
}

import {
  mesclarResumoLinhaImportacao,
  montarResumoDebitoDeDadosOriginais,
} from "@/lib/importacao-centro/adaptadores/debitos-resumo";
export { montarResumoDebitoDeDadosOriginais };

export function enriquecerLinhasConferenciaDebitos(
  linhas: LinhaConferencia<DebitoImportRow>[],
): LinhaConferencia<DebitoImportRow>[] {
  return linhas.map((item) => ({
    ...item,
    resumo: mesclarResumoLinhaImportacao(item.resumo, item.validacao?.dadosOriginais),
  }));
}

/** Alinha IDs de condomínio/unidade da sessão de prévia ao cadastro já provisionado no banco na confirmação. */
export function sincronizarLinhasConfirmacaoDebitos(
  parseadas: LinhaParseada<DebitoImportRow>[],
  linhas: LinhaConferencia<DebitoImportRow>[] | undefined,
  contextoAtual: ContextoImportacaoDebitos,
  contextoSessao: ContextoImportacaoDebitos,
): {
  parseadas: LinhaParseada<DebitoImportRow>[];
  linhas?: LinhaConferencia<DebitoImportRow>[];
} {
  const cadastrosAtuais = contextoAtual.leitura.cadastros;
  const cadastrosSessao = contextoSessao.leitura.cadastros;

  const payloadPorLinha = new Map<number, DebitoImportRow>();
  const parseadasAtualizadas = parseadas.map((item) => {
    if (!item.payload) return item;
    const payload = realinharIdsCadastroDebitoImportRow(item.payload, cadastrosAtuais, cadastrosSessao);
    payloadPorLinha.set(item.linha, payload);
    return { ...item, payload };
  });

  if (!linhas) {
    return { parseadas: parseadasAtualizadas, linhas: undefined };
  }

  const linhasComPayload = linhas.map((item) => {
    const payload =
      item.payload != null
        ? realinharIdsCadastroDebitoImportRow(item.payload, cadastrosAtuais, cadastrosSessao)
        : payloadPorLinha.get(item.linha);
    if (!payload) return item;
    return { ...item, payload };
  });

  return {
    parseadas: parseadasAtualizadas,
    linhas: enriquecerLinhasConferenciaDebitos(linhasComPayload),
  };
}

function classificarDebitoContraBase(
  row: DebitoImportRow,
  debitos: Debito[],
  leitura: ContextoLeituraImportacao,
): Pick<LinhaConferencia<DebitoImportRow>, "situacao" | "mensagem" | "resumo" | "conflito"> {
  const resumo = {
    ...montarResumoLinhaDebitoImportacao(row),
    unidade: identificacaoUnidadeResumoDebito(row.unidadeId, leitura),
  };
  const detecao = detectarDuplicidadeDebito(row, debitos);
  const correspondenteId = detecao.registroExistenteId;
  const existente =
    correspondenteId !== undefined ? debitos.find((item) => item.id === correspondenteId) : undefined;

  if (existente?.fonteValores === "manual") {
    return {
      ...situacaoAPartirDaDetecao(detecao, { manualProtegido: true }),
      resumo,
    };
  }

  const emNegociacao = idsDebitosEmNegociacaoAtiva(leitura.cadastros.propostasNegociacao ?? []);
  if (correspondenteId !== undefined && emNegociacao.has(correspondenteId)) {
    return {
      situacao: "manual_protegido",
      mensagem: "Débito com acordo formalizado (Aceita) — valores não são sobrescritos pela importação.",
      resumo,
      conflito: detecao.correspondencia !== "nenhuma" ? { correspondencia: detecao.correspondencia, registroExistenteId: correspondenteId, acoesPermitidas: detecao.acoesPermitidas, acaoPadrao: detecao.acaoPadrao, criteriosCoincidentes: detecao.criteriosCoincidentes, criteriosDivergentes: detecao.criteriosDivergentes } : undefined,
    };
  }

  const mapeado = situacaoAPartirDaDetecao(detecao);
  return { ...mapeado, resumo };
}

function debitoAPartirDaLinhaImportacao(
  row: DebitoImportRow,
  origem: string,
  base?: Debito,
): Debito {
  const honorarios = row.honorarios?.trim() ?? "";
  const rascunhoComposicao: Pick<
    Debito,
    "valorOriginal" | "valor" | "juros" | "multa" | "correcao" | "honorarios"
  > = {
    valorOriginal: row.valorOriginal,
    valor: row.valor,
    multa: row.multa,
    juros: row.juros,
    correcao: row.correcao,
    honorarios,
  };
  const totalComposicao = totalComposicaoDebitoGravada(rascunhoComposicao);
  const valorAtualizadoInformado = (row.valorAtualizado ?? "").trim().replace(",", ".");
  const valorAtualizadoNumero = Number(valorAtualizadoInformado);
  const valorAtualizado =
    totalComposicao > 0
      ? Math.max(
          totalComposicao,
          Number.isFinite(valorAtualizadoNumero) ? valorAtualizadoNumero : 0,
        ).toFixed(2)
      : row.valorAtualizado;
  const campos: Omit<Debito, "id"> = {
    condominioId: row.condominioId,
    unidadeId: row.unidadeId,
    referencia: row.referencia,
    descricao: row.descricao,
    dataVencimento: row.dataVencimento,
    valor: row.valor,
    valorOriginal: row.valorOriginal,
    multa: row.multa,
    juros: row.juros,
    correcao: row.correcao,
    valorAtualizado,
    status: row.status,
    dataPagamento: row.dataPagamento,
    valorPago: row.valorPago,
    identificadorExterno: row.identificadorExterno.trim(),
    honorarios,
    responsavel: row.metaOrigem?.responsavel?.trim() ?? base?.responsavel ?? "",
    origem,
    fonteValores: "origem",
    atualizadoEm: agoraIso(),
    situacaoInadimplencia: base?.situacaoInadimplencia ?? SITUACAO_INADIMPLENCIA_ATIVA,
    usuarioPrescricaoId: base?.usuarioPrescricaoId ?? null,
    prescritoEm: base?.prescritoEm ?? "",
    justificativaPrescricao: base?.justificativaPrescricao ?? "",
    situacaoOperacional: base?.situacaoOperacional ?? "Em aberto",
    situacaoOperacionalAlteradaEm: base?.situacaoOperacionalAlteradaEm ?? agoraIso(),
    usuarioSituacaoOperacionalId: base?.usuarioSituacaoOperacionalId ?? null,
  };
  if (base) {
    return { ...base, ...campos, id: base.id };
  }
  return {
    id: 0,
    ...campos,
  };
}

function aplicarRow(
  debitosMutaveis: Debito[],
  debitosJaSalvos: Debito[],
  row: DebitoImportRow,
  origem: string,
  leitura: ContextoLeituraImportacao,
  situacaoLinha: "novo" | "atualizacao",
): { debitos: Debito[]; acao: "novo" | "atualizacao" | "ignorado"; debitoId?: number } {
  const detecao = detectarDuplicidadeDebito(row, debitosJaSalvos);
  if (detecao.correspondencia === "exata") {
    return { debitos: debitosMutaveis, acao: "ignorado" };
  }

  if (situacaoLinha === "atualizacao") {
    const { debito: alvo } = encontrarDebitoCorrespondente(debitosJaSalvos, row);
    const existente =
      alvo ??
      (detecao.registroExistenteId !== undefined
        ? debitosJaSalvos.find((item) => item.id === detecao.registroExistenteId)
        : undefined);
    if (existente) {
      const atualizado = debitoAPartirDaLinhaImportacao(row, origem, existente);
      const lista = debitosMutaveis.some((item) => item.id === existente.id)
        ? debitosMutaveis.map((item) => (item.id === existente.id ? atualizado : item))
        : [...debitosMutaveis, atualizado];
      return { debitos: lista, acao: "atualizacao", debitoId: existente.id };
    }
    return { debitos: debitosMutaveis, acao: "ignorado" };
  }

  const { debito: duplicataNatural } = encontrarDebitoCorrespondente(debitosJaSalvos, row);
  if (duplicataNatural) {
    return { debitos: debitosMutaveis, acao: "ignorado" };
  }

  const nextId = alocarIdDebito(leitura);
  const novo = { ...debitoAPartirDaLinhaImportacao(row, origem), id: nextId };
  return { debitos: [...debitosMutaveis, novo], acao: "novo", debitoId: nextId };
}

function escopoPersistenciaImportacaoDebitos(
  contexto: ContextoImportacaoDebitos,
  importacao: Importacao,
): EscopoPersistenciaImportacao {
  const meta = parseObservacaoImportacao(importacao.observacaoInterna);
  const prov = meta.provisionamentoPrevia;
  const condominioIds = new Set<number>(prov?.condominioIds ?? []);
  const unidadeIds = new Set<number>([...contexto.unidadeIdsComDebitoImportado, ...(prov?.unidadeIds ?? [])]);
  for (const id of [...contexto.debitoIdsNovos, ...contexto.debitoIdsAtualizados]) {
    const debito = contexto.debitosMutaveis.find((item) => item.id === id);
    if (!debito) continue;
    condominioIds.add(debito.condominioId);
    unidadeIds.add(debito.unidadeId);
  }
  return {
    debitoIdsNovos: [...contexto.debitoIdsNovos],
    debitoIdsAtualizados: [...contexto.debitoIdsAtualizados],
    condominioIds: [...condominioIds],
    unidadeIds: [...unidadeIds],
    responsavelIds: prov?.responsavelIds,
    vinculoIds: prov?.vinculoIds,
    importacaoIds: [importacao.id],
  };
}

function montarGravacaoConfirmacaoDebitos(
  contexto: ContextoImportacaoDebitos,
  importacao: Importacao,
  extras: ExtrasGravacaoConfirmacaoImportacao,
): CadastrosGravacaoImportacao {
  const escopo = escopoPersistenciaImportacaoDebitos(contexto, importacao);
  const idsDebito = new Set([...(escopo.debitoIdsNovos ?? []), ...(escopo.debitoIdsAtualizados ?? [])]);
  const cadastros = contexto.leitura.cadastros;
  const pick = <T extends { id: number }>(lista: T[], ids?: number[]) => {
    if (!ids?.length) return [] as T[];
    const permitidos = new Set(ids);
    return lista.filter((item) => permitidos.has(item.id));
  };
  return {
    condominios: pick(cadastros.condominios, escopo.condominioIds),
    unidades: pick(cadastros.unidades, escopo.unidadeIds),
    responsaveis: pick(cadastros.responsaveis, escopo.responsavelIds),
    vinculos: pick(cadastros.vinculos, escopo.vinculoIds),
    debitos: contexto.debitosMutaveis.filter((item) => idsDebito.has(item.id)),
    importacoes: [importacao],
    auditoria: extras.auditoriaNovos,
    atribuicoesCobranca: extras.atribuicoesNovos,
  };
}

function importacaoConcluidaComHash(hash: string, leitura: ContextoLeituraImportacao): boolean {
  return leitura.efeitos.importacoes.some((item) => {
    if (item.tipo !== "debitos" || !importacaoConcluidaOuParcial(item.status)) return false;
    const meta = parseObservacaoImportacao(item.observacaoInterna);
    if (meta.hashArquivo !== hash) return false;
    const novos = Number.parseInt(item.quantidadeImportados, 10) || 0;
    const atualizados = Number.parseInt(item.quantidadeAtualizados, 10) || 0;
    return novos + atualizados > 0;
  });
}

export const adaptadorImportacaoDebitos: AdaptadorImportacao<DebitoImportRow, ContextoImportacaoDebitos> = {
    modulo: "debitos",
    tipoImportacao: "debitos",
    formato: FORMATO_IMPORTACAO_DEBITOS_V1,
    politicaAprovacao: { permitirImportacaoParcial: true, suportaTotalFinanceiro: true },

  prepararContexto(userId, leitura) {
    const cadastros = leitura.cadastros;
    const idsCondominioEscopo = new Set(escopoCondominios(cadastros, userId).map((item) => item.id));
    // Resolução após provisionamento: catálogo completo. A carteira do atendente não inclui
    // condomínio/unidade criados nesta importação — filtrar só pelo escopo gerava
    // "Condomínio inválido ou fora do escopo" mesmo com cadastro auxiliar já gravado.
    const condominios = cadastros.condominios.map((item) => ({
      id: item.id,
      nome: item.nome,
      identificadorExterno: item.identificadorExterno,
      status: item.status,
    }));
    const unidades = cadastros.unidades.map((item) => ({
      id: item.id,
      condominioId: item.condominioId,
      identificacao: item.identificacao,
      bloco: item.bloco ?? "",
      status: item.status,
      situacao: item.situacao,
    }));
    // Débitos existentes só do escopo operacional (não sobrescrever carteira alheia na atualização).
    const debitos = cadastros.debitos.filter((item) => idsCondominioEscopo.has(item.condominioId));
    return {
      leitura,
      condominios,
      unidades,
      debitos,
      debitosMutaveis: [...debitos],
      idsCondominioEscopo,
      unidadeIdsComDebitoImportado: new Set<number>(),
      debitoIdsNovos: new Set<number>(),
      debitoIdsAtualizados: new Set<number>(),
      formatoDetectado: FORMATO_IMPORTACAO_DEBITOS_V1,
      inconsistenciasRelatorio: [],
    };
  },

  interpretarMatriz(matriz, contexto): LinhaParseada<DebitoImportRow>[] {
    const formato = contexto.formatoDetectado ?? FORMATO_IMPORTACAO_DEBITOS_V1;
    const { linhas } = interpretarPlanilhaDebitos(matriz, contexto.condominios, contexto.unidades, {
      formato,
      inconsistenciasArquivo: contexto.inconsistenciasRelatorio,
    });
    return linhas;
  },

  validarOrigem(origem) {
    if (!origemImportacaoValida(origem)) {
      return "Informe a origem dos dados (Superlógica, PDF ou Outra administradora).";
    }
    return null;
  },

  classificarContraBase(payload, contexto) {
    return classificarDebitoContraBase(payload, contexto.debitos, contexto.leitura);
  },

  arquivoJaImportado: importacaoConcluidaComHash,

  buscarImportacaoIdempotente(hash, leitura) {
    const item = leitura.efeitos.importacoes.find((registro) => {
      const metaObs = parseObservacaoImportacao(registro.observacaoInterna);
      return (
        registro.tipo === "debitos" && importacaoConcluidaOuParcial(registro.status) && metaObs.hashArquivo === hash
      );
    });
    if (!item) return undefined;
    const novos = Number.parseInt(item.quantidadeImportados, 10) || 0;
    const atualizados = Number.parseInt(item.quantidadeAtualizados, 10) || 0;
    if (novos + atualizados === 0) return undefined;
    return item;
  },

  persistirLinha(payload, situacao, contexto, meta) {
    if (situacao !== "novo" && situacao !== "atualizacao") return "ignorado";
    const resultado = aplicarRow(
      contexto.debitosMutaveis,
      contexto.debitos,
      payload,
      meta.origem,
      contexto.leitura,
      situacao,
    );
    contexto.debitosMutaveis = resultado.debitos;
    if (resultado.acao === "novo" || resultado.acao === "atualizacao") {
      contexto.unidadeIdsComDebitoImportado.add(payload.unidadeId);
    }
    if (resultado.acao === "novo" && resultado.debitoId) {
      contexto.debitoIdsNovos.add(resultado.debitoId);
    }
    if (resultado.acao === "atualizacao" && resultado.debitoId) {
      contexto.debitoIdsAtualizados.add(resultado.debitoId);
    }
    return resultado.acao;
  },

  montarEscopoPersistencia: escopoPersistenciaImportacaoDebitos,

  montarCadastrosGravacaoConfirmacao: montarGravacaoConfirmacaoDebitos,

  finalizarPersistencia(contexto) {
    const idsPromover = contexto.unidadeIdsComDebitoImportado;
    if (idsPromover.size > 0) {
      contexto.leitura.cadastros.unidades = contexto.leitura.cadastros.unidades.map((item) => {
        if (!idsPromover.has(item.id)) return item;
        const destino = situacaoDestinoAposDebitoEmAberto(item);
        if (!destino) return item;
        return { ...item, situacao: destino };
      });
    }
  },

  montarRegistroImportacao(input, leitura) {
    const rascunho = input.processoId
      ? leitura.efeitos.importacoes.find((item) => item.processoId === input.processoId)
      : undefined;
    const importacaoId = rascunho?.id ?? resolverIdRegistroImportacao(leitura, input.processoId);
    const metaRascunho = rascunho ? parseObservacaoImportacao(rascunho.observacaoInterna) : undefined;

    const situacao = resolverSituacaoFinalImportacao({
      contadores: input.contadores,
      importacaoParcial: input.importacaoParcial ?? false,
    });

    const campos = montarCamposHistoricoFinal({
      situacao,
      contadores: input.contadores,
      quantidadeRegistros: input.quantidadeRegistros,
      relatorio: input.relatorio,
      hashArquivo: input.hashArquivo,
      formato: metaRascunho?.formato ?? FORMATO_IMPORTACAO_DEBITOS_V1,
      aprovacao: input.aprovacao,
      processoId: input.processoId,
      iniciadoEm: rascunho?.iniciadoEm ?? input.iniciadoEm ?? metaRascunho?.iniciadoEm,
      usuarioIniciouId: rascunho?.usuarioId ?? input.userId,
      resultadoFinanceiro: input.resultadoFinanceiro ?? metaRascunho?.resultadoFinanceiro,
      resumoInconsistencias: input.resumoInconsistencias ?? metaRascunho?.resumoInconsistencias,
      dataBase: input.dataBase ?? metaRascunho?.dataBase,
    });

    return {
      id: importacaoId,
      processoId: input.processoId ?? rascunho?.processoId,
      origem: input.origem,
      tipo: "debitos",
      arquivo: input.arquivo,
      usuarioId: rascunho?.usuarioId ?? input.userId,
      iniciadoEm: rascunho?.iniciadoEm ?? metaRascunho?.iniciadoEm ?? campos.aprovadoEm ?? agoraIso(),
      ...campos,
    };
  },

  async antesDeInterpretar(matriz, meta) {
    const persistirNoBanco = meta.modo === "confirmacao";
    const resultado = await provisionarCadastrosImportacaoDebitos(matriz, meta.userId, meta.origem, meta.execucao, {
      persistirNoBanco,
      leitura: meta.leitura,
    });
    registrarProvisionamentoPendenteObservacao(resultado, persistirNoBanco);
    await atualizarCadastrosLeituraImportacaoDebitos(meta.leitura);
  },

  aplicarMetadadosLeitura(contexto, entrada) {
    const sessao = entrada.contextoSessao;
    if (sessao?.formatoDetectado) {
      contexto.formatoDetectado = sessao.formatoDetectado;
      contexto.inconsistenciasRelatorio = sessao.inconsistenciasRelatorio ?? [];
      contexto.dataBase = sessao.dataBase ?? entrada.metadadosRelatorio?.dataBase;
      return contexto;
    }
    if (entrada.metadadosRelatorio) {
      contexto.formatoDetectado = entrada.metadadosRelatorio.tipo;
      contexto.inconsistenciasRelatorio = [...entrada.metadadosRelatorio.inconsistencias];
      contexto.dataBase = entrada.metadadosRelatorio.dataBase ?? sessao?.dataBase;
    }
    return contexto;
  },

  inconsistenciasArquivo(contexto) {
    return contexto.inconsistenciasRelatorio ?? [];
  },

  formatoEfetivo(contexto) {
    return contexto.formatoDetectado;
  },

  dataBaseEfetivo(contexto) {
    return contexto.dataBase;
  },

  aposConferencia(linhas) {
    return enriquecerLinhasConferenciaDebitos(linhas);
  },

  assertAntesDePersistir(userId, linhas, input, contexto) {
    assertEscopoGravacaoImportacaoDebitos(
      userId,
      linhas,
      input.linhasIgnoradas,
      contexto.leitura.cadastros,
    );
  },

  registrarAuditoriaConfirmacao(importacao, contadores, userId, leitura, meta, aprovacao) {
    registrarAuditoriaLeitura(
      leitura,
      {
        entidade: "import",
        registroId: String(importacao.id),
        acao: "INSERT",
        dadosAnteriores: "",
        dadosNovos: JSON.stringify({
          tipo: "debitos",
          novos: contadores.novos,
          atualizados: contadores.atualizacoes,
          duplicados: contadores.duplicados,
          erros: contadores.erros,
          revisoes: contadores.revisoes,
          aprovacaoExplicita: aprovacao?.confirmacaoExplicita ?? false,
          aprovadoPorUsuarioId: aprovacao?.aprovadoPorUsuarioId ?? userId,
          aprovadoEm: aprovacao?.aprovadoEm ?? importacao.dataImportacao,
          hashArquivo: aprovacao?.hashArquivo,
          importacaoParcial: aprovacao?.importacaoParcial,
        }),
        camposAlterados: "tipo, arquivo, quantidades, aprovacao",
      },
      userId,
      meta,
    );
  },
};

import { agoraIso, nomeCondominio, type Responsavel, type Vinculo } from "@/data/catalogo";
import {
  alocarIdResponsavel,
  alocarIdVinculo,
  registrarAuditoriaLeitura,
  resolverIdRegistroImportacao,
} from "@/lib/importacao-centro/contexto-leitura-importacao";
import { serializarObservacaoImportacao } from "@/lib/importacoes/hash-arquivo";
import { telefoneSomenteDigitosParaGravacao } from "@/lib/importacao-centro/normalizacao-campos";
import { interpretarMatrizContatosUnidades } from "@/lib/importacoes/contatos-unidades/importar-matriz";
import { provisionarUnidadesImportacaoContatos } from "@/lib/importacoes/contatos-unidades/provisionar-unidades-contatos";
import type { ResponsavelVinculoImportPayload } from "@/shared/types/spreadsheet-import";
import type {
  AdaptadorImportacao,
  LinhaConferencia,
  LinhaParseada,
} from "@/lib/importacao-centro/types";
import {
  FORMATO_IMPORTACAO_CONTATOS_UNIDADES_V1,
  type ContextoImportacaoContatosUnidades,
} from "@/lib/importacao-centro/adaptadores/contatos-unidades-types";
import {
  documentoExibicaoPreviaContato,
  enriquecerLinhasConferenciaContatosUnidades,
} from "@/lib/importacao-centro/adaptadores/contatos-unidades-resumo";
import { resolverSituacaoFinalImportacao } from "@/lib/importacao-centro/situacao-importacao";

export { FORMATO_IMPORTACAO_CONTATOS_UNIDADES_V1, type ContextoImportacaoContatosUnidades } from "@/lib/importacao-centro/adaptadores/contatos-unidades-types";

function normalizarCpfCnpj(valor: string) {
  return valor.replace(/\D/g, "");
}

function normalizarNome(valor: string) {
  return valor.trim().toLocaleLowerCase("pt-BR");
}

function rotuloUnidadeImportacao(unidade: { identificacao: string; bloco: string }): string {
  const identificacao = unidade.identificacao.trim();
  const bloco = (unidade.bloco ?? "").trim();
  if (bloco && identificacao) {
    const idNorm = identificacao.toLocaleLowerCase("pt-BR");
    const blocoNorm = bloco.toLocaleLowerCase("pt-BR");
    if (!idNorm.startsWith(`${blocoNorm}-`) && !idNorm.startsWith(`${blocoNorm} `)) {
      return `${bloco} ${identificacao}`;
    }
  }
  return identificacao || bloco || "—";
}

function telefoneContatoImportacao(telefoneBruto: string | undefined): string {
  return telefoneSomenteDigitosParaGravacao(telefoneBruto);
}

/** Importação de contatos: só `telefone` (dígitos). `whatsapp` no cadastro fica vazio e não é alterado na mescla. */
function responsavelContatoImportacaoParaGravacao(
  responsavel: Omit<Responsavel, "id">,
): Omit<Responsavel, "id"> {
  return {
    ...responsavel,
    telefone: telefoneContatoImportacao(responsavel.telefone),
    whatsapp: "",
  };
}

function mesclarResponsavel(existente: Responsavel, atualizado: Responsavel): Responsavel {
  const cpfAtual = existente.cpfCnpj.trim();
  const cpfNovo = atualizado.cpfCnpj.trim();
  const podeSubstituirCpf =
    cpfNovo && !cpfNovo.startsWith("IMPORT-CONT-") && (cpfAtual.startsWith("IMPORT") || !cpfAtual);
  const telefone = telefoneContatoImportacao(atualizado.telefone || existente.telefone);
  return {
    ...existente,
    nome: atualizado.nome.trim() || existente.nome,
    cpfCnpj: podeSubstituirCpf ? cpfNovo : existente.cpfCnpj,
    telefone: telefone || existente.telefone,
    email: atualizado.email || existente.email,
    endereco: atualizado.endereco || existente.endereco,
  };
}

function dadosIguais(a: Responsavel, b: Responsavel): boolean {
  return (
    normalizarNome(a.nome) === normalizarNome(b.nome) &&
    normalizarCpfCnpj(a.cpfCnpj) === normalizarCpfCnpj(b.cpfCnpj) &&
    (a.telefone || "") === (b.telefone || "") &&
    (a.email || "") === (b.email || "") &&
    (a.endereco || "") === (b.endereco || "")
  );
}

function classificarContato(
  payload: ResponsavelVinculoImportPayload,
  contexto: ContextoImportacaoContatosUnidades,
): Pick<LinhaConferencia<ResponsavelVinculoImportPayload>, "situacao" | "mensagem" | "resumo" | "conflito"> {
  const unidade = contexto.unidades.find((item) => item.id === payload.unidadeId);
  const doc = normalizarCpfCnpj(payload.responsavel.cpfCnpj);
  let responsavelId = contexto.responsaveis.find((item) => {
    const docItem = normalizarCpfCnpj(item.cpfCnpj);
    if (doc && docItem && doc === docItem) return true;
    return false;
  })?.id;

  if (responsavelId === undefined) {
    const vinculosUnidade = contexto.vinculos.filter((v) => v.unidadeId === payload.unidadeId);
    for (const vinculo of vinculosUnidade) {
      const resp = contexto.responsaveis.find((r) => r.id === vinculo.responsavelId);
      if (resp && normalizarNome(resp.nome) === normalizarNome(payload.responsavel.nome)) {
        responsavelId = resp.id;
        break;
      }
    }
  }

  const resumo = {
    condominio: unidade ? nomeCondominio(unidade.condominioId) : "—",
    unidade: unidade ? rotuloUnidadeImportacao(unidade) : "—",
    responsavel: payload.responsavel.nome,
    documento: documentoExibicaoPreviaContato(payload.responsavel.cpfCnpj),
    tipo: payload.tipoRelatorio?.trim() || payload.tipoVinculo,
    tipoVinculo: payload.tipoVinculo,
    telefone: payload.responsavel.telefone || "—",
    email: payload.responsavel.email || "—",
  };

  if (responsavelId === undefined) {
    return { situacao: "novo", resumo };
  }

  const existente = contexto.responsaveis.find((r) => r.id === responsavelId)!;
  const mesclado = mesclarResponsavel(existente, payload.responsavel);
  const vinculoExistente = contexto.vinculos.find(
    (item) =>
      item.unidadeId === payload.unidadeId &&
      item.responsavelId === responsavelId &&
      item.tipoVinculo === payload.tipoVinculo,
  );

  if (vinculoExistente && dadosIguais(existente, mesclado)) {
    return {
      situacao: "duplicado",
      mensagem: "Contato já cadastrado com os mesmos dados.",
      resumo,
    };
  }

  if (vinculoExistente || !dadosIguais(existente, mesclado)) {
    return {
      situacao: "atualizacao",
      mensagem: vinculoExistente ? "Atualizar dados do responsável." : "Incluir vínculo e atualizar contato.",
      resumo,
    };
  }

  return { situacao: "novo", resumo };
}

export const adaptadorImportacaoContatosUnidades: AdaptadorImportacao<
  ResponsavelVinculoImportPayload,
  ContextoImportacaoContatosUnidades
> = {
  modulo: "contatos-unidades",
  tipoImportacao: "contatos-unidades",
  formato: FORMATO_IMPORTACAO_CONTATOS_UNIDADES_V1,
  politicaAprovacao: { permitirImportacaoParcial: true, suportaTotalFinanceiro: false },

  prepararContexto(_userId, leitura) {
    const cadastros = leitura.cadastros;
    // Resolução após provisionamento: catálogo completo. A carteira do atendente não inclui
    // unidades criadas nesta importação — filtrar só pelo escopo gerava
    // "Unidade não encontrada no condomínio informado." mesmo com cadastro auxiliar já gravado.
    const condominios = cadastros.condominios.map((item) => ({
      id: item.id,
      nome: item.nome,
    }));
    const unidades = cadastros.unidades.map((item) => ({
      id: item.id,
      condominioId: item.condominioId,
      identificacao: item.identificacao,
      bloco: item.bloco ?? "",
    }));
    const responsaveis = [...cadastros.responsaveis];
    const vinculos = [...cadastros.vinculos];
    return {
      leitura,
      condominios,
      unidades,
      responsaveis,
      vinculos,
      responsaveisMutaveis: [...responsaveis],
      vinculosMutaveis: [...vinculos],
      responsavelIdsNovos: new Set<number>(),
      responsavelIdsAlterados: new Set<number>(),
      vinculoIdsNovos: new Set<number>(),
    };
  },

  async antesDeInterpretar(matriz, meta) {
    await provisionarUnidadesImportacaoContatos(matriz, meta.userId, meta.execucao, {
      leitura: meta.leitura,
      persistirNoBanco: meta.modo === "confirmacao",
      origem: meta.origem,
    });
  },

  interpretarMatriz(matriz, contexto): LinhaParseada<ResponsavelVinculoImportPayload>[] {
    const { linhas } = interpretarMatrizContatosUnidades(matriz, contexto.condominios, contexto.unidades);
    return linhas;
  },

  validarOrigem(origem) {
    if (!origem.trim()) {
      return "Informe a origem do arquivo (ex.: exportação da carteira).";
    }
    return null;
  },

  classificarContraBase(payload, contexto) {
    return classificarContato(payload, contexto);
  },

  aposConferencia(linhas) {
    return enriquecerLinhasConferenciaContatosUnidades(linhas);
  },

  arquivoJaImportado(_hash, _leitura) {
    return false;
  },

  buscarImportacaoIdempotente(_hash, _leitura) {
    return undefined;
  },

  persistirLinha(payload, situacao, contexto) {
    if (situacao !== "novo" && situacao !== "atualizacao") return "ignorado";

    const doc = normalizarCpfCnpj(payload.responsavel.cpfCnpj);
    let responsavelId = contexto.responsaveisMutaveis.find((item) => {
      const docItem = normalizarCpfCnpj(item.cpfCnpj);
      return doc && docItem && doc === docItem;
    })?.id;

    if (responsavelId === undefined) {
      const vinculosUnidade = contexto.vinculosMutaveis.filter((v) => v.unidadeId === payload.unidadeId);
      for (const vinculo of vinculosUnidade) {
        const resp = contexto.responsaveisMutaveis.find((r) => r.id === vinculo.responsavelId);
        if (resp && normalizarNome(resp.nome) === normalizarNome(payload.responsavel.nome)) {
          responsavelId = resp.id;
          break;
        }
      }
    }

    let novoResponsavel = false;
    if (responsavelId === undefined) {
      const nextId = alocarIdResponsavel(contexto.leitura);
      const novo: Responsavel = { id: nextId, ...responsavelContatoImportacaoParaGravacao(payload.responsavel) };
      contexto.responsaveisMutaveis = [...contexto.responsaveisMutaveis, novo];
      contexto.responsaveis.push(novo);
      contexto.responsavelIdsNovos.add(nextId);
      responsavelId = nextId;
      novoResponsavel = true;
    } else {
      const indice = contexto.responsaveisMutaveis.findIndex((item) => item.id === responsavelId);
      if (indice >= 0) {
        const mesclado = mesclarResponsavel(contexto.responsaveisMutaveis[indice]!, payload.responsavel);
        contexto.responsaveisMutaveis = contexto.responsaveisMutaveis.map((item, idx) =>
          idx === indice ? mesclado : item,
        );
        contexto.responsaveis = contexto.responsaveis.map((item) =>
          item.id === responsavelId ? mesclado : item,
        );
        if (!novoResponsavel) {
          contexto.responsavelIdsAlterados.add(responsavelId);
        }
      }
    }

    if (payload.principal) {
      contexto.vinculosMutaveis = contexto.vinculosMutaveis.map((item) =>
        item.unidadeId === payload.unidadeId ? { ...item, principal: false } : item,
      );
      contexto.vinculos = contexto.vinculos.map((item) =>
        item.unidadeId === payload.unidadeId ? { ...item, principal: false } : item,
      );
    }

    const vinculoExistente = contexto.vinculosMutaveis.find(
      (item) =>
        item.unidadeId === payload.unidadeId &&
        item.responsavelId === responsavelId &&
        item.tipoVinculo === payload.tipoVinculo,
    );
    if (!vinculoExistente) {
      const nextVinculoId = alocarIdVinculo(contexto.leitura);
      const vinculo: Vinculo = {
        id: nextVinculoId,
        unidadeId: payload.unidadeId,
        responsavelId: responsavelId!,
        tipoVinculo: payload.tipoVinculo,
        principal: payload.principal,
        observacoes: "",
      };
      contexto.vinculosMutaveis = [...contexto.vinculosMutaveis, vinculo];
      contexto.vinculos.push(vinculo);
      contexto.vinculoIdsNovos.add(nextVinculoId);
    }

    return novoResponsavel ? "novo" : "atualizacao";
  },

  finalizarPersistencia() {},

  montarEscopoPersistencia(contexto, importacao) {
    const respIds = new Set([...contexto.responsavelIdsNovos, ...contexto.responsavelIdsAlterados]);
    return {
      responsavelIds: [...respIds],
      vinculoIds: [...contexto.vinculoIdsNovos],
      importacaoIds: [importacao.id],
    };
  },

  montarCadastrosGravacaoConfirmacao(contexto, importacao, { auditoriaNovos, atribuicoesNovos }) {
    const respIds = new Set([...contexto.responsavelIdsNovos, ...contexto.responsavelIdsAlterados]);
    const vincIds = contexto.vinculoIdsNovos;
    return {
      responsaveis: contexto.responsaveisMutaveis.filter((item) => respIds.has(item.id)),
      vinculos: contexto.vinculosMutaveis.filter((item) => vincIds.has(item.id)),
      importacoes: [importacao],
      auditoria: auditoriaNovos,
      atribuicoesCobranca: atribuicoesNovos,
    };
  },

  montarRegistroImportacao(input, leitura) {
    const importacaoId = resolverIdRegistroImportacao(leitura, input.processoId);
    const observacaoInterna = serializarObservacaoImportacao({
      hashArquivo: input.hashArquivo,
      formato: FORMATO_IMPORTACAO_CONTATOS_UNIDADES_V1,
      relatorio: input.relatorio,
    });

    const status = resolverSituacaoFinalImportacao({
      contadores: input.contadores,
      importacaoParcial: input.importacaoParcial ?? false,
    });

    return {
      id: importacaoId,
      origem: input.origem,
      tipo: "contatos-unidades",
      arquivo: input.arquivo,
      status,
      quantidadeRegistros: String(input.quantidadeRegistros),
      quantidadeImportados: String(input.contadores.novos + input.contadores.atualizacoes),
      quantidadeAtualizados: String(input.contadores.atualizacoes),
      quantidadeErros: String(input.contadores.erros + input.contadores.duplicados),
      observacaoInterna,
      usuarioId: input.userId,
      dataImportacao: agoraIso(),
    };
  },

  registrarAuditoriaConfirmacao(importacao, contadores, userId, leitura, meta?, aprovacao?) {
    registrarAuditoriaLeitura(
      leitura,
      {
        entidade: "import",
        registroId: String(importacao.id),
        acao: "INSERT",
        dadosAnteriores: "",
        dadosNovos: JSON.stringify({
          tipo: "contatos-unidades",
          novos: contadores.novos,
          atualizados: contadores.atualizacoes,
          duplicados: contadores.duplicados,
          erros: contadores.erros,
          aprovacaoExplicita: aprovacao?.confirmacaoExplicita ?? false,
          aprovadoPorUsuarioId: aprovacao?.aprovadoPorUsuarioId ?? userId,
          aprovadoEm: aprovacao?.aprovadoEm ?? importacao.dataImportacao,
        }),
        camposAlterados: "tipo, arquivo, quantidades, aprovacao",
      },
      userId,
      meta,
    );
  },
};
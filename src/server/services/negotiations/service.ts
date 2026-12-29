import {
  agoraIso,
  condominioVinculadoAoAdvogado,
  debitoEmAbertoOperacional,
  statusPropostaNegociacao,
  type Cadastros,
  type PropostaNegociacao,
} from "@/data/catalogo";
import { emptyAgreementPipelineFields } from "@/shared/lib/agreement-pipeline";
import {
  mensagemBloqueioNovaProposta,
  propostaBloqueandoNovaNaUnidade,
} from "@/shared/lib/proposta-helpers";
import { emitirNotificacaoEtapaAcordoPendente } from "@/lib/notificacoes/agreement-pipeline-alerts";
import { emitirNotificacaoPropostaAtualizada } from "@/lib/notificacoes/negotiation-proposal-alerts";
import { loadCadastrosForScope } from "@/lib/db/cadastros-scope";
import { writeAuditLog } from "@/lib/db/repositories/audit-repository";
import { findDebtById } from "@/lib/db/repositories/debt-repository";
import {
  createNegotiationProposal,
  findNegotiationProposalById,
  listNegotiationProposals,
  updateNegotiationProposal,
} from "@/lib/db/repositories/negotiation-repository";
import { invalidateServiceContextCache, openAssignmentForUnit, requireUnitInScope } from "@/lib/db/service-context";
import { assumirCarteiraCobrancaSeSemResponsavel } from "@/lib/atendimentos/wallet";
import { temPermissao } from "@/lib/permissions/check";
import type { PermissoesCargo } from "@/lib/permissions/modulos";
import {
  acaoNegociacoesParaStatusProposta,
  mensagemSemPermissaoDecisaoProposta,
} from "@/lib/negociacoes/helpers";
import { resolverPermissoesUsuario } from "@/lib/permissions/access";
import {
  calcularTotaisDebitos,
  carregarRegraAdvogadoResponsavel,
  validarAlcadaNegociacao,
} from "@/lib/negociacoes/alcada";
import { montarDetalheProposta, type PropostaNegociacaoDetalhe } from "@/lib/negociacoes/detalhe";
import { limparCacheMinutaProposta } from "@/lib/minutas/service";
import { tentarCriarEnvelopeMinutaClicksignAutomatico } from "@/lib/integracao-clicksign/servico";
import { unidadeIdsEscopoListagemNegociacoes } from "@/lib/negociacoes/escopo-atendente-autor";
import {
  CronogramaAcordoError,
  gerarCronogramaParcelasPadrao,
  primeiroVencimentoPadraoAcordo,
  recalcularValoresParcelasAtivas,
} from "@/lib/negociacoes/gerar-cronograma";
import { centavosMonetarios, valorLiquidoParaParcelamento } from "@/lib/negociacoes/parcelamento";
import { findUnitById } from "@/lib/db/repositories/unit-repository";
import { encerrarCarteiraVigente } from "@/lib/atendimentos/wallet";
import { restaurarCarteiraAposRecusaNegociacao } from "@/lib/atendimentos/wallet";
import { formalizarFinanceiroNegociacao } from "@/lib/debitos/negotiation-financial-sync";
import { reavaliarQuitacaoESituacaoUnidade } from "@/lib/debitos/settlement-sync";
export { parsePropostaNegociacaoId } from "@/lib/api/parse-proposta-id";

export class PropostaNegociacaoServiceError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly detalhes?: string[],
  ) {
    super(message);
  }
}

export type PropostaNegociacaoInput = {
  condominioId: number;
  unidadeId: number;
  valorProposto: string;
  valorEntrada?: string;
  observacoes?: string;
  debitoIds: number[];
  quantidadeParcelas?: number | null;
};

export type PropostaNegociacaoStatusInput = {
  status: string;
  termosAprovados?: string;
  /** Ao aceitar: gera cronograma quando informado com quantidadeParcelas da proposta. */
  primeiroVencimento?: string;
};

export type PropostaNegociacaoConteudoInput = {
  valorProposto: string;
  valorEntrada?: string;
  observacoes?: string;
  debitoIds: number[];
  quantidadeParcelas?: number | null;
  termosAprovados?: string;
};

export type PropostaNegociacaoFiltros = {
  unidadeId?: number;
  condominioId?: number;
  status?: string;
};

async function permissoesUsuario(userId: number) {
  return resolverPermissoesUsuario(userId);
}

async function usuarioAdministradora(userId: number) {
  const perm = await permissoesUsuario(userId);
  return temPermissao(perm, "usuarios", "criar");
}

type PropostaVisibilidadeContexto = {
  administradora: boolean;
  perm: PermissoesCargo;
  cadastros: Cadastros;
  atendentePorUnidade: Map<number, number>;
};

async function carregarContextoVisibilidadeProposta(userId: number): Promise<PropostaVisibilidadeContexto> {
  const [cadastros, perm] = await Promise.all([loadCadastrosForScope(), permissoesUsuario(userId)]);
  const atendentePorUnidade = new Map<number, number>();
  for (const item of cadastros.atribuicoesCobranca) {
    if (!item.encerradoEm) {
      atendentePorUnidade.set(item.unidadeId, item.atendenteId);
    }
  }
  return {
    administradora: temPermissao(perm, "usuarios", "criar"),
    perm,
    cadastros,
    atendentePorUnidade,
  };
}

function propostaVisivelComContexto(
  userId: number,
  proposta: PropostaNegociacao,
  ctx: PropostaVisibilidadeContexto,
): boolean {
  if (ctx.administradora) return true;

  const usuario = ctx.cadastros.usuarios.find((item) => item.id === userId);

  if (proposta.advogadoResponsavelId === userId) return true;
  if (temPermissao(ctx.perm, "negociacoes", "ler") && usuario) {
    const condominio = ctx.cadastros.condominios.find((item) => item.id === proposta.condominioId);
    if (
      condominio &&
      condominioVinculadoAoAdvogado(ctx.cadastros, condominio, usuario.nome, {
        encaminhamentos: ctx.cadastros.encaminhamentosJuridicos,
      })
    ) {
      return true;
    }
  }

  if (temPermissao(ctx.perm, "atendimentos", "ler")) {
    if (proposta.usuarioId === userId) return true;
    if (ctx.atendentePorUnidade.get(proposta.unidadeId) === userId) return true;
  }

  return false;
}

async function assertUnidadeNoEscopo(userId: number, unidadeId: number, condominioId: number) {
  try {
    return await requireUnitInScope(userId, unidadeId, condominioId);
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "UNIT_NOT_FOUND") {
      throw new PropostaNegociacaoServiceError("Unidade não encontrada.", 404);
    }
    if (code === "UNIT_CONDO_MISMATCH") {
      throw new PropostaNegociacaoServiceError("A unidade não pertence ao condomínio selecionado.", 400);
    }
    if (code === "UNIT_OUT_OF_SCOPE") {
      throw new PropostaNegociacaoServiceError("Unidade fora do seu escopo de acesso.", 403);
    }
    if (code === "CONDO_OUT_OF_SCOPE") {
      throw new PropostaNegociacaoServiceError("Condomínio fora do seu escopo de acesso.", 403);
    }
    throw error;
  }
}

export async function assertCarteiraParaRegistrar(userId: number, unidadeId: number) {
  if (await usuarioAdministradora(userId)) return;
  const perm = await permissoesUsuario(userId);
  if (temPermissao(perm, "negociacoes", "editar") && !temPermissao(perm, "atendimentos", "criar")) {
    return;
  }
  const vigente = await openAssignmentForUnit(unidadeId);
  if (vigente && vigente.atendenteId !== userId) {
    throw new PropostaNegociacaoServiceError(
      "Esta cobrança não está na sua carteira. Peça redistribuição à administradora.",
      403,
    );
  }
}

async function propostaVisivelParaUsuario(userId: number, proposta: PropostaNegociacao): Promise<boolean> {
  const ctx = await carregarContextoVisibilidadeProposta(userId);
  return propostaVisivelComContexto(userId, proposta, ctx);
}

async function assertUnidadeLeituraProposta(userId: number, proposta: PropostaNegociacao) {
  if (proposta.usuarioId === userId) {
    const unidade = await findUnitById(proposta.unidadeId);
    if (!unidade) {
      throw new PropostaNegociacaoServiceError("Unidade não encontrada.", 404);
    }
    if (unidade.condominioId !== proposta.condominioId) {
      throw new PropostaNegociacaoServiceError("A unidade não pertence ao condomínio da proposta.", 400);
    }
    return;
  }
  await assertUnidadeNoEscopo(userId, proposta.unidadeId, proposta.condominioId);
}

export async function assertLeituraProposta(userId: number, proposta: PropostaNegociacao) {
  await assertUnidadeLeituraProposta(userId, proposta);
  if (!(await propostaVisivelParaUsuario(userId, proposta))) {
    throw new PropostaNegociacaoServiceError("Proposta fora do seu escopo de acesso.", 403);
  }
}

function parseValorMonetarioBrOuApi(raw: string): number {
  const limpo = raw.trim().replace(/\s/g, "");
  if (!limpo) return Number.NaN;
  const normalizado = limpo.includes(",")
    ? limpo.replace(/\./g, "").replace(",", ".")
    : limpo;
  return Number(normalizado);
}

function normalizarValorMonetario(raw: string): string {
  const numero = parseValorMonetarioBrOuApi(raw);
  if (!Number.isFinite(numero) || numero <= 0) {
    throw new PropostaNegociacaoServiceError(
      raw.trim() ? "Valor proposto inválido." : "Informe o valor proposto.",
      400,
    );
  }
  return numero.toFixed(2);
}

function normalizarValorEntrada(raw: string | undefined): string {
  if (!raw?.trim()) return "0.00";
  const numero = parseValorMonetarioBrOuApi(raw);
  if (!Number.isFinite(numero) || numero < 0) {
    throw new PropostaNegociacaoServiceError("Valor de entrada inválido.", 400);
  }
  return numero.toFixed(2);
}

function normalizarQuantidadeParcelas(raw: number | null | undefined): number | null {
  if (raw == null || raw === undefined) return null;
  const numero = Number(raw);
  if (!Number.isFinite(numero) || numero < 1) {
    throw new PropostaNegociacaoServiceError("Quantidade de parcelas inválida.", 400);
  }
  return Math.floor(numero);
}

async function validarDebitos(unidadeId: number, debitoIds: number[]) {
  if (!Array.isArray(debitoIds) || debitoIds.length === 0) {
    throw new PropostaNegociacaoServiceError("Selecione ao menos um débito vinculado à proposta.", 400);
  }
  const idsInformados = [...new Set(debitoIds.filter((id) => Number.isFinite(id) && id > 0))];
  if (idsInformados.length === 0) {
    throw new PropostaNegociacaoServiceError("Débitos inválidos.", 400);
  }
  const debitos = [];
  const idsUnicos: number[] = [];
  for (const id of idsInformados) {
    const debito = await findDebtById(id);
    // Débito removido (import/limpeza): ignora e segue com os que ainda existem.
    if (!debito) continue;
    if (debito.unidadeId !== unidadeId) {
      throw new PropostaNegociacaoServiceError("Todos os débitos devem pertencer à mesma unidade.", 400);
    }
    if (!debitoEmAbertoOperacional(debito)) {
      throw new PropostaNegociacaoServiceError(
        `O débito "${debito.descricao || id}" não está elegível para negociação (prescrito ou quitado).`,
        400,
      );
    }
    debitos.push(debito);
    idsUnicos.push(id);
  }
  if (debitos.length === 0) {
    throw new PropostaNegociacaoServiceError(
      "Nenhum dos débitos vinculados existe mais. Selecione débitos válidos da unidade.",
      400,
    );
  }
  return { idsUnicos, debitos };
}

async function validarEntrada(input: PropostaNegociacaoInput, userId: number, pularAlcada: boolean) {
  if (!Number.isFinite(input.condominioId) || input.condominioId <= 0) {
    throw new PropostaNegociacaoServiceError("Selecione o condomínio.", 400);
  }
  if (!Number.isFinite(input.unidadeId) || input.unidadeId <= 0) {
    throw new PropostaNegociacaoServiceError("Selecione a unidade.", 400);
  }
  const valorProposto = normalizarValorMonetario(input.valorProposto);
  const valorEntrada = normalizarValorEntrada(input.valorEntrada);
  const quantidadeParcelas = normalizarQuantidadeParcelas(input.quantidadeParcelas);
  try {
    const liquido = valorLiquidoParaParcelamento(valorProposto, valorEntrada);
    if (quantidadeParcelas && centavosMonetarios(liquido) <= 0) {
      throw new PropostaNegociacaoServiceError(
        "Com essa entrada, não há saldo restante para distribuir nas parcelas.",
        400,
      );
    }
  } catch (error) {
    if (error instanceof PropostaNegociacaoServiceError) throw error;
    throw new PropostaNegociacaoServiceError(
      "A entrada deve ser menor ou igual ao valor negociado e deixar saldo para parcelar.",
      400,
    );
  }
  const { idsUnicos, debitos } = await validarDebitos(input.unidadeId, input.debitoIds);
  const totais = calcularTotaisDebitos(debitos);
  const { regra } = await carregarRegraAdvogadoResponsavel(input.condominioId);
  const alcada = validarAlcadaNegociacao(
    regra,
    { valorDividaAtualizada: totais.atualizado, valorProposto, quantidadeParcelas },
    { pularValidacao: pularAlcada },
  );
  if (!alcada.ok) {
    throw new PropostaNegociacaoServiceError(alcada.mensagens[0] ?? "Condições fora da alçada autorizada.", 400, alcada.mensagens);
  }
  return {
    valorProposto,
    valorEntrada,
    observacoes: (input.observacoes ?? "").trim(),
    debitoIds: idsUnicos,
    quantidadeParcelas,
    totais,
  };
}

const TRANSICOES_STATUS: Record<string, Set<string>> = {
  "Em análise": new Set(["Aceita", "Recusada", "Cancelada"]),
  Aceita: new Set(),
  Recusada: new Set(),
  Cancelada: new Set(),
};

function validarTransicaoStatus(anterior: string, proximo: string) {
  if (anterior === proximo) return;
  const permitidos = TRANSICOES_STATUS[anterior];
  if (!permitidos || !permitidos.has(proximo)) {
    throw new PropostaNegociacaoServiceError(
      `Não é possível alterar o status de "${anterior}" para "${proximo}".`,
      409,
    );
  }
}

export async function listarPropostasNegociacao(
  userId: number,
  filtros?: PropostaNegociacaoFiltros,
): Promise<PropostaNegociacao[]> {
  const [ctx, propostasNegociacao] = await Promise.all([
    carregarContextoVisibilidadeProposta(userId),
    listNegotiationProposals(),
  ]);
  const cadastrosComPropostas = { ...ctx.cadastros, propostasNegociacao };
  const idsUnidade = unidadeIdsEscopoListagemNegociacoes(cadastrosComPropostas, userId, ctx.perm);

  let lista = propostasNegociacao.filter(
    (item) => idsUnidade.has(item.unidadeId) && propostaVisivelComContexto(userId, item, ctx),
  );

  if (filtros?.unidadeId) {
    lista = lista.filter((item) => item.unidadeId === filtros.unidadeId);
  }
  if (filtros?.condominioId) {
    lista = lista.filter((item) => item.condominioId === filtros.condominioId);
  }
  if (filtros?.status && filtros.status !== "todos") {
    lista = lista.filter((item) => item.status === filtros.status);
  }
  return [...lista].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
}

export async function obterPropostaNegociacao(userId: number, id: number): Promise<PropostaNegociacao> {
  const proposta = await findNegotiationProposalById(id);
  if (!proposta) {
    throw new PropostaNegociacaoServiceError("Proposta não encontrada.", 404);
  }
  await assertLeituraProposta(userId, proposta);
  return proposta;
}

export async function obterPropostaNegociacaoDetalhe(userId: number, id: number): Promise<PropostaNegociacaoDetalhe> {
  const proposta = await obterPropostaNegociacao(userId, id);
  return montarDetalheProposta(proposta);
}

export async function criarPropostaNegociacao(
  userId: number,
  input: PropostaNegociacaoInput,
  meta?: { ip?: string; userAgent?: string },
): Promise<PropostaNegociacao> {
  const pularAlcada = await usuarioAdministradora(userId);
  const dados = await validarEntrada(input, userId, pularAlcada);
  await assertUnidadeNoEscopo(userId, input.unidadeId, input.condominioId);
  await assumirCarteiraCobrancaSeSemResponsavel(userId, input.unidadeId, meta);
  await assertCarteiraParaRegistrar(userId, input.unidadeId);

  const propostaAtiva = propostaBloqueandoNovaNaUnidade(
    await listNegotiationProposals(),
    input.unidadeId,
  );
  if (propostaAtiva) {
    throw new PropostaNegociacaoServiceError(mensagemBloqueioNovaProposta(propostaAtiva), 409);
  }

  const { advogadoId } = await carregarRegraAdvogadoResponsavel(input.condominioId);

  const criadoEm = agoraIso();
  const registro: Omit<PropostaNegociacao, "id"> = {
    condominioId: input.condominioId,
    unidadeId: input.unidadeId,
    usuarioId: userId,
    criadoEm: criadoEm,
    status: "Em análise",
    valorProposto: dados.valorProposto,
    valorEntrada: dados.valorEntrada,
    observacoes: dados.observacoes,
    debitoIds: dados.debitoIds,
    acordoConfirmadoEm: "",
    acordoConfirmadoPorId: null,
    termosAprovados: "",
    advogadoResponsavelId: advogadoId,
    valorDividaOriginal: dados.totais.original,
    valorDividaAtualizada: dados.totais.atualizado,
    quantidadeParcelas: dados.quantidadeParcelas,
    valoresDefinidosPorId: userId,
    valoresAprovadosPorId: null,
    filaNegociacaoEm: criadoEm,
    filaNegociacaoPorId: userId,
    assuncaoJuridicaEm: "",
    assuncaoJuridicaPorId: null,
    encaminhamentoJuridicoAssuncaoId: "",
    ...emptyAgreementPipelineFields(),
    minutaGoogleDocumentId: "",
    minutaGoogleDocumentEm: "",
    minutaClicksignEnvelopeId: "",
    minutaClicksignDocumentoId: "",
    minutaClicksignSignerDevedorId: "",
    minutaClicksignSignerEscritorioId: "",
    minutaClicksignLinkDevedor: "",
    minutaClicksignLinkEscritorio: "",
    minutaClicksignEnviadoEm: "",
  };

  const criada = await createNegotiationProposal(registro);
  invalidateServiceContextCache();
  await writeAuditLog({
    entity: "negotiation_proposal",
    recordId: String(criada.id),
    action: "INSERT",
    previousData: "",
    newData: JSON.stringify({
      unidadeId: criada.unidadeId,
      valorProposto: criada.valorProposto,
      status: criada.status,
      debitoIds: criada.debitoIds,
      quantidadeParcelas: criada.quantidadeParcelas,
      advogadoResponsavelId: criada.advogadoResponsavelId,
    }),
    changedFields: "unidade_id, valor_proposto, status, debito_ids, quantidade_parcelas, advogado_responsavel_id",
    userId,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });
  await reavaliarQuitacaoESituacaoUnidade(criada.unidadeId, {
    userId,
    observacao: "Proposta de negociação criada",
    ...meta,
  });
  await emitirNotificacaoEtapaAcordoPendente(criada).catch(() => undefined);
  return criada;
}

export async function atualizarConteudoPropostaNegociacao(
  userId: number,
  id: number,
  input: PropostaNegociacaoConteudoInput,
  meta?: { ip?: string; userAgent?: string },
): Promise<PropostaNegociacao> {
  const perm = await permissoesUsuario(userId);
  if (!temPermissao(perm, "negociacoes", "editar") && !temPermissao(perm, "atendimentos", "editar")) {
    throw new PropostaNegociacaoServiceError("Sem permissão para alterar a proposta.", 403);
  }

  const anterior = await findNegotiationProposalById(id);
  if (!anterior) {
    throw new PropostaNegociacaoServiceError("Proposta não encontrada.", 404);
  }
  await assertLeituraProposta(userId, anterior);

  if (anterior.status !== "Em análise" && anterior.status !== "Aceita") {
    throw new PropostaNegociacaoServiceError("Só é possível ajustar propostas em análise ou acordos ativos.", 409);
  }

  const pularAlcada = await usuarioAdministradora(userId);
  const entrada: PropostaNegociacaoInput = {
    condominioId: anterior.condominioId,
    unidadeId: anterior.unidadeId,
    valorProposto: input.valorProposto,
    valorEntrada: input.valorEntrada,
    observacoes: input.observacoes,
    debitoIds: input.debitoIds,
    quantidadeParcelas: input.quantidadeParcelas,
  };
  const dados = await validarEntrada(entrada, userId, pularAlcada);

  const termosAprovados =
    anterior.status === "Aceita"
      ? (input.termosAprovados ?? anterior.termosAprovados ?? "").trim()
      : anterior.termosAprovados;
  if (anterior.status === "Aceita" && !termosAprovados) {
    throw new PropostaNegociacaoServiceError("Informe os termos aprovados do acordo.", 400);
  }

  const atualizado: PropostaNegociacao = {
    ...anterior,
    valorProposto: dados.valorProposto,
    valorEntrada: dados.valorEntrada,
    observacoes: dados.observacoes,
    debitoIds: dados.debitoIds,
    quantidadeParcelas: dados.quantidadeParcelas,
    termosAprovados,
    valorDividaOriginal: dados.totais.original,
    valorDividaAtualizada: dados.totais.atualizado,
  };

  const salvo = await updateNegotiationProposal(atualizado);
  invalidateServiceContextCache();
  await limparCacheMinutaProposta(id);
  await writeAuditLog({
    entity: "negotiation_proposal",
    recordId: String(id),
    action: "UPDATE",
    previousData: JSON.stringify({
      valorProposto: anterior.valorProposto,
      valorEntrada: anterior.valorEntrada,
      observacoes: anterior.observacoes,
      debitoIds: anterior.debitoIds,
      quantidadeParcelas: anterior.quantidadeParcelas,
      termosAprovados: anterior.termosAprovados,
    }),
    newData: JSON.stringify({
      valorProposto: salvo.valorProposto,
      valorEntrada: salvo.valorEntrada,
      observacoes: salvo.observacoes,
      debitoIds: salvo.debitoIds,
      quantidadeParcelas: salvo.quantidadeParcelas,
      termosAprovados: salvo.termosAprovados,
    }),
    changedFields:
      "valor_proposto, valor_entrada, observacoes, debito_ids, quantidade_parcelas, termos_aprovados, valor_divida_original, valor_divida_atualizada",
    userId,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });

  if (salvo.status === "Aceita") {
    try {
      await recalcularValoresParcelasAtivas(userId, salvo, meta);
    } catch (error) {
      if (error instanceof CronogramaAcordoError) {
        throw new PropostaNegociacaoServiceError(error.message, error.status);
      }
      throw error;
    }
  }

  await emitirNotificacaoPropostaAtualizada(salvo, "conteudo").catch(() => undefined);

  return { ...salvo, minutaGoogleDocumentId: "", minutaGoogleDocumentEm: "" };
}

export async function atualizarStatusPropostaNegociacao(
  userId: number,
  id: number,
  input: PropostaNegociacaoStatusInput,
  meta?: { ip?: string; userAgent?: string },
): Promise<PropostaNegociacao> {
  const perm = await permissoesUsuario(userId);

  const anterior = await findNegotiationProposalById(id);
  if (!anterior) {
    throw new PropostaNegociacaoServiceError("Proposta não encontrada.", 404);
  }
  await assertLeituraProposta(userId, anterior);

  const status = input.status.trim();
  if (!statusPropostaNegociacao.includes(status as (typeof statusPropostaNegociacao)[number])) {
    throw new PropostaNegociacaoServiceError("Status da proposta inválido.", 400);
  }
  validarTransicaoStatus(anterior.status, status);

  const acaoDecisao = acaoNegociacoesParaStatusProposta(status);
  if (!acaoDecisao || !temPermissao(perm, "negociacoes", acaoDecisao)) {
    throw new PropostaNegociacaoServiceError(mensagemSemPermissaoDecisaoProposta(status), 403);
  }

  let termosAprovados = anterior.termosAprovados;
  let acordoConfirmadoEm = anterior.acordoConfirmadoEm;
  let acordoConfirmadoPorId = anterior.acordoConfirmadoPorId;
  let valoresAprovadosPorId = anterior.valoresAprovadosPorId;

  if (status === "Aceita") {
    termosAprovados = (input.termosAprovados ?? "").trim();
    if (!termosAprovados) {
      throw new PropostaNegociacaoServiceError(
        "Informe os termos aprovados do acordo ao confirmar a proposta.",
        400,
      );
    }
    acordoConfirmadoEm = agoraIso();
    acordoConfirmadoPorId = userId;
    valoresAprovadosPorId = userId;
  }

  const limparFilaNegociacao = status === "Recusada" || status === "Cancelada";

  const atualizado: PropostaNegociacao = {
    ...anterior,
    status,
    termosAprovados,
    acordoConfirmadoEm,
    acordoConfirmadoPorId,
    valoresAprovadosPorId,
    filaNegociacaoEm: limparFilaNegociacao ? "" : anterior.filaNegociacaoEm,
    filaNegociacaoPorId: limparFilaNegociacao ? null : anterior.filaNegociacaoPorId,
  };

  const salvo = await updateNegotiationProposal(atualizado);
  invalidateServiceContextCache();
  await writeAuditLog({
    entity: "negotiation_proposal",
    recordId: String(id),
    action: "UPDATE",
    previousData: JSON.stringify({ status: anterior.status }),
    newData: JSON.stringify({
      status: salvo.status,
      termosAprovados: salvo.termosAprovados,
      acordoConfirmadoEm: salvo.acordoConfirmadoEm,
      valoresAprovadosPorId: salvo.valoresAprovadosPorId,
    }),
    changedFields: "status, termos_aprovados, acordo_confirmado_em, valores_aprovados_por_id",
    userId,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });

  if (status === "Aceita" && salvo.quantidadeParcelas && salvo.quantidadeParcelas > 0) {
    const primeiroVencimento =
      (input.primeiroVencimento ?? "").trim() || primeiroVencimentoPadraoAcordo(salvo);
    try {
      await gerarCronogramaParcelasPadrao(userId, salvo, primeiroVencimento, meta);
    } catch {
      throw new PropostaNegociacaoServiceError(
        "Acordo confirmado, mas o cronograma automático de parcelas não pôde ser gerado.",
        500,
      );
    }
  }

  if (status === "Aceita" && salvo.quantidadeParcelas && salvo.quantidadeParcelas > 0) {
    try {
      await recalcularValoresParcelasAtivas(userId, salvo, meta);
    } catch (error) {
      if (error instanceof CronogramaAcordoError) {
        throw new PropostaNegociacaoServiceError(error.message, error.status);
      }
      throw error;
    }
  }

  if (status === "Aceita") {
    await formalizarFinanceiroNegociacao(salvo, { userId, ...meta });
    await encerrarCarteiraVigente(
      userId,
      salvo.unidadeId,
      `Acordo confirmado (proposta ${salvo.id})`,
      meta,
    );
  }

  if (status === "Recusada") {
    await restaurarCarteiraAposRecusaNegociacao(userId, anterior, meta);
  }

  await reavaliarQuitacaoESituacaoUnidade(salvo.unidadeId, {
    userId,
    observacao: `Status da proposta: ${salvo.status}`,
    ...meta,
  });

  if (status === "Aceita") {
    await emitirNotificacaoEtapaAcordoPendente(salvo).catch(() => undefined);
    const primeiroVencimentoAuto =
      (input.primeiroVencimento ?? "").trim() || primeiroVencimentoPadraoAcordo(salvo);
    void tentarCriarEnvelopeMinutaClicksignAutomatico(userId, salvo.id, {
      primeiroVencimento: primeiroVencimentoAuto,
    });
  } else if (status === "Recusada" || status === "Cancelada") {
    await emitirNotificacaoPropostaAtualizada(salvo, "status").catch(() => undefined);
  }

  invalidateServiceContextCache();
  return salvo;
}

export function requestMeta(request: Request) {
  return {
    ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "",
    userAgent: request.headers.get("user-agent") ?? "",
  };
}

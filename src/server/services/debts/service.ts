import {
  agoraIso,
  correspondeBuscaTexto,
  debitoEmAberto,
  debitoPrescrito,
  origensDebito,
  persistedDebtBalance,
  situacaoInadimplenciaDebito,
  situacoesInadimplencia,
  SITUACAO_INADIMPLENCIA_ATIVA,
  SITUACAO_INADIMPLENCIA_PRESCRITA,
  statusDebito,
  type Debito,
  type FonteValoresDebito,
} from "@/data/catalogo";
import { loadCadastrosForScope } from "@/lib/db/cadastros-scope";
import { writeAuditLog } from "@/lib/db/repositories/audit-repository";
import {
  condominioKeyFromIds,
  getCachedScopedDebts,
  setCachedScopedDebts,
} from "@/lib/db/repositories/debt-list-cache";
import {
  createDebt,
  deleteDebt,
  findDebtById,
  listDebtsByCondominium,
  listDebtsByCondominiumIds,
  listDebtsByUnit,
  updateDebt,
} from "@/lib/db/repositories/debt-repository";
import { listCondominiums } from "@/lib/db/repositories/condominium-repository";
import { listResponsibleParties } from "@/lib/db/repositories/responsible-party-repository";
import { findUnitById, listUnitLinks, listUnits, updateUnit } from "@/lib/db/repositories/unit-repository";
import { invalidateServiceContextCache, scopeCondominiumIds, scopeUnitIds } from "@/lib/db/service-context";
import { atendenteAutorPropostaAtivaNaUnidadeDb } from "@/lib/negociacoes/escopo-atendente-autor";
import {
  calcularIndicadoresInadimplencia,
  type DebitoIndicadores,
  type DebitoIndicadoresInput,
} from "@/lib/debitos/indicadores";
import { reavaliarQuitacaoAposGravarDebito } from "@/lib/debitos/settlement-sync";
import { SITUACAO_OPERACIONAL_EM_ABERTO } from "@/lib/debitos/operational-situation";
import {
  mapaNegociacaoFinanceiraPorDebito,
  type DebitoNegociacaoFinanceira,
} from "@/lib/debitos/negotiation-financial-sync";
import { listFormalizedProposalDebtLinksByCondominiumIds } from "@/lib/db/repositories/negotiation-proposal-debt-repository";
import { promoverUnidadeParaCobrancaSeDebitoEmAberto } from "@/lib/debitos/promover-unidade-cobranca";
import { temPermissao } from "@/lib/permissions/check";
import { resolverPermissoesUsuario } from "@/lib/permissions/access";

export class DebitoServiceError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly detalhes?: string[],
  ) {
    super(message);
  }
}

export type DebitoInput = {
  condominioId: number;
  unidadeId: number;
  referencia: string;
  descricao?: string;
  dataVencimento: string;
  valor?: string;
  valorOriginal?: string;
  multa?: string;
  juros?: string;
  correcao?: string;
  honorarios?: string;
  valorAtualizado?: string;
  status: string;
  dataPagamento?: string;
  valorPago?: string;
  origem?: string;
  identificadorExterno?: string;
  situacaoInadimplencia?: string;
  justificativaPrescricao?: string;
};

export type DebitoComNegociacao = Debito & {
  negociacaoFinanceira?: DebitoNegociacaoFinanceira;
};

export type DebitoFiltros = {
  condominioId?: number;
  unidadeId?: number;
  status?: string;
  origem?: string;
  busca?: string;
  vencimentoDe?: string;
  vencimentoAte?: string;
  situacaoInadimplencia?: string;
};

const DINHEIRO = /^\d+([.,]\d{1,2})?$/;

async function assertDebitoNoEscopo(userId: number, debito: Pick<Debito, "condominioId" | "unidadeId">) {
  const idsCondominio = await scopeCondominiumIds(userId);
  if (!idsCondominio.has(debito.condominioId)) {
    throw new DebitoServiceError("Condomínio fora do seu escopo de acesso.", 403);
  }
  const idsUnidade = await scopeUnitIds(userId);
  if (!idsUnidade.has(debito.unidadeId)) {
    if (await atendenteAutorPropostaAtivaNaUnidadeDb(userId, debito.unidadeId)) {
      return;
    }
    throw new DebitoServiceError("Unidade fora do seu escopo de acesso.", 403);
  }
}

async function assertUnidadeDoCondominio(condominioId: number, unidadeId: number) {
  const unidade = await findUnitById(unidadeId);
  if (!unidade) {
    throw new DebitoServiceError("Unidade não encontrada.", 404);
  }
  if (unidade.condominioId !== condominioId) {
    throw new DebitoServiceError("A unidade não pertence ao condomínio selecionado.", 400);
  }
  return unidade;
}

function canonMoeda(value: string | undefined): string {
  const raw = (value ?? "").trim();
  if (!raw) return "";
  return raw.replace(",", ".");
}

function validarMoedaOpcional(campo: string, valor: string | undefined, erros: Record<string, string>) {
  const raw = (valor ?? "").trim();
  if (raw && !DINHEIRO.test(raw)) {
    erros[campo] = "Informe um valor com até duas casas.";
  }
}

function aplicarCamposPrescricao(
  input: DebitoInput,
  anterior: Pick<
    Debito,
    "situacaoInadimplencia" | "usuarioPrescricaoId" | "prescritoEm" | "justificativaPrescricao"
  > | null,
  userId: number,
): Pick<Debito, "situacaoInadimplencia" | "usuarioPrescricaoId" | "prescritoEm" | "justificativaPrescricao"> {
  const situacaoInformada = situacaoInadimplenciaDebito({
    situacaoInadimplencia: input.situacaoInadimplencia ?? SITUACAO_INADIMPLENCIA_ATIVA,
  });
  if (!situacoesInadimplencia.includes(situacaoInformada)) {
    throw new DebitoServiceError("Situação da inadimplência inválida.", 400);
  }

  if (situacaoInformada === SITUACAO_INADIMPLENCIA_PRESCRITA) {
    const justificativa = (input.justificativaPrescricao ?? anterior?.justificativaPrescricao ?? "").trim();
    if (justificativa.length < 10) {
      throw new DebitoServiceError(
        "Informe a justificativa da prescrição com pelo menos 10 caracteres.",
        400,
      );
    }
    const prescritoAnterior = anterior ? debitoPrescrito(anterior) : false;
    return {
      situacaoInadimplencia: SITUACAO_INADIMPLENCIA_PRESCRITA,
      usuarioPrescricaoId: prescritoAnterior ? (anterior!.usuarioPrescricaoId ?? userId) : userId,
      prescritoEm: prescritoAnterior && anterior?.prescritoEm ? anterior.prescritoEm : agoraIso(),
      justificativaPrescricao: justificativa,
    };
  }

  return {
    situacaoInadimplencia: SITUACAO_INADIMPLENCIA_ATIVA,
    usuarioPrescricaoId: null,
    prescritoEm: "",
    justificativaPrescricao: "",
  };
}

async function validarEntrada(
  input: DebitoInput,
  meta?: { userId: number; anterior?: Debito | null },
): Promise<Omit<Debito, "id" | "atualizadoEm" | "fonteValores">> {
  const referencia = input.referencia.trim();
  const erros: Record<string, string> = {};
  if (!Number.isFinite(input.condominioId) || input.condominioId <= 0) {
    throw new DebitoServiceError("Selecione o condomínio.", 400);
  }
  if (!Number.isFinite(input.unidadeId) || input.unidadeId <= 0) {
    throw new DebitoServiceError("Selecione a unidade.", 400);
  }
  await assertUnidadeDoCondominio(input.condominioId, input.unidadeId);
  if (!referencia) {
    throw new DebitoServiceError("Informe a referência. Ex.: 09/2026.", 400);
  }
  if (!input.dataVencimento.trim()) {
    throw new DebitoServiceError("Informe o vencimento.", 400);
  }
  const status = input.status.trim();
  if (!status || !statusDebito.includes(status as (typeof statusDebito)[number])) {
    throw new DebitoServiceError("Situação do débito inválida.", 400);
  }

  validarMoedaOpcional("valor", input.valor, erros);
  validarMoedaOpcional("valorOriginal", input.valorOriginal, erros);
  validarMoedaOpcional("multa", input.multa, erros);
  validarMoedaOpcional("juros", input.juros, erros);
  validarMoedaOpcional("correcao", input.correcao, erros);
  validarMoedaOpcional("honorarios", input.honorarios, erros);
  validarMoedaOpcional("valorAtualizado", input.valorAtualizado, erros);
  validarMoedaOpcional("valorPago", input.valorPago, erros);
  if (Object.keys(erros).length > 0) {
    throw new DebitoServiceError("Valores monetários inválidos.", 400, Object.values(erros));
  }

  const quitado = status === "Pago";
  const dataPagamento = (input.dataPagamento ?? "").trim();
  const valorPagoCanon = canonMoeda(input.valorPago);
  if (quitado) {
    if (!dataPagamento) {
      throw new DebitoServiceError("Informe a data do pagamento.", 400);
    }
    if (!valorPagoCanon) {
      throw new DebitoServiceError("Informe o valor pago.", 400);
    }
  }

  const origem = (input.origem ?? "").trim();
  if (origem && !origensDebito.includes(origem as (typeof origensDebito)[number])) {
    throw new DebitoServiceError("Origem dos dados inválida.", 400);
  }

  const valor = canonMoeda(input.valor);
  const valorOriginal = canonMoeda(input.valorOriginal);
  const valorAtualizadoInformado = canonMoeda(input.valorAtualizado);
  const valorAtualizado = valorAtualizadoInformado || persistedDebtBalance({ valorAtualizado: "", valor, valorOriginal });

  const prescricao = meta?.userId
    ? aplicarCamposPrescricao(input, meta.anterior ?? null, meta.userId)
    : {
        situacaoInadimplencia: SITUACAO_INADIMPLENCIA_ATIVA,
        usuarioPrescricaoId: null,
        prescritoEm: "",
        justificativaPrescricao: "",
      };

  return {
    condominioId: input.condominioId,
    unidadeId: input.unidadeId,
    referencia,
    descricao: (input.descricao ?? "").trim(),
    dataVencimento: input.dataVencimento.trim(),
    valor,
    valorOriginal,
    multa: canonMoeda(input.multa),
    juros: canonMoeda(input.juros),
    correcao: canonMoeda(input.correcao),
    honorarios: canonMoeda(input.honorarios),
    valorAtualizado,
    status,
    dataPagamento: quitado ? dataPagamento : "",
    valorPago: quitado ? valorPagoCanon : "",
    origem,
    identificadorExterno: (input.identificadorExterno ?? "").trim(),
    ...prescricao,
  };
}

function serializarDebitoAuditoria(debito: Debito) {
  return JSON.stringify({
    referencia: debito.referencia,
    status: debito.status,
    valorAtualizado: debito.valorAtualizado,
    origem: debito.origem,
    fonteValores: debito.fonteValores,
    atualizadoEm: debito.atualizadoEm,
    situacaoInadimplencia: debito.situacaoInadimplencia,
    justificativaPrescricao: debito.justificativaPrescricao,
    prescritoEm: debito.prescritoEm,
    usuarioPrescricaoId: debito.usuarioPrescricaoId,
  });
}

async function debitosNoEscopoDoUsuario(userId: number, idsCondominio: Set<number>): Promise<Debito[]> {
  const key = condominioKeyFromIds(idsCondominio);
  const emCache = getCachedScopedDebts(userId, key);
  if (emCache) return emCache;
  const lista = await listDebtsByCondominiumIds([...idsCondominio]);
  if (lista.length > 0 || idsCondominio.size === 0) {
    setCachedScopedDebts(userId, key, lista);
  }
  return lista;
}

export async function listarDebitos(userId: number, filtros?: DebitoFiltros): Promise<DebitoComNegociacao[]> {
  const idsCondominio = await scopeCondominiumIds(userId);
  const condominioFiltro = filtros?.condominioId;
  let lista: Debito[];
  if (condominioFiltro && condominioFiltro > 0) {
    if (!idsCondominio.has(condominioFiltro)) {
      lista = [];
    } else {
      const emCache = getCachedScopedDebts(userId, condominioKeyFromIds(idsCondominio));
      lista = emCache
        ? emCache.filter((item) => item.condominioId === condominioFiltro)
        : await listDebtsByCondominium(condominioFiltro);
    }
  } else {
    lista = await debitosNoEscopoDoUsuario(userId, idsCondominio);
  }
  if (filtros?.unidadeId) {
    lista = lista.filter((item) => item.unidadeId === filtros.unidadeId);
  }
  if (filtros?.status && filtros.status !== "todos") {
    lista = lista.filter((item) => item.status === filtros.status);
  }
  if (filtros?.situacaoInadimplencia && filtros.situacaoInadimplencia !== "todas") {
    lista = lista.filter(
      (item) => situacaoInadimplenciaDebito(item) === filtros.situacaoInadimplencia,
    );
  }
  if (filtros?.origem && filtros.origem !== "todas") {
    lista = lista.filter((item) => item.origem === filtros.origem);
  }
  if (filtros?.vencimentoDe) {
    lista = lista.filter((item) => item.dataVencimento >= filtros.vencimentoDe!);
  }
  if (filtros?.vencimentoAte) {
    lista = lista.filter((item) => item.dataVencimento <= filtros.vencimentoAte!);
  }
  const termo = filtros?.busca?.trim();
  if (termo) {
    const [condominios, unidades, vinculos, responsaveis] = await Promise.all([
      listCondominiums(),
      listUnits(),
      listUnitLinks(),
      listResponsibleParties(),
    ]);
    const condoPorId = new Map(condominios.map((item) => [item.id, item.nome]));
    const unidadePorId = new Map(unidades.map((item) => [item.id, item]));
    const respPorId = new Map(responsaveis.map((item) => [item.id, item.nome]));
    const responsaveisPorUnidade = new Map<number, string[]>();
    for (const vinculo of vinculos) {
      const nome = respPorId.get(vinculo.responsavelId);
      if (!nome) continue;
      const atual = responsaveisPorUnidade.get(vinculo.unidadeId) ?? [];
      atual.push(nome);
      responsaveisPorUnidade.set(vinculo.unidadeId, atual);
    }
    lista = lista.filter((item) =>
      correspondeBuscaTexto(termo, {
        unidade: unidadePorId.get(item.unidadeId),
        condominio: condoPorId.get(item.condominioId),
        responsaveis: responsaveisPorUnidade.get(item.unidadeId),
        referencia: item.referencia,
        extras: [item.descricao, item.identificadorExterno, item.origem],
      }),
    );
  }

  const ordenada = [...lista].sort((a, b) => b.dataVencimento.localeCompare(a.dataVencimento) || a.id - b.id);
  const idsVinculosNegociacao =
    condominioFiltro && condominioFiltro > 0 && idsCondominio.has(condominioFiltro)
      ? [condominioFiltro]
      : [...idsCondominio];
  const vinculos = await listFormalizedProposalDebtLinksByCondominiumIds(idsVinculosNegociacao);
  const mapa = mapaNegociacaoFinanceiraPorDebito(vinculos);
  return ordenada.map((item) => ({
    ...item,
    negociacaoFinanceira: mapa.get(item.id),
  }));
}

export async function obterDebito(userId: number, debitoId: number): Promise<Debito> {
  const debito = await findDebtById(debitoId);
  if (!debito) {
    throw new DebitoServiceError("Débito não encontrado.", 404);
  }
  await assertDebitoNoEscopo(userId, debito);
  return debito;
}

export async function obterIndicadoresDebitos(
  userId: number,
  input: Omit<DebitoIndicadoresInput, "debitos"> & { filtros?: DebitoFiltros },
): Promise<DebitoIndicadores> {
  const cadastros = await loadCadastrosForScope();
  const debitos = await listarDebitos(userId, input.filtros);
  return calcularIndicadoresInadimplencia({
    debitos,
    dataBase: input.dataBase,
    limiteDias: input.limiteDias,
    unidadesCarteira: input.unidadesCarteira,
    catalog: cadastros,
    condominiosNoRecorte: input.condominiosNoRecorte,
  });
}

export async function criarDebito(
  userId: number,
  input: DebitoInput,
  meta?: { ip?: string; userAgent?: string },
): Promise<Debito> {
  const perm = await resolverPermissoesUsuario(userId);
  if (!temPermissao(perm, "debitos", "criar")) {
    throw new DebitoServiceError("Sem permissão para cadastrar débitos.", 403);
  }

  const dados = await validarEntrada(input, { userId, anterior: null });
  if (debitoPrescrito(dados) && !temPermissao(perm, "debitos", "editar")) {
    throw new DebitoServiceError("Sem permissão para classificar inadimplência prescrita.", 403);
  }
  await assertDebitoNoEscopo(userId, dados);

  const fonteValores: FonteValoresDebito = "manual";
  const registro = {
    ...dados,
    fonteValores,
    atualizadoEm: agoraIso(),
    situacaoOperacional: SITUACAO_OPERACIONAL_EM_ABERTO,
    situacaoOperacionalAlteradaEm: agoraIso(),
    usuarioSituacaoOperacionalId: userId,
  };

  const criado = await createDebt(registro);
  await writeAuditLog({
    entity: "debt",
    recordId: String(criado.id),
    action: "INSERT",
    previousData: "",
    newData: serializarDebitoAuditoria(criado),
    changedFields: "referencia, status, valor_atualizado, origem, fonte_valores",
    userId,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });
  await promoverUnidadeParaCobrancaSeDebitoEmAberto(criado.unidadeId, criado, meta);
  await reavaliarQuitacaoAposGravarDebito(criado, { userId, ...meta });
  return criado;
}

export async function atualizarDebito(
  userId: number,
  id: number,
  input: DebitoInput,
  meta?: { ip?: string; userAgent?: string },
): Promise<Debito> {
  const perm = await resolverPermissoesUsuario(userId);
  if (!temPermissao(perm, "debitos", "editar")) {
    throw new DebitoServiceError("Sem permissão para editar débitos.", 403);
  }

  const anterior = await findDebtById(id);
  if (!anterior) {
    throw new DebitoServiceError("Débito não encontrado.", 404);
  }
  await assertDebitoNoEscopo(userId, anterior);

  const dados = await validarEntrada(input, { userId, anterior });
  await assertDebitoNoEscopo(userId, dados);
  if (debitoPrescrito(dados) && !temPermissao(perm, "debitos", "editar")) {
    throw new DebitoServiceError("Sem permissão para classificar inadimplência prescrita.", 403);
  }

  const fonteValores: FonteValoresDebito = "manual";

  const atualizado: Debito = {
    ...anterior,
    ...dados,
    id,
    fonteValores,
    atualizadoEm: agoraIso(),
  };

  const salvo = await updateDebt(atualizado);
  await writeAuditLog({
    entity: "debt",
    recordId: String(id),
    action: "UPDATE",
    previousData: serializarDebitoAuditoria(anterior),
    newData: serializarDebitoAuditoria(salvo),
    changedFields: "referencia, status, valores, origem, fonte_valores, atualizado_em",
    userId,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });
  await promoverUnidadeParaCobrancaSeDebitoEmAberto(salvo.unidadeId, salvo, meta);
  await reavaliarQuitacaoAposGravarDebito(salvo, { userId, ...meta });
  return salvo;
}

export async function excluirDebito(userId: number, id: number, meta?: { ip?: string; userAgent?: string }) {
  const perm = await resolverPermissoesUsuario(userId);
  if (!temPermissao(perm, "debitos", "excluir")) {
    throw new DebitoServiceError("Sem permissão para excluir débitos.", 403);
  }

  const alvo = await findDebtById(id);
  if (!alvo) {
    throw new DebitoServiceError("Débito não encontrado.", 404);
  }
  await assertDebitoNoEscopo(userId, alvo);

  await deleteDebt(id);
  await writeAuditLog({
    entity: "debt",
    recordId: String(id),
    action: "DELETE",
    previousData: serializarDebitoAuditoria(alvo),
    newData: "",
    changedFields: "registro",
    userId,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });
}

export async function confirmarQuitacaoUnidade(
  userId: number,
  unidadeId: number,
  opcoes?: { forcar?: boolean },
  meta?: { ip?: string; userAgent?: string },
) {
  const perm = await resolverPermissoesUsuario(userId);
  if (!temPermissao(perm, "debitos", "editar") && !temPermissao(perm, "unidades", "editar")) {
    throw new DebitoServiceError("Sem permissão para confirmar quitação.", 403);
  }

  const unidade = await findUnitById(unidadeId);
  if (!unidade) {
    throw new DebitoServiceError("Unidade não encontrada.", 404);
  }
  const idsUnidade = await scopeUnitIds(userId);
  if (!idsUnidade.has(unidadeId)) {
    throw new DebitoServiceError("Unidade fora do seu escopo de acesso.", 403);
  }

  const abertos = (await listDebtsByUnit(unidadeId)).filter((item) => debitoEmAberto(item));
  if (abertos.length > 0 && !opcoes?.forcar) {
    throw new DebitoServiceError(
      "Ainda há débitos em aberto nesta unidade. Confirme a quitação mesmo assim ou regularize os débitos antes.",
      409,
    );
  }

  const anterior = { ...unidade };
  const atualizada = { ...unidade, situacao: "Quitada" as const };
  const salva = await updateUnit(atualizada);
  invalidateServiceContextCache();

  await writeAuditLog({
    entity: "unit",
    recordId: String(unidadeId),
    action: "UPDATE",
    previousData: JSON.stringify({ situacao: anterior.situacao }),
    newData: JSON.stringify({ situacao: salva.situacao, debitosAbertos: abertos.length }),
    changedFields: "situacao",
    userId,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });

  return { unidade: salva, debitosAbertos: abertos.length };
}

export function requestMeta(request: Request) {
  return {
    ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "",
    userAgent: request.headers.get("user-agent") ?? "",
  };
}

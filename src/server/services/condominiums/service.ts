import { escopoCondominios, opcoesAdvogadosResponsaveis, statusCondominio, type Condominio, type StatusCondominio } from "@/data/catalogo";
import {
  isYearMonth,
  mergeIssuedAmount,
  parseIssuedAmountInput,
} from "@/lib/condominios/issued-amounts";
import { parseDelinquencyTrackingDaysInput } from "@/lib/inadimplencia/delinquency-tracking";
import { loadCadastrosForScope } from "@/lib/db/cadastros-scope";
import { invalidateServiceContextCache, scopedCondominiums } from "@/lib/db/service-context";
import { writeAuditLog } from "@/lib/db/repositories/audit-repository";
import {
  condominiumExternalIdExists,
  condominiumHasOperationalHistory,
  createCondominium,
  deleteCondominium,
  findCondominiumById,
  listCondominiums,
  nextCondominiumId,
  updateCondominium,
} from "@/lib/db/repositories/condominium-repository";
import {
  cadastroCondominioTemEnderecoParcial,
  resolverBairroCondominioParaSalvar,
} from "@/lib/cep";

export type CondominioInput = Omit<Condominio, "id"> & { id?: number };

export type CriarCondominioOpcoes = {
  /** Cadastro automático na importação: campos opcionais ausentes viram vazio; advogados podem ficar em branco. */
  provisionamentoImportacao?: boolean;
};

function trimCampo(valor: string | null | undefined): string {
  return (valor ?? "").trim();
}

export class CondominioServiceError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function condominioNoEscopo(userId: number, condominioId: number) {
  const cadastros = await loadCadastrosForScope();
  const ids = new Set(escopoCondominios(cadastros, userId).map((item) => item.id));
  if (!ids.has(condominioId)) {
    throw new CondominioServiceError("Condomínio fora do seu escopo de acesso.", 403);
  }
}

async function validarAdvogados(nomes: string[]) {
  const cadastros = await loadCadastrosForScope();
  const permitidos = new Set(opcoesAdvogadosResponsaveis(cadastros));
  if (nomes.length === 0) {
    throw new CondominioServiceError("Selecione ao menos um advogado responsável.", 400);
  }
  for (const nome of nomes) {
    if (!permitidos.has(nome)) {
      throw new CondominioServiceError("Advogado responsável inválido.", 400);
    }
  }
}

async function validarEntrada(
  input: CondominioInput,
  editingId: number | null,
  opcoes?: CriarCondominioOpcoes,
): Promise<Omit<Condominio, "id">> {
  const nome = trimCampo(input.nome);
  if (!nome) {
    throw new CondominioServiceError("Informe o nome do condomínio.", 400);
  }
  const advogados = [...(input.advogados ?? [])];
  if (opcoes?.provisionamentoImportacao) {
    if (advogados.length > 0) {
      await validarAdvogados(advogados);
    }
  } else {
    await validarAdvogados(advogados);
  }

  const identificadorExterno = trimCampo(input.identificadorExterno);
  const cnpjCredor = trimCampo(input.cnpjCredor);
  if (cnpjCredor) {
    const digitos = cnpjCredor.replace(/\D/g, "");
    if (digitos.length !== 14) {
      throw new CondominioServiceError("Informe um CNPJ válido com 14 dígitos.", 400);
    }
  }

  if (identificadorExterno) {
    const duplicado = await condominiumExternalIdExists(identificadorExterno, editingId);
    if (duplicado) {
      throw new CondominioServiceError("Já existe um condomínio com este identificador.", 409);
    }
  }

  const status = input.status;
  if (!statusCondominio.includes(status as StatusCondominio)) {
    throw new CondominioServiceError("Situação do condomínio inválida.", 400);
  }

  const prazoParsed = parseDelinquencyTrackingDaysInput(input.delinquencyTrackingDays);
  if (!prazoParsed.ok) {
    throw new CondominioServiceError(prazoParsed.message, 400);
  }

  const cep = trimCampo(input.cep);
  const logradouro = trimCampo(input.logradouro);
  const cidade = trimCampo(input.cidade);
  let complemento = trimCampo(input.complemento);
  if (!opcoes?.provisionamentoImportacao && cadastroCondominioTemEnderecoParcial({ logradouro, cep, cidade })) {
    complemento = await resolverBairroCondominioParaSalvar(complemento, cep);
    if (!complemento) {
      throw new CondominioServiceError("Informe o bairro do condomínio.", 400);
    }
  }

  return {
    nome,
    identificadorExterno,
    cnpjCredor,
    status,
    advogados,
    administradora: trimCampo(input.administradora),
    cep,
    logradouro,
    numero: trimCampo(input.numero),
    complemento,
    cidade,
    estado: trimCampo(input.estado),
    observacao: trimCampo(input.observacao),
    delinquencyTrackingDays: prazoParsed.value,
    issuedAmountsByMonth: input.issuedAmountsByMonth ?? {},
  };
}

export async function listarCondominios(userId: number): Promise<Condominio[]> {
  return scopedCondominiums(userId);
}

export async function criarCondominio(
  userId: number,
  input: CondominioInput,
  meta?: { ip?: string; userAgent?: string },
  opcoes?: CriarCondominioOpcoes,
) {
  const dados = await validarEntrada(input, null, opcoes);
  let nextId = input.id;
  if (nextId !== undefined) {
    if (!Number.isFinite(nextId) || nextId <= 0) {
      throw new CondominioServiceError("Identificador do condomínio inválido.", 400);
    }
    const existe = await findCondominiumById(nextId);
    if (existe) {
      throw new CondominioServiceError("Já existe um condomínio com este identificador interno.", 409);
    }
  } else {
    nextId = await nextCondominiumId();
  }

  const condominio: Condominio = { id: nextId, ...dados };
  const criado = await createCondominium(condominio);
  invalidateServiceContextCache();
  await writeAuditLog({
    entity: "condominium",
    recordId: String(nextId),
    action: "INSERT",
    previousData: "",
    newData: criado.nome,
    changedFields: "nome, identificador_externo, advogados, endereco, delinquency_tracking_days, issued_amounts_json",
    userId,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });
  return criado;
}

export async function atualizarCondominio(
  userId: number,
  condominioId: number,
  input: CondominioInput,
  meta?: { ip?: string; userAgent?: string },
) {
  const atual = await findCondominiumById(condominioId);
  if (!atual) {
    throw new CondominioServiceError("Condomínio não encontrado.", 404);
  }
  await condominioNoEscopo(userId, condominioId);
  const dados = await validarEntrada(input, condominioId);
  const atualizado: Condominio = {
    id: condominioId,
    ...dados,
    issuedAmountsByMonth:
      input.issuedAmountsByMonth !== undefined ? dados.issuedAmountsByMonth : (atual.issuedAmountsByMonth ?? {}),
  };
  const salvo = await updateCondominium(atualizado);
  invalidateServiceContextCache();
  await writeAuditLog({
    entity: "condominium",
    recordId: String(condominioId),
    action: "UPDATE",
    previousData: atual.nome,
    newData: salvo.nome,
    changedFields: "nome, identificador_externo, advogados, endereco, status, delinquency_tracking_days, issued_amounts_json",
    userId,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });
  return salvo;
}

export async function alterarStatusCondominio(
  userId: number,
  condominioId: number,
  status: StatusCondominio,
  meta?: { ip?: string; userAgent?: string },
) {
  const atual = await findCondominiumById(condominioId);
  if (!atual) {
    throw new CondominioServiceError("Condomínio não encontrado.", 404);
  }
  await condominioNoEscopo(userId, condominioId);
  if (!statusCondominio.includes(status)) {
    throw new CondominioServiceError("Situação do condomínio inválida.", 400);
  }
  if (atual.status === status) return atual;

  const atualizado = { ...atual, status };
  const salvo = await updateCondominium(atualizado);
  invalidateServiceContextCache();
  await writeAuditLog({
    entity: "condominium",
    recordId: String(condominioId),
    action: "UPDATE",
    previousData: JSON.stringify({ status: atual.status }),
    newData: JSON.stringify({ status }),
    changedFields: "status",
    userId,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });
  return salvo;
}

export async function atualizarValorEmitidoCondominio(
  userId: number,
  condominioId: number,
  yearMonth: string,
  issuedAmountRaw: string,
  meta?: { ip?: string; userAgent?: string },
) {
  if (!isYearMonth(yearMonth)) {
    throw new CondominioServiceError("Informe o mês do valor emitido no formato AAAA-MM.", 400);
  }
  const parsed = parseIssuedAmountInput(issuedAmountRaw);
  if (!parsed.ok) {
    throw new CondominioServiceError(parsed.message, 400);
  }
  const atual = await findCondominiumById(condominioId);
  if (!atual) {
    throw new CondominioServiceError("Condomínio não encontrado.", 404);
  }
  await condominioNoEscopo(userId, condominioId);
  const issuedAmountsByMonth = mergeIssuedAmount(atual.issuedAmountsByMonth, yearMonth, parsed.value);
  const atualizado = { ...atual, issuedAmountsByMonth };
  const salvo = await updateCondominium(atualizado);
  invalidateServiceContextCache();
  await writeAuditLog({
    entity: "condominium",
    recordId: String(condominioId),
    action: "UPDATE",
    previousData: JSON.stringify({ issuedAmountsByMonth: atual.issuedAmountsByMonth ?? {} }),
    newData: JSON.stringify({ issuedAmountsByMonth }),
    changedFields: "issued_amounts_json",
    userId,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });
  return salvo;
}

export async function excluirCondominio(
  userId: number,
  condominioId: number,
  meta?: { ip?: string; userAgent?: string },
) {
  const atual = await findCondominiumById(condominioId);
  if (!atual) {
    throw new CondominioServiceError("Condomínio não encontrado.", 404);
  }
  await condominioNoEscopo(userId, condominioId);

  if (await condominiumHasOperationalHistory(condominioId)) {
    throw new CondominioServiceError(
      "Condomínio com unidades ou histórico de cobrança. Inative o condomínio em vez de excluir.",
      409,
    );
  }

  await deleteCondominium(condominioId);
  invalidateServiceContextCache();
  await writeAuditLog({
    entity: "condominium",
    recordId: String(condominioId),
    action: "DELETE",
    previousData: JSON.stringify(atual),
    newData: "",
    changedFields: "nome",
    userId,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });
}

/** Listagem interna sem filtro de escopo (importações / diagnóstico). */
export async function listarTodosCondominios(): Promise<Condominio[]> {
  return listCondominiums();
}

export function requestMeta(request: Request) {
  return {
    ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "",
    userAgent: request.headers.get("user-agent") ?? "",
  };
}

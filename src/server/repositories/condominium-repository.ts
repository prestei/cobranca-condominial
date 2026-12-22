import { Condominio } from "@/data/catalogo";
import { serializeIssuedAmountsJson } from "@/lib/condominios/issued-amounts";
import { prisma } from "@/lib/db/prisma";
import { mapCondominiumToCondominio } from "@/lib/db/mappers";

function texto(value: string | null | undefined): string | null {
  const t = value?.trim();
  return t ? t : null;
}

function condominioToCreateData(item: Condominio) {
  return {
    id: item.id,
    nome: item.nome,
    identificador_externo: texto(item.identificadorExterno),
    cnpj_credor: texto(item.cnpjCredor),
    situacao: item.status === "Inativo" ? "Inativo" : "Ativo",
    advogados_json: JSON.stringify(item.advogados ?? []),
    administradora: texto(item.administradora),
    estado: texto(item.estado),
    cidade: texto(item.cidade),
    cep: texto(item.cep),
    logradouro: texto(item.logradouro),
    numero: texto(item.numero),
    complemento: texto(item.complemento),
    observacao: texto(item.observacao),
    dias_rastreamento_inadimplencia: item.delinquencyTrackingDays,
    valores_emitidos_json: serializeIssuedAmountsJson(item.issuedAmountsByMonth),
  };
}

export async function listCondominiums(): Promise<Condominio[]> {
  const rows = await prisma.condominio.findMany({ orderBy: { id: "asc" } });
  return rows.map(mapCondominiumToCondominio);
}

export async function findCondominiumById(id: number): Promise<Condominio | null> {
  const row = await prisma.condominio.findUnique({ where: { id } });
  return row ? mapCondominiumToCondominio(row) : null;
}

export async function condominiumExternalIdExists(
  externalId: string,
  excludeId: number | null,
): Promise<boolean> {
  const chave = externalId.trim().toLocaleLowerCase("pt-BR");
  if (!chave) return false;
  const rows = await prisma.condominio.findMany({
    where: excludeId !== null ? { NOT: { id: excludeId } } : undefined,
    select: { id: true, identificador_externo: true },
  });
  return rows.some(
    (row) => (row.identificador_externo ?? "").trim().toLocaleLowerCase("pt-BR") === chave,
  );
}

export async function nextCondominiumId(): Promise<number> {
  const agg = await prisma.condominio.aggregate({ _max: { id: true } });
  return (agg._max.id ?? 0) + 1;
}

export async function createCondominium(item: Condominio): Promise<Condominio> {
  const row = await prisma.condominio.create({ data: condominioToCreateData(item) });
  return mapCondominiumToCondominio(row);
}

export async function updateCondominium(item: Condominio): Promise<Condominio> {
  const base = condominioToCreateData(item);
  const row = await prisma.condominio.update({
    where: { id: item.id },
    data: {
      nome: base.nome,
      identificador_externo: base.identificador_externo,
      cnpj_credor: base.cnpj_credor,
      situacao: base.situacao,
      advogados_json: base.advogados_json,
      administradora: base.administradora,
      estado: base.estado,
      cidade: base.cidade,
      cep: base.cep,
      logradouro: base.logradouro,
      numero: base.numero,
      complemento: base.complemento,
      observacao: base.observacao,
      dias_rastreamento_inadimplencia: base.dias_rastreamento_inadimplencia,
      valores_emitidos_json: base.valores_emitidos_json,
    },
  });
  return mapCondominiumToCondominio(row);
}

export async function deleteCondominium(id: number): Promise<void> {
  await prisma.condominio.delete({ where: { id } });
}

/** Verifica vínculos operacionais que impedem exclusão física. */
export async function condominiumHasOperationalHistory(condominiumId: number): Promise<boolean> {
  const unitIds = await prisma.unidade.findMany({
    where: { condominio_id: condominiumId },
    select: { id: true },
  });
  if (unitIds.length === 0) {
    const debtCount = await prisma.debito.count({ where: { condominio_id: condominiumId } });
    return debtCount > 0;
  }
  const ids = unitIds.map((u) => u.id);
  const [debts, tickets, assignments] = await Promise.all([
    prisma.debito.count({ where: { condominio_id: condominiumId } }),
    prisma.atendimento.count({ where: { unidade_id: { in: ids } } }),
    prisma.atribuicao_cobranca.count({ where: { unidade_id: { in: ids } } }),
  ]);
  return unitIds.length > 0 || debts > 0 || tickets > 0 || assignments > 0;
}
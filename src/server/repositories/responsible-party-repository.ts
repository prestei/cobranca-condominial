import { Responsavel } from "@/data/catalogo";
import { prisma } from "@/lib/db/prisma";
import { mapResponsibleToResponsavel } from "@/lib/db/mappers";

function texto(value: string | null | undefined): string | null {
  const t = value?.trim();
  return t ? t : null;
}

function responsavelToData(item: Responsavel) {
  return {
    id: item.id,
    nome: item.nome,
    cpf_cnpj: item.cpfCnpj,
    tipo_pessoa: item.tipoPessoa,
    telefone: texto(item.telefone),
    telefone_whatsapp: texto(item.whatsapp),
    email: texto(item.email),
    endereco: texto(item.endereco),
    observacoes: texto(item.observacoes),
  };
}

export async function listResponsibleParties(): Promise<Responsavel[]> {
  const rows = await prisma.responsavel.findMany({ orderBy: { id: "asc" } });
  return rows.map(mapResponsibleToResponsavel);
}

export async function listResponsiblePartiesByIds(ids: number[]): Promise<Responsavel[]> {
  const unique = [...new Set(ids)].filter((id) => id > 0);
  if (unique.length === 0) return [];
  const rows = await prisma.responsavel.findMany({
    where: { id: { in: unique } },
    orderBy: { id: "asc" },
  });
  return rows.map(mapResponsibleToResponsavel);
}

export async function findResponsiblePartyById(id: number): Promise<Responsavel | null> {
  const row = await prisma.responsavel.findUnique({ where: { id } });
  return row ? mapResponsibleToResponsavel(row) : null;
}

export async function findResponsiblePartyByTaxId(taxId: string): Promise<Responsavel | null> {
  const row = await prisma.responsavel.findFirst({
    where: { cpf_cnpj: taxId.trim() },
  });
  return row ? mapResponsibleToResponsavel(row) : null;
}

export async function nextResponsiblePartyId(): Promise<number> {
  const agg = await prisma.responsavel.aggregate({ _max: { id: true } });
  return (agg._max.id ?? 0) + 1;
}

export async function createResponsibleParty(item: Responsavel): Promise<Responsavel> {
  const row = await prisma.responsavel.create({ data: responsavelToData(item) });
  return mapResponsibleToResponsavel(row);
}

export async function updateResponsibleParty(item: Responsavel): Promise<Responsavel> {
  const row = await prisma.responsavel.update({
    where: { id: item.id },
    data: {
      nome: item.nome,
      cpf_cnpj: item.cpfCnpj,
      tipo_pessoa: item.tipoPessoa,
      telefone: texto(item.telefone),
      telefone_whatsapp: texto(item.whatsapp),
      email: texto(item.email),
      endereco: texto(item.endereco),
      observacoes: texto(item.observacoes),
    },
  });
  return mapResponsibleToResponsavel(row);
}

export async function deleteResponsibleParty(id: number): Promise<void> {
  await prisma.responsavel.delete({ where: { id } });
}
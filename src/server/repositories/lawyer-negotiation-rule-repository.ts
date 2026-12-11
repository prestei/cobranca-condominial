import {
  NEGOCIACAO_DESCONTO_MAX_PADRAO,
  NEGOCIACAO_PARCELAS_MAX_PADRAO,
  type RegraNegociacaoAdvogado,
} from "@/data/catalogo";
import { instantParaIsoDataHoraOperacional } from "@/lib/datetime/fuso-operacional";
import { prisma } from "@/lib/db/prisma";
import { decimalFromString } from "@/lib/db/mappers";

function isoDateTime(value: Date): string {
  return instantParaIsoDataHoraOperacional(value, "min");
}

function mapRow(row: {
  usuario_id: number;
  desconto_maximo_percent: { toString(): string };
  parcelas_maximas: number;
  atualizado_em: Date;
  atualizado_por_id: number | null;
}): RegraNegociacaoAdvogado {
  return {
    usuarioId: row.usuario_id,
    descontoMaximoPercent: Number(row.desconto_maximo_percent.toString()).toFixed(2),
    parcelasMaximas: row.parcelas_maximas,
    atualizadoEm: isoDateTime(row.atualizado_em),
    atualizadoPorId: row.atualizado_por_id,
  };
}

export function regraNegociacaoPadrao(usuarioId: number): RegraNegociacaoAdvogado {
  return {
    usuarioId,
    descontoMaximoPercent: NEGOCIACAO_DESCONTO_MAX_PADRAO.toFixed(2),
    parcelasMaximas: NEGOCIACAO_PARCELAS_MAX_PADRAO,
    atualizadoEm: "",
    atualizadoPorId: null,
  };
}

export async function findLawyerNegotiationRule(userId: number): Promise<RegraNegociacaoAdvogado | null> {
  const row = await prisma.regra_negociacao_advogado.findUnique({ where: { usuario_id: userId } });
  return row ? mapRow(row) : null;
}

export async function getLawyerNegotiationRuleEffective(userId: number): Promise<RegraNegociacaoAdvogado> {
  const row = await findLawyerNegotiationRule(userId);
  return row ?? regraNegociacaoPadrao(userId);
}

export async function upsertLawyerNegotiationRule(
  usuarioId: number,
  input: { descontoMaximoPercent: string; parcelasMaximas: number },
  atualizadoPorId: number,
): Promise<RegraNegociacaoAdvogado> {
  const row = await prisma.regra_negociacao_advogado.upsert({
    where: { usuario_id: usuarioId },
    create: {
      usuario_id: usuarioId,
      desconto_maximo_percent: decimalFromString(input.descontoMaximoPercent) ?? NEGOCIACAO_DESCONTO_MAX_PADRAO,
      parcelas_maximas: input.parcelasMaximas,
      atualizado_em: new Date(),
      atualizado_por_id: atualizadoPorId,
    },
    update: {
      desconto_maximo_percent: decimalFromString(input.descontoMaximoPercent) ?? NEGOCIACAO_DESCONTO_MAX_PADRAO,
      parcelas_maximas: input.parcelasMaximas,
      atualizado_em: new Date(),
      atualizado_por_id: atualizadoPorId,
    },
  });
  return mapRow(row);
}
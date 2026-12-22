import type { Condominio, Responsavel } from "@/data/catalogo";
import { findCondominiumById } from "@/lib/db/repositories/condominium-repository";
import {
  findResponsiblePartyById,
  updateResponsibleParty,
} from "@/lib/db/repositories/responsible-party-repository";
import { invalidateServiceContextCache } from "@/lib/db/service-context";
import { permissionsForUserId } from "@/lib/db/repositories/identity-repository";
import { atualizarCondominio } from "@/lib/condominios/service";
import { temPermissao } from "@/lib/permissions/check";
import { MinutaServiceError } from "@/lib/minutas/modelo";
import { vincularResponsavel, type VinculoInput } from "@/lib/unidades/service";
import {
  cadastroCondominioTemEnderecoParcial,
  resolverBairroCondominioParaSalvar,
} from "@/lib/cep";

export type MinutaComplementoCondominioInput = {
  cnpjCredor?: string;
  /** @deprecated Use cnpjCredor. Mantido para requisições antigas do sheet de complemento. */
  identificadorExterno?: string;
  logradouro?: string;
  numero?: string;
  complemento?: string;
  cidade?: string;
  estado?: string;
  cep?: string;
};

export type MinutaComplementoResponsavelInput = {
  responsavelId?: number | null;
  nome?: string;
  cpfCnpj?: string;
  endereco?: string;
  telefone?: string;
  whatsapp?: string;
};

export type MinutaComplementoInput = {
  condominio?: MinutaComplementoCondominioInput;
  responsavel?: MinutaComplementoResponsavelInput;
  primeiroVencimento?: string;
  vencimentoBoletoHonorarios?: string;
};

async function assertPodeEditarCondominio(userId: number) {
  const perm = await permissionsForUserId(userId);
  if (!temPermissao(perm, "condominios", "editar")) {
    throw new MinutaServiceError("Sem permissão para atualizar o condomínio.", 403);
  }
}

async function assertPodeEditarUnidade(userId: number) {
  const perm = await permissionsForUserId(userId);
  if (!temPermissao(perm, "unidades", "editar")) {
    throw new MinutaServiceError("Sem permissão para atualizar o responsável da unidade.", 403);
  }
}

function mesclarCondominio(atual: Condominio, patch: MinutaComplementoCondominioInput): Condominio {
  const pick = (novo: string | undefined, antigo: string) => (novo !== undefined ? novo.trim() : antigo);
  return {
    ...atual,
    cnpjCredor: pick(patch.cnpjCredor ?? patch.identificadorExterno, atual.cnpjCredor),
    logradouro: pick(patch.logradouro, atual.logradouro),
    numero: pick(patch.numero, atual.numero),
    complemento: pick(patch.complemento, atual.complemento),
    cidade: pick(patch.cidade, atual.cidade),
    estado: pick(patch.estado, atual.estado),
    cep: pick(patch.cep, atual.cep),
  };
}

function mesclarResponsavel(atual: Responsavel, patch: MinutaComplementoResponsavelInput): Responsavel {
  const pick = (novo: string | undefined, antigo: string) => (novo !== undefined ? novo.trim() : antigo);
  return {
    ...atual,
    nome: pick(patch.nome, atual.nome),
    cpfCnpj: pick(patch.cpfCnpj, atual.cpfCnpj),
    endereco: pick(patch.endereco, atual.endereco),
    telefone: pick(patch.telefone, atual.telefone),
    whatsapp: pick(patch.whatsapp, atual.whatsapp),
  };
}

export async function aplicarComplementoCadastroMinuta(
  userId: number,
  input: MinutaComplementoInput,
  contexto: {
    condominioId: number;
    unidadeId: number;
    responsavelId: number | null;
  },
  meta?: { ip?: string; userAgent?: string },
): Promise<void> {
  if (input.condominio && Object.keys(input.condominio).length > 0) {
    await assertPodeEditarCondominio(userId);
    const atual = await findCondominiumById(contexto.condominioId);
    if (!atual) throw new MinutaServiceError("Condomínio não encontrado.", 404);
    const mesclado = mesclarCondominio(atual, input.condominio);
    const complementoResolvido = await resolverBairroCondominioParaSalvar(mesclado.complemento, mesclado.cep);
    if (cadastroCondominioTemEnderecoParcial(mesclado) && !complementoResolvido) {
      throw new MinutaServiceError("Informe o bairro do condomínio.", 400);
    }
    const mescladoComBairro = {
      ...mesclado,
      complemento: complementoResolvido || mesclado.complemento.trim(),
    };
    await atualizarCondominio(
      userId,
      contexto.condominioId,
      {
        nome: mescladoComBairro.nome,
        identificadorExterno: mescladoComBairro.identificadorExterno,
        cnpjCredor: mescladoComBairro.cnpjCredor,
        status: mescladoComBairro.status,
        advogados: mescladoComBairro.advogados,
        administradora: mescladoComBairro.administradora,
        cep: mescladoComBairro.cep,
        logradouro: mescladoComBairro.logradouro,
        numero: mescladoComBairro.numero,
        complemento: mescladoComBairro.complemento,
        cidade: mescladoComBairro.cidade,
        estado: mescladoComBairro.estado,
        observacao: mescladoComBairro.observacao,
        delinquencyTrackingDays: mescladoComBairro.delinquencyTrackingDays ?? null,
      },
      meta,
    );
    invalidateServiceContextCache();
  }

  const respPatch = input.responsavel;
  if (respPatch && Object.keys(respPatch).length > 0) {
    await assertPodeEditarUnidade(userId);
    let responsavelId = respPatch.responsavelId ?? contexto.responsavelId;
    if (responsavelId) {
      const atual = await findResponsiblePartyById(responsavelId);
      if (!atual) throw new MinutaServiceError("Responsável não encontrado.", 404);
      const mesclado = mesclarResponsavel(atual, respPatch);
      if (!mesclado.nome.trim()) {
        throw new MinutaServiceError("Informe o nome do devedor.", 400);
      }
      if (!mesclado.cpfCnpj.trim()) {
        throw new MinutaServiceError("Informe o CPF ou CNPJ do devedor.", 400);
      }
      await updateResponsibleParty(mesclado);
      invalidateServiceContextCache();
    } else {
      const nome = respPatch.nome?.trim() ?? "";
      const cpfCnpj = respPatch.cpfCnpj?.trim() ?? "";
      if (!nome || !cpfCnpj) {
        throw new MinutaServiceError("Informe nome e documento do devedor.", 400);
      }
      const vinculo: VinculoInput = {
        tipoVinculo: "Proprietario",
        principal: true,
        observacoes: "",
        responsavel: {
          nome,
          cpfCnpj,
          tipoPessoa: "Fisica",
          telefone: respPatch.telefone?.trim() ?? "",
          whatsapp: respPatch.whatsapp?.trim() ?? "",
          email: "",
          endereco: respPatch.endereco?.trim() ?? "",
          observacoes: "",
        },
      };
      await vincularResponsavel(userId, contexto.unidadeId, vinculo, meta);
      invalidateServiceContextCache();
    }
  }
}
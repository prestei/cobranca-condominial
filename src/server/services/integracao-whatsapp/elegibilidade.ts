import {
  condominioAtivo,
  debitoEmAbertoOperacional,
  hojeIso,
  unidadeNaFilaCobrancaAtiva,
  type Cadastros,
  type Condominio,
  type Debito,
  type Unidade,
} from "@/data/catalogo";
import {
  computeDelinquencyTracking,
  resolveDelinquencyTrackingDays,
  type DelinquencyTrackingStatus,
} from "@/lib/inadimplencia/delinquency-tracking";
import { contatoResponsavelDaUnidade, numeroWhatsAppPreferido } from "@/shared/lib/contato-responsavel";
import { digitosTelefone } from "@/lib/telefone";
import { montarVariaveisDisparo } from "@/lib/integracao-whatsapp/montar-variaveis";
import { rotuloUnidadeVariavelDisparoWhatsapp } from "@/shared/lib/disparo-whatsapp-rotulo-unidade";

const STATUS_ELEGIVEL: DelinquencyTrackingStatus[] = ["term_reached", "term_exceeded"];

export function chaveIdempotenciaDisparoWhatsapp(unidadeId: number, debitoId: number, trackingDays: number) {
  return `whatsapp_disparo:${unidadeId}:${debitoId}:${trackingDays}:prazo`;
}

export type CandidatoDisparoWhatsapp = {
  unidadeId: number;
  debitoId: number;
  condominioId: number;
  telefone: string;
  idempotencyKey: string;
  titularName: string;
  condominiumName: string;
  unitLabel: string;
  elapsedDays: number;
  debtReference: string;
  trackingDays: number;
  templateVariables: Record<string, string>;
};

function telefoneElegivel(contato: string) {
  const digitos = digitosTelefone(contato);
  return digitos.length >= 10 ? digitos : "";
}

export function listarCandidatosDisparoWhatsapp(
  cadastros: Cadastros,
  dataReferencia: string = hojeIso(),
  condominiosAtivos?: number[],
): CandidatoDisparoWhatsapp[] {
  const porUnidade = new Map<number, CandidatoDisparoWhatsapp>();
  const restricaoCondominios =
    condominiosAtivos && condominiosAtivos.length > 0 ? new Set(condominiosAtivos) : null;

  for (const debito of cadastros.debitos) {
    if (!debitoEmAbertoOperacional(debito)) continue;
    const unidade = cadastros.unidades.find((item) => item.id === debito.unidadeId);
    if (!unidade || unidade.status === "Inativa") continue;
    if (!unidadeNaFilaCobrancaAtiva(unidade)) continue;
    const condominio = cadastros.condominios.find((item) => item.id === debito.condominioId);
    if (!condominio || !condominioAtivo(condominio)) continue;
    if (restricaoCondominios && !restricaoCondominios.has(condominio.id)) continue;

    const trackingDays = resolveDelinquencyTrackingDays(condominio);
    const tracking = computeDelinquencyTracking(debito.dataVencimento, dataReferencia, trackingDays);
    if (!STATUS_ELEGIVEL.includes(tracking.status)) continue;

    const contato = contatoResponsavelDaUnidade(cadastros, unidade.id);
    const telefone = telefoneElegivel(numeroWhatsAppPreferido(contato));
    const debitosAbertosUnidade = cadastros.debitos.filter(
      (item) => item.unidadeId === unidade.id && debitoEmAbertoOperacional(item),
    );

    const candidato: CandidatoDisparoWhatsapp = {
      unidadeId: unidade.id,
      debitoId: debito.id,
      condominioId: condominio.id,
      telefone,
      idempotencyKey: chaveIdempotenciaDisparoWhatsapp(unidade.id, debito.id, trackingDays),
      titularName: contato.nome.trim(),
      condominiumName: condominio.nome.trim(),
      unitLabel: rotuloUnidadeVariavelDisparoWhatsapp(cadastros, unidade.id),
      elapsedDays: tracking.elapsedDays,
      debtReference: debito.referencia?.trim() ?? "",
      trackingDays,
      templateVariables: montarVariaveisDisparo({
        nomeTitular: contato.nome,
        nomeCondominio: condominio.nome,
        rotuloUnidade: rotuloUnidadeVariavelDisparoWhatsapp(cadastros, unidade.id),
        diasAtraso: tracking.elapsedDays,
        referenciaDebito: debito.referencia?.trim() ?? "",
        descricaoDebito: debito.descricao?.trim() ?? "",
        dataVencimento: debito.dataVencimento,
        debitosAbertosUnidade,
      }),
    };

    const atual = porUnidade.get(unidade.id);
    if (!atual || candidato.elapsedDays > atual.elapsedDays) {
      porUnidade.set(unidade.id, candidato);
    }
  }

  return [...porUnidade.values()].sort((a, b) => b.elapsedDays - a.elapsedDays);
}

/** Melhor número disponível para o disparo (item salvo → candidato → cadastro). */
export function resolverTelefoneDisparoSincronizado(
  cadastros: Cadastros,
  candidato: Pick<CandidatoDisparoWhatsapp, "unidadeId" | "telefone">,
  telefoneItemSalvo: string,
  reentradaNaFila: boolean,
) {
  const doItem = digitosTelefone(telefoneItemSalvo);
  const doCandidato = digitosTelefone(candidato.telefone);
  const doCadastro = digitosTelefone(
    numeroWhatsAppPreferido(contatoResponsavelDaUnidade(cadastros, candidato.unidadeId)),
  );

  if (reentradaNaFila) {
    if (doItem.length >= 10) return doItem;
    if (doCandidato.length >= 10) return doCandidato;
    return doCadastro;
  }
  if (doItem.length >= 10) return doItem;
  if (doCandidato.length >= 10) return doCandidato;
  return doCadastro;
}

/** Elegível com WhatsApp entra marcado; preserva só desmarque manual com número já na fila. */
export function resolverIncluidoDisparoSincronizado(params: {
  situacaoExistente: string;
  incluidoExistente: boolean;
  telefoneItemAntes: string;
  telefoneResolvido: string;
}) {
  const temTelefone = digitosTelefone(params.telefoneResolvido).length >= 10;
  if (!temTelefone) return false;

  const reentrada =
    params.situacaoExistente === "excluido" || params.situacaoExistente === "falha";
  const telefoneItem = digitosTelefone(params.telefoneItemAntes);
  const telefoneRecemDisponivel = telefoneItem.length < 10 && temTelefone;
  if (reentrada || telefoneRecemDisponivel || params.incluidoExistente) return true;

  const desmarcadoManualmente =
    params.situacaoExistente === "pendente_revisao" &&
    !params.incluidoExistente &&
    telefoneItem.length >= 10;
  return !desmarcadoManualmente;
}

export type { Condominio, Debito, Unidade };
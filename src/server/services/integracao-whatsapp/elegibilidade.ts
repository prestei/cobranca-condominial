import {
  condominioAtivo,
  debitoEmAbertoOperacional,
  hojeIso,
  nomeUnidade,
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

    const candidato: CandidatoDisparoWhatsapp = {
      unidadeId: unidade.id,
      debitoId: debito.id,
      condominioId: condominio.id,
      telefone,
      idempotencyKey: chaveIdempotenciaDisparoWhatsapp(unidade.id, debito.id, trackingDays),
      titularName: contato.nome.trim(),
      condominiumName: condominio.nome.trim(),
      unitLabel: nomeUnidade(unidade.id, cadastros),
      elapsedDays: tracking.elapsedDays,
      debtReference: debito.referencia?.trim() ?? "",
      trackingDays,
      templateVariables: montarVariaveisDisparo({
        nomeTitular: contato.nome,
        nomeCondominio: condominio.nome,
        rotuloUnidade: nomeUnidade(unidade.id, cadastros),
        diasAtraso: tracking.elapsedDays,
        referenciaDebito: debito.referencia?.trim() ?? "",
        descricaoDebito: debito.descricao?.trim() ?? "",
        dataVencimento: debito.dataVencimento,
      }),
    };

    const atual = porUnidade.get(unidade.id);
    if (!atual || candidato.elapsedDays > atual.elapsedDays) {
      porUnidade.set(unidade.id, candidato);
    }
  }

  return [...porUnidade.values()].sort((a, b) => b.elapsedDays - a.elapsedDays);
}

export type { Condominio, Debito, Unidade };
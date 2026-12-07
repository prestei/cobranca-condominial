import type { NotificacaoInterna, PropostaNegociacao } from "@/data/catalogo";
import {
  agreementPipelineStepByKey,
  pendingAgreementPipelineStep,
} from "@/shared/lib/agreement-pipeline";

export function rotuloEtapaDeTituloNotificacaoAcordo(titulo: string): string | null {
  const match = titulo.match(/^(?:Lembrete|Ainda pendente|Etapa pendente): (.+)$/);
  const trecho = match?.[1]?.trim();
  if (!trecho) return null;
  const [etapa] = trecho.split(/\s*·\s*/);
  return etapa?.trim() ?? null;
}

function eventoEtapaAcordo(evento: NotificacaoInterna["evento"]): boolean {
  return evento === "acordo_etapa_pendente" || evento === "acordo_etapa_lembrete";
}

function mesclarGrupoEtapaAcordo(candidatos: NotificacaoInterna[]): NotificacaoInterna | null {
  if (candidatos.length === 0) return null;
  const ordenados = [...candidatos].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
  const principal = ordenados[0];
  if (!principal) return null;
  const rotulo = rotuloEtapaDeTituloNotificacaoAcordo(principal.titulo) ?? principal.titulo;
  const temNaoLida = ordenados.some((item) => !item.lidaEm);
  return {
    ...principal,
    titulo: `Etapa pendente: ${rotulo}`,
    lidaEm: temNaoLida ? null : principal.lidaEm,
  };
}

/**
 * Uma notificação por proposta/etapa atual: funde aviso imediato + lembrete diário
 * e oculta etapas antigas já concluídas no passo a passo do acordo.
 */
export function agruparNotificacoesEtapasAcordo(
  lista: NotificacaoInterna[],
  propostas: PropostaNegociacao[],
): NotificacaoInterna[] {
  const propostaPorId = new Map(propostas.map((item) => [item.id, item]));
  const demais: NotificacaoInterna[] = [];
  const porProposta = new Map<string, NotificacaoInterna[]>();

  for (const item of lista) {
    const ehAcordo =
      item.entidadeTipo === "negotiation_proposal" &&
      item.registroId.trim() !== "" &&
      eventoEtapaAcordo(item.evento);
    if (ehAcordo) {
      const grupo = porProposta.get(item.registroId) ?? [];
      grupo.push(item);
      porProposta.set(item.registroId, grupo);
      continue;
    }
    demais.push(item);
  }

  const agrupadas: NotificacaoInterna[] = [];
  for (const [propostaId, itens] of porProposta) {
    const proposta = propostaPorId.get(propostaId);
    let candidatos = itens;

    if (proposta) {
      const step = pendingAgreementPipelineStep(proposta);
      if (!step) continue;
      const rotuloAtual = agreementPipelineStepByKey(step).label;
      const atuais = itens.filter((item) => rotuloEtapaDeTituloNotificacaoAcordo(item.titulo) === rotuloAtual);
      if (atuais.length === 0) continue;
      candidatos = atuais;
    } else {
      const porRotulo = new Map<string, NotificacaoInterna>();
      for (const item of itens) {
        const rotulo = rotuloEtapaDeTituloNotificacaoAcordo(item.titulo) ?? item.titulo;
        const anterior = porRotulo.get(rotulo);
        if (!anterior || item.criadoEm > anterior.criadoEm) {
          porRotulo.set(rotulo, item);
        }
      }
      const unicos = [...porRotulo.values()].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
      candidatos = unicos.slice(0, 1);
    }

    const mesclada = mesclarGrupoEtapaAcordo(candidatos);
    if (mesclada) agrupadas.push(mesclada);
  }

  return [...demais, ...agrupadas].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
}
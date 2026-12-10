import { agoraIso, formatarMoeda, type Atendimento, type PropostaNegociacao } from "@/data/catalogo";
import { writeAuditLog } from "@/lib/db/repositories/audit-repository";
import { createServiceTicket, listServiceTickets } from "@/lib/db/repositories/service-ticket-repository";
import { propostaContaComoNegociacaoCriada } from "@/shared/lib/proposta-helpers";
import { propostaEmFluxoAtendimento } from "@/shared/lib/negociacao-fila-reflexo";

export type EventoEspelhoAtendimentoProposta = "criada" | "status-em-analise" | "status-aceita" | "status-recusada" | "status-cancelada";

const PREFIXO_MARCADOR = "[[sync:proposta:";

export function marcadorSincronizacaoProposta(propostaId: string, evento: EventoEspelhoAtendimentoProposta): string {
  return `${PREFIXO_MARCADOR}${propostaId}:${evento}]]`;
}

export function eventoEspelhoParaStatusProposta(status: string): EventoEspelhoAtendimentoProposta | null {
  const norm = status.trim();
  if (norm === "Em análise") return "status-em-analise";
  if (norm === "Aceita") return "status-aceita";
  if (norm === "Recusada") return "status-recusada";
  if (norm === "Cancelada") return "status-cancelada";
  return null;
}

function descricaoContemMarcador(descricao: string, marcador: string): boolean {
  return descricao.includes(marcador);
}

/** Índice de marcadores `[[sync:proposta:…]]` já gravados (evita varrer o banco por proposta). */
export function coletarMarcadoresEspelhoProposta(tickets: Atendimento[]): Set<string> {
  const marcadores = new Set<string>();
  for (const ticket of tickets) {
    const descricao = ticket.descricao ?? "";
    let inicio = 0;
    while (inicio < descricao.length) {
      const idx = descricao.indexOf(PREFIXO_MARCADOR, inicio);
      if (idx < 0) break;
      const fim = descricao.indexOf("]]", idx);
      if (fim < 0) break;
      marcadores.add(descricao.slice(idx, fim + 2));
      inicio = fim + 2;
    }
  }
  return marcadores;
}

function espelhoJaExiste(marcadores: Set<string>, marcador: string): boolean {
  return marcadores.has(marcador);
}

async function atendimentoEspelhoJaExiste(unidadeId: number, marcador: string): Promise<boolean> {
  const tickets = await listServiceTickets();
  return tickets.some(
    (item) =>
      Number(item.unidadeId) === unidadeId &&
      descricaoContemMarcador(item.descricao ?? "", marcador),
  );
}

function montarTextosAtendimentoProposta(
  proposta: PropostaNegociacao,
  evento: EventoEspelhoAtendimentoProposta,
): { assunto: string; descricaoCorpo: string; dataHora: string } {
  const valor = formatarMoeda(proposta.valorProposto);
  const identificacaoProposta = `Proposta ${proposta.id.slice(0, 8)}`;
  switch (evento) {
    case "criada":
      return {
        assunto: "Proposta de negociação criada",
        descricaoCorpo: [
          identificacaoProposta,
          `Valor negociado: ${valor}`,
          `Status da negociação: ${proposta.status}`,
          proposta.debitoIds.length > 0 ? `Débitos vinculados: ${proposta.debitoIds.join(", ")}` : "",
        ]
          .filter(Boolean)
          .join("\n"),
        dataHora: proposta.criadoEm.trim() || agoraIso(),
      };
    case "status-em-analise":
      return {
        assunto: "Proposta em análise",
        descricaoCorpo: `${identificacaoProposta} · Valor: ${valor}`,
        dataHora: agoraIso(),
      };
    case "status-aceita":
      return {
        assunto: "Acordo confirmado",
        descricaoCorpo: `${identificacaoProposta} · Valor acordado: ${valor}`,
        dataHora: proposta.acordoConfirmadoEm.trim() || agoraIso(),
      };
    case "status-recusada":
      return {
        assunto: "Proposta recusada",
        descricaoCorpo: `${identificacaoProposta} · Valor proposto: ${valor}`,
        dataHora: agoraIso(),
      };
    case "status-cancelada":
      return {
        assunto: "Proposta cancelada",
        descricaoCorpo: `${identificacaoProposta} · Valor proposto: ${valor}`,
        dataHora: agoraIso(),
      };
    default:
      return {
        assunto: "Atualização de negociação",
        descricaoCorpo: identificacaoProposta,
        dataHora: agoraIso(),
      };
  }
}

function serializarAtendimentoAuditoria(atendimento: Atendimento): string {
  return JSON.stringify({
    unidadeId: atendimento.unidadeId,
    assunto: atendimento.assunto,
    descricao: atendimento.descricao,
    status: atendimento.status,
    dataHora: atendimento.dataHora,
  });
}

/**
 * Registra evento espelhado em `service_ticket` ao criar ou alterar proposta (idempotente por marcador).
 */
export async function registrarAtendimentoEspelhoProposta(
  userId: number,
  proposta: PropostaNegociacao,
  evento: EventoEspelhoAtendimentoProposta,
  meta?: { ip?: string; userAgent?: string },
  marcadoresConhecidos?: Set<string>,
): Promise<Atendimento | null> {
  const marcador = marcadorSincronizacaoProposta(proposta.id, evento);
  const jaExiste =
    marcadoresConhecidos != null
      ? espelhoJaExiste(marcadoresConhecidos, marcador)
      : await atendimentoEspelhoJaExiste(proposta.unidadeId, marcador);
  if (jaExiste) {
    return null;
  }

  const { assunto, descricaoCorpo, dataHora } = montarTextosAtendimentoProposta(proposta, evento);
  const registro: Atendimento = {
    id: crypto.randomUUID(),
    unidadeId: String(proposta.unidadeId),
    responsavelId: "",
    usuarioId: userId,
    dataHora,
    canal: "Presencial",
    respondeu: "Não",
    motivo: "",
    assunto,
    descricao: `${descricaoCorpo}\n${marcador}`,
    status: "Pendente",
    dataProximaAcao: "",
    proximaAcao: "",
    retornoConcluidoEm: "",
    retornoConcluidoPorId: null,
  };

  const criado = await createServiceTicket(registro);
  marcadoresConhecidos?.add(marcador);
  await writeAuditLog({
    entity: "service_ticket",
    recordId: criado.id,
    action: "INSERT",
    previousData: "",
    newData: serializarAtendimentoAuditoria(criado),
    changedFields: "unidade_id, assunto, descricao, status, data_hora",
    userId,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });
  return criado;
}

export async function registrarAtendimentoEspelhoStatusProposta(
  userId: number,
  proposta: PropostaNegociacao,
  statusAnterior: string,
  meta?: { ip?: string; userAgent?: string },
): Promise<Atendimento | null> {
  const evento = eventoEspelhoParaStatusProposta(proposta.status);
  if (!evento || proposta.status.trim() === statusAnterior.trim()) return null;
  if (proposta.status === "Em análise" && statusAnterior === "Em análise") return null;
  return registrarAtendimentoEspelhoProposta(userId, proposta, evento, meta);
}

/**
 * Grava `service_ticket` de criação para propostas em fluxo (ex.: Em análise) que ainda não têm espelho —
 * corrige dados criados antes da sincronização atendimento ↔ negociação.
 */
export async function repararEspelhosAtendimentoPropostasEmFluxo(
  propostas: PropostaNegociacao[],
): Promise<number> {
  const tickets = await listServiceTickets();
  const marcadores = coletarMarcadoresEspelhoProposta(tickets);
  let criados = 0;
  for (const proposta of propostas) {
    if (!propostaContaComoNegociacaoCriada(proposta)) continue;
    if (!propostaEmFluxoAtendimento(proposta.status)) continue;
    const criado = await registrarAtendimentoEspelhoProposta(
      proposta.usuarioId,
      proposta,
      "criada",
      { ip: "", userAgent: "sync/reparo-espelho-proposta" },
      marcadores,
    );
    if (criado) criados += 1;
  }
  return criados;
}
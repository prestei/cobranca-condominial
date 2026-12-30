"use client";

import {
  ArrowRightLeft,
  Calendar,
  Check,
  Handshake,
  Phone,
  Scale,
  Tag,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { WhatsAppIcon } from "@/components/icons/whatsapp-icon";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { SkeletonTimeline } from "@/components/ui/skeleton";
import { formatarData, formatarMoeda } from "@/data/catalogo";
import { rotuloEhDebitosVinculados } from "@/shared/lib/debitos-vinculados-historico";
import type { EventoHistoricoUnidade, HistoricoUnidadeReferencia } from "@/shared/types/historico-unidade";

const rotuloTipo: Record<EventoHistoricoUnidade["tipo"], string> = {
  tentativa: "Tentativa",
  retorno_concluido: "Retorno",
  redistribuicao: "Distribuição",
  pagamento: "Pagamento",
  pagamento_acordo: "Pag. acordo",
  negociacao: "Negociação",
  decisao_proximo_passo_negociacao: "Próximo passo",
  encaminhamento_juridico: "Jurídico",
  correcao_atendimento: "Correção",
  correcao_unidade: "Correção",
  correcao_proposta: "Status proposta",
  correcao_juridico: "Jurídico",
};

const variantTipo: Record<
  EventoHistoricoUnidade["tipo"],
  "primary" | "secondary" | "success" | "neutral" | "error"
> = {
  tentativa: "primary",
  retorno_concluido: "success",
  redistribuicao: "secondary",
  pagamento: "success",
  pagamento_acordo: "success",
  negociacao: "secondary",
  decisao_proximo_passo_negociacao: "primary",
  encaminhamento_juridico: "secondary",
  correcao_atendimento: "neutral",
  correcao_unidade: "neutral",
  correcao_proposta: "neutral",
  correcao_juridico: "neutral",
};

const rotuloOrigem: Record<EventoHistoricoUnidade["origem"], string> = {
  service_ticket: "atendimento",
  collection_assignment: "atribuição de cobrança",
  debt: "débito",
  negotiation_proposal: "proposta",
  negotiation_next_step_decision: "decisão de negociação",
  agreement_payment: "pagamento de acordo",
  legal_case_referral: "jurídico",
  audit_log: "auditoria",
  unit: "unidade",
};

const iconeMarcador: Record<EventoHistoricoUnidade["tipo"], LucideIcon> = {
  tentativa: Tag,
  retorno_concluido: Check,
  redistribuicao: ArrowRightLeft,
  pagamento: Wallet,
  pagamento_acordo: Wallet,
  negociacao: Handshake,
  decisao_proximo_passo_negociacao: ArrowRightLeft,
  encaminhamento_juridico: Scale,
  correcao_atendimento: Check,
  correcao_unidade: Check,
  correcao_proposta: Check,
  correcao_juridico: Check,
};

const estiloMarcador: Record<EventoHistoricoUnidade["tipo"], string> = {
  tentativa: "bg-secondary-fixed text-brass",
  retorno_concluido: "bg-badge-success-subtle text-badge-success-emphasis",
  redistribuicao: "bg-primary-fixed text-primary-container",
  pagamento: "bg-badge-success-subtle text-badge-success-emphasis",
  pagamento_acordo: "bg-badge-success-subtle text-badge-success-emphasis",
  negociacao: "bg-primary-fixed text-primary-container",
  decisao_proximo_passo_negociacao: "bg-primary-fixed text-primary-container",
  encaminhamento_juridico: "bg-primary-fixed text-primary-container",
  correcao_atendimento: "bg-badge-success-subtle text-badge-success-emphasis",
  correcao_unidade: "bg-badge-success-subtle text-badge-success-emphasis",
  correcao_proposta: "bg-badge-success-subtle text-badge-success-emphasis",
  correcao_juridico: "bg-badge-success-subtle text-badge-success-emphasis",
};

const tiposAtendimento = new Set<EventoHistoricoUnidade["tipo"]>([
  "tentativa",
  "retorno_concluido",
  "correcao_atendimento",
  "redistribuicao",
]);

const tiposDebito = new Set<EventoHistoricoUnidade["tipo"]>([
  "pagamento",
  "pagamento_acordo",
  "negociacao",
  "encaminhamento_juridico",
  "correcao_proposta",
  "correcao_juridico",
  "correcao_unidade",
]);

function eventosDaSecao(eventos: EventoHistoricoUnidade[], secao?: "debito" | "atendimento") {
  if (!secao) return eventos;
  const permitidos = secao === "atendimento" ? tiposAtendimento : tiposDebito;
  return eventos.filter((item) => permitidos.has(item.tipo));
}

function partesTextoHistorico(texto: string | undefined): string[] {
  if (!texto?.trim()) return [];
  return texto
    .split(/\n|\s*·\s*/)
    .map((parte) => parte.trim())
    .filter(Boolean)
    .filter((parte) => !parte.startsWith("[[sync:proposta:"));
}

/** Troca travessão por ponto médio na cópia exibida ao operador (dados da API podem manter —). */
function textoExibicaoHistorico(texto: string): string {
  const t = texto.trim();
  if (!t || t === "—") return "";
  return t
    .split(/\s*—\s*/)
    .map((parte) => parte.trim())
    .filter(Boolean)
    .join(" · ");
}

function parseRotuloValor(parte: string): { rotulo: string; valor: string } | null {
  const indice = parte.indexOf(":");
  if (indice <= 0 || indice > 48) return null;
  const rotulo = parte.slice(0, indice).trim();
  const valor = parte.slice(indice + 1).trim();
  if (!rotulo || !valor) return null;
  return { rotulo, valor };
}

function encurtarTextoLongo(texto: string, maximo = 36) {
  const valor = texto.trim();
  if (valor.length <= maximo) return valor;
  return `${valor.slice(0, maximo)}…`;
}

function linhaTransicaoSituacao(texto: string): { rotulo: string; valor: string } | null {
  const t = texto.trim();
  if (!t || t === "—" || /^—\s*→\s*$/.test(t)) return null;
  const semAnterior = t.match(/^—\s*→\s*(.+)$/);
  if (semAnterior) {
    const valor = semAnterior[1].trim();
    return valor ? { rotulo: "Situação", valor } : null;
  }
  const fragmentoSeta = t.match(/^→\s*(.+)$/);
  if (fragmentoSeta) {
    const valor = fragmentoSeta[1].trim();
    return valor ? { rotulo: "Situação", valor } : null;
  }
  if (/\s→\s/.test(t) && t.length <= 96) {
    return { rotulo: "Situação", valor: t };
  }
  return null;
}

function extrairStatusResultado(resultado: string | undefined): { status: string | null; partesRestantes: string[] } {
  const partes = partesTextoHistorico(resultado);
  const restantes: string[] = [];
  let status: string | null = null;
  for (const parte of partes) {
    const par = parseRotuloValor(parte);
    if (par?.rotulo.toLowerCase() === "status" && !status) {
      status = par.valor;
      continue;
    }
    restantes.push(parte);
  }
  return { status, partesRestantes: restantes };
}

function normalizarParteDetalhe(
  parte: string,
): { tipo: "linha"; rotulo: string; valor: string } | { tipo: "nota"; texto: string } | null {
  const par = parseRotuloValor(parte);
  if (par) {
    if (rotuloEhDebitosVinculados(par.rotulo)) {
      return null;
    }
    let valor = par.valor;
    if (par.rotulo.toLowerCase() === "proposta" || valor.includes("mock-neg-")) {
      valor = encurtarTextoLongo(valor);
    }
    return { tipo: "linha", rotulo: par.rotulo, valor };
  }

  const texto = parte.trim();
  const transicao = linhaTransicaoSituacao(texto);
  if (transicao) {
    return { tipo: "linha", ...transicao };
  }
  if (texto === "—" || /^—\s*→/.test(texto)) {
    return null;
  }
  if (/^\d+\s+débito/i.test(texto)) {
    return { tipo: "linha", rotulo: "Inadimplência", valor: texto };
  }
  if (/^total atualizado:/i.test(texto)) {
    return { tipo: "linha", rotulo: "Total atualizado", valor: texto.replace(/^total atualizado:\s*/i, "") };
  }
  if (texto.toLowerCase().startsWith("proposta ")) {
    return { tipo: "linha", rotulo: "Proposta", valor: encurtarTextoLongo(texto.slice(9)) };
  }
  if (texto.toLowerCase().startsWith("status ")) {
    return { tipo: "linha", rotulo: "Status da proposta", valor: texto.slice(7).trim() };
  }
  if (texto.toLowerCase().startsWith("valor ")) {
    const bruto = texto.slice(6).trim();
    const valor = Number.isFinite(Number(bruto)) ? formatarMoeda(bruto) : bruto;
    return { tipo: "linha", rotulo: "Valor proposto", valor };
  }
  if (texto.length > 64) {
    return { tipo: "nota", texto };
  }
  return { tipo: "linha", rotulo: "Observação", valor: texto };
}

function montarDetalhesEvento(evento: EventoHistoricoUnidade) {
  const { partesRestantes } = extrairStatusResultado(evento.resultado);
  const proximoPasso = evento.proximoPasso?.trim() ?? "";
  const partesObservacao = partesTextoHistorico(evento.observacao);
  const brutas = [
    ...partesRestantes,
    ...(proximoPasso && proximoPasso !== (evento.resultado?.trim() ?? "") ? [`Próximo passo: ${proximoPasso}`] : []),
    ...partesObservacao,
  ];

  const linhas: Array<{ rotulo: string; valor: string }> = [];
  const notas: string[] = [];
  const visto = new Set<string>();

  for (const parte of brutas) {
    const item = normalizarParteDetalhe(parte);
    if (!item) continue;
    if (item.tipo === "nota") {
      if (!notas.includes(item.texto)) notas.push(item.texto);
      continue;
    }
    const chave = `${item.rotulo}\0${item.valor}`;
    if (visto.has(chave)) continue;
    visto.add(chave);
    linhas.push({ rotulo: item.rotulo, valor: item.valor });
  }

  return { linhas, notas };
}

function BadgeCanal({ meio }: { meio: string }) {
  const rotulo = meio.trim();
  if (!rotulo) return null;
  const whatsapp = rotulo.toLowerCase().includes("whatsapp");
  return (
    <Badge variant={whatsapp ? "success" : "secondary"} className="w-fit gap-xs">
      {whatsapp ? <Icon icon={WhatsAppIcon} size="sm" className="shrink-0 text-[#25D366]" aria-hidden /> : null}
      {rotulo}
    </Badge>
  );
}

function CorpoEventoHistorico({ evento }: { evento: EventoHistoricoUnidade }) {
  const { linhas, notas } = montarDetalhesEvento(evento);
  const temCorpo = Boolean(evento.meio) || linhas.length > 0 || notas.length > 0;
  if (!temCorpo) return null;

  return (
    <div className="flex flex-col gap-1 border-t border-border-subtle/30 pt-1">
      {evento.meio ? <BadgeCanal meio={evento.meio} /> : null}
      {linhas.length > 0 ? (
        <dl className="flex flex-wrap gap-x-3 gap-y-1 text-body-sm sm:gap-x-4">
          {linhas.map((linha) => (
            <div
              key={`${linha.rotulo}-${linha.valor}`}
              className="flex min-w-0 max-w-full basis-full items-baseline gap-1 sm:basis-[calc(50%-0.5rem)]"
            >
              <dt className="shrink-0 text-label-sm text-on-surface-variant">{linha.rotulo}</dt>
              <dd className="min-w-0 break-words text-on-surface" title={linha.valor}>
                {textoExibicaoHistorico(linha.valor)}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      {notas.map((nota) => (
        <p key={nota.slice(0, 40)} className="text-body-sm leading-snug text-on-surface-variant">
          {textoExibicaoHistorico(nota)}
        </p>
      ))}
    </div>
  );
}

function EventoHistoricoCard({ evento }: { evento: EventoHistoricoUnidade }) {
  const { status } = extrairStatusResultado(evento.resultado);
  const origem = rotuloOrigem[evento.origem];
  const ator = evento.ator?.trim() ? textoExibicaoHistorico(evento.ator) : "";
  const metaOrigem = ator ? `origem: ${origem} · ${ator}` : `origem: ${origem}`;
  const titulo = textoExibicaoHistorico(evento.titulo);

  return (
    <article className="flex flex-col gap-1 rounded-md border border-border-subtle bg-surface-card px-2.5 py-2 shadow-sm sm:px-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
          <Badge variant={variantTipo[evento.tipo]} className="shrink-0 text-label-sm">
            {rotuloTipo[evento.tipo]}
          </Badge>
          {titulo ? (
            <span className="min-w-0 text-label-sm leading-snug text-on-surface sm:text-label-md">{titulo}</span>
          ) : null}
          {status ? (
            <Badge variant="secondary" className="shrink-0 font-normal text-label-sm">
              {textoExibicaoHistorico(status)}
            </Badge>
          ) : null}
        </div>
        <time
          className="flex shrink-0 items-center gap-0.5 text-label-sm tabular-nums text-on-surface-variant"
          dateTime={evento.dataHora}
        >
          <Calendar className="size-3 shrink-0 opacity-70" strokeWidth={2} aria-hidden />
          <span className="whitespace-nowrap">{formatarData(evento.dataHora)}</span>
        </time>
      </div>
      <p className="text-label-sm leading-snug text-on-surface-variant">{metaOrigem}</p>
      <CorpoEventoHistorico evento={evento} />
    </article>
  );
}

type Props = {
  referencia: HistoricoUnidadeReferencia;
  eventos: EventoHistoricoUnidade[];
  loading?: boolean;
  erro?: string | null;
  secao?: "debito" | "atendimento";
};

export function HistoricoLinhaTempo({ referencia, eventos, loading, erro, secao }: Props) {
  if (loading) {
    return <SkeletonTimeline items={4} label="Carregando linha do tempo" />;
  }
  if (erro) {
    return <p className="text-body-sm text-error">{erro}</p>;
  }

  const eventosFiltrados = eventosDaSecao(eventos, secao);
  const mostrarDebitos = !secao || secao === "debito";
  const mostrarAtendimento = !secao || secao === "atendimento";

  return (
    <div className="flex flex-col gap-md">
      <div className="flex flex-wrap gap-sm">
        {mostrarDebitos ? (
          <>
            <Badge variant="secondary">Situação: {referencia.cobranca.situacao}</Badge>
            {referencia.cobranca.debitosAbertos > 0 ? (
              <Badge variant="error">
                {referencia.cobranca.debitosAbertos} débito(s) · {formatarMoeda(String(referencia.cobranca.valorAberto))}
              </Badge>
            ) : (
              <Badge variant="success">Sem débitos em aberto</Badge>
            )}
          </>
        ) : null}
        {mostrarAtendimento ? (
          <>
            {referencia.cobranca.reResponsavel ? (
              <Badge variant="secondary">RE {referencia.cobranca.reResponsavel}</Badge>
            ) : null}
            <Badge variant="secondary">{referencia.cobranca.totalTentativas} tentativa(s)</Badge>
            {referencia.cobranca.ultimoContato ? (
              <Badge variant="secondary">Último contato: {formatarData(referencia.cobranca.ultimoContato)}</Badge>
            ) : null}
          </>
        ) : null}
      </div>

      {mostrarDebitos && referencia.debitos.length > 0 ? (
        <details className="rounded-lg border border-border-subtle px-md py-sm">
          <summary className="cursor-pointer text-label-md text-on-surface">Débitos da unidade ({referencia.debitos.length})</summary>
          <ul className="mt-sm flex flex-col gap-xs text-body-sm text-on-surface">
            {referencia.debitos.map((item) => (
              <li key={item.id} className="flex flex-wrap justify-between gap-xs border-t border-border-subtle pt-xs first:border-0 first:pt-0">
                <span>
                  {item.referencia} · {item.status}
                </span>
                <span className="tabular-nums text-on-surface-variant">
                  {formatarMoeda(item.valorAtualizado)} · venc. {formatarData(item.dataVencimento)}
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {eventosFiltrados.length === 0 ? (
        <p className="text-body-sm text-on-surface-variant">
          {secao === "debito"
            ? "Nenhum evento de débito registrado para esta unidade."
            : secao === "atendimento"
              ? "Nenhum atendimento registrado para esta unidade."
              : "Nenhum evento registrado para esta unidade."}
        </p>
      ) : (
        <ol
          className="relative flex flex-col gap-2 sm:gap-2.5"
          aria-label={secao === "atendimento" ? "Linha do tempo de atendimento" : "Linha do tempo de débito"}
        >
          <span
            className="pointer-events-none absolute inset-y-0 left-3.5 w-px bg-border-strong"
            aria-hidden
          />
          {eventosFiltrados.map((evento) => (
            <li key={evento.id} className="relative pl-9 sm:pl-10">
              <span
                className={`absolute left-3.5 top-3 flex size-7 -translate-x-1/2 items-center justify-center rounded-full border-2 border-surface-card sm:top-3.5 ${estiloMarcador[evento.tipo]}`}
                aria-hidden
              >
                <Icon icon={iconeMarcador[evento.tipo]} size="sm" className="size-3.5 shrink-0" aria-hidden />
              </span>
              <EventoHistoricoCard evento={evento} />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

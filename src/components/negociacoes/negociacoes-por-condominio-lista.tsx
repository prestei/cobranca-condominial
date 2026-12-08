"use client";

import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { Building2, ChevronDown } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import {
  listGroupAccordionActionColumn12,
  listGroupAccordionChevronClassName,
  listGroupAccordionChevronDesktopClassName,
  listGroupAccordionCondominiumIconClassName,
  listGroupAccordionDesktopHeaderGridClassName,
  listGroupAccordionDesktopToggleSubgridClassName,
  listGroupAccordionPanelClassName,
  listGroupAccordionPanelFooterClassName,
  listGroupAccordionToggleClassName,
} from "@/components/ui/list-group-accordion";
import { PAGE_SIZE, Pagination } from "@/components/ui/pagination";
import { PropostaNegociacaoCard } from "@/components/negociacoes/proposta-negociacao-card";
import {
  formatarMoeda,
  nomeCondominio,
  nomeUnidade,
  nomeUsuario,
  type Cadastros,
  type PropostaNegociacao,
} from "@/data/catalogo";
import type { ResumoAcordo } from "@/lib/acordos/resumo";

export type GrupoPropostasCondominio = {
  condominioId: number;
  nome: string;
  itens: PropostaNegociacao[];
};

export function agruparPropostasPorCondominio(
  itens: PropostaNegociacao[],
  cadastros: Cadastros,
): GrupoPropostasCondominio[] {
  const mapa = new Map<number, PropostaNegociacao[]>();
  for (const item of itens) {
    const lista = mapa.get(item.condominioId) ?? [];
    lista.push(item);
    mapa.set(item.condominioId, lista);
  }

  return [...mapa.entries()]
    .map(([condominioId, lista]) => ({
      condominioId,
      nome: nomeCondominio(condominioId, cadastros),
      itens: [...lista].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)),
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

function GradePropostas({
  itens,
  cadastros,
  resumoPorProposta,
  onSelecionar,
  onEncaminharJuridico,
}: {
  itens: PropostaNegociacao[];
  cadastros: Cadastros;
  resumoPorProposta: Map<string, ResumoAcordo>;
  onSelecionar: (id: string) => void;
  onEncaminharJuridico?: (proposta: PropostaNegociacao) => void;
}) {
  return (
    <div className="grid gap-md min-[768px]:grid-cols-2 min-[1280px]:grid-cols-3">
      {itens.map((item) => (
        <PropostaNegociacaoCard
          key={item.id}
          proposta={item}
          cadastros={cadastros}
          resumo={resumoPorProposta.get(item.id)}
          onClick={() => onSelecionar(item.id)}
          onEncaminharJuridico={onEncaminharJuridico ? () => onEncaminharJuridico(item) : undefined}
        />
      ))}
    </div>
  );
}

function PainelCondominio({
  grupo,
  aberto,
  onToggle,
  cadastros,
  resumoPorProposta,
  onSelecionar,
  onEncaminharJuridico,
}: {
  grupo: GrupoPropostasCondominio;
  aberto: boolean;
  onToggle: () => void;
  cadastros: Cadastros;
  resumoPorProposta: Map<string, ResumoAcordo>;
  onSelecionar: (id: string) => void;
  onEncaminharJuridico?: (proposta: PropostaNegociacao) => void;
}) {
  const painelId = useId();
  const [page, setPage] = useState(1);
  const total = grupo.itens.length;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageItens = useMemo(
    () => grupo.itens.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [grupo.itens, currentPage],
  );
  const emAnalise = grupo.itens.filter((item) => item.status === "Em análise").length;
  const aceitas = grupo.itens.filter((item) => item.status === "Aceita").length;
  const valorCarteira = grupo.itens.reduce((soma, item) => {
    const valor = Number(item.valorProposto);
    return soma + (Number.isFinite(valor) ? valor : 0);
  }, 0);

  useEffect(() => {
    setPage(1);
  }, [grupo.condominioId, total]);

  const tituloResumo = (
    <span className="min-w-0">
      <span className="block truncate font-semibold text-on-surface">{grupo.nome}</span>
      <span className="mt-xs block text-body-sm font-normal text-on-surface-variant">
        {total} proposta{total === 1 ? "" : "s"}
        {emAnalise > 0 ? ` · ${emAnalise} em análise` : ""}
        {aceitas > 0 ? ` · ${aceitas} aceita${aceitas === 1 ? "" : "s"}` : ""}
        {valorCarteira > 0 ? ` · ${formatarMoeda(String(valorCarteira))}` : ""}
      </span>
    </span>
  );

  const chevron = (
    <Icon icon={ChevronDown} size="sm" className={`transition-transform duration-200 ${aberto ? "rotate-180" : ""}`} />
  );

  return (
    <section className="overflow-hidden rounded-lg border border-border-subtle bg-surface-card shadow-card">
      <h3 className="text-label-lg text-on-surface">
        <div className={`hidden min-[768px]:block ${listGroupAccordionDesktopHeaderGridClassName(listGroupAccordionActionColumn12)}`}>
          <button
            type="button"
            className={listGroupAccordionDesktopToggleSubgridClassName}
            aria-expanded={aberto}
            aria-controls={painelId}
            onClick={onToggle}
          >
            <span className="flex min-w-0 items-center gap-sm">
              <span className={listGroupAccordionCondominiumIconClassName} aria-hidden>
                <Icon icon={Building2} size="sm" />
              </span>
              {tituloResumo}
            </span>
            <span
              className={`${listGroupAccordionChevronClassName} ${listGroupAccordionChevronDesktopClassName}`}
              aria-hidden
            >
              {chevron}
            </span>
          </button>
        </div>
        <button
          type="button"
          className={`min-[768px]:hidden ${listGroupAccordionToggleClassName}`}
          aria-expanded={aberto}
          aria-controls={painelId}
          onClick={onToggle}
        >
          <span className="flex min-w-0 items-center gap-sm">
            <span className={listGroupAccordionCondominiumIconClassName} aria-hidden>
              <Icon icon={Building2} size="sm" />
            </span>
            {tituloResumo}
          </span>
          <span className={listGroupAccordionChevronClassName} aria-hidden>
            {chevron}
          </span>
        </button>
      </h3>
      {aberto ? (
        <div
          id={painelId}
          role="region"
          aria-label={`Propostas de ${grupo.nome}`}
          className={listGroupAccordionPanelClassName}
        >
          <div className="px-md md:px-md">
            <GradePropostas
              itens={pageItens}
              cadastros={cadastros}
              resumoPorProposta={resumoPorProposta}
              onSelecionar={onSelecionar}
              onEncaminharJuridico={onEncaminharJuridico}
            />
          </div>
          {total > PAGE_SIZE ? (
            <div className={`mt-md border-t border-border-subtle pt-md ${listGroupAccordionPanelFooterClassName}`}>
              <Pagination page={currentPage} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

type Props = {
  grupos: GrupoPropostasCondominio[];
  cadastros: Cadastros;
  resumoPorProposta: Map<string, ResumoAcordo>;
  emptyState: ReactNode;
  /** Na visão Pendentes, todos os blocos de condomínio começam expandidos. */
  expandirTodos?: boolean;
  onSelecionar: (id: string) => void;
  onEncaminharJuridico?: (proposta: PropostaNegociacao) => void;
};

export function NegociacoesPorCondominioLista({
  grupos,
  cadastros,
  resumoPorProposta,
  emptyState,
  expandirTodos = false,
  onSelecionar,
  onEncaminharJuridico,
}: Props) {
  const [abertos, setAbertos] = useState<Set<number>>(() => new Set());

  useEffect(() => {
    if (grupos.length === 0) {
      setAbertos(new Set());
      return;
    }
    if (expandirTodos) {
      setAbertos(new Set(grupos.map((grupo) => grupo.condominioId)));
      return;
    }
    setAbertos((atual) => {
      if (atual.size > 0) return atual;
      return new Set([grupos[0]!.condominioId]);
    });
  }, [expandirTodos, grupos]);

  if (grupos.length === 0) {
    return <>{emptyState}</>;
  }

  return (
    <div className="flex flex-col gap-lg">
      {grupos.map((grupo) => (
        <PainelCondominio
          key={grupo.condominioId}
          grupo={grupo}
          aberto={abertos.has(grupo.condominioId)}
          onToggle={() => {
            setAbertos((atual) => {
              const next = new Set(atual);
              if (next.has(grupo.condominioId)) next.delete(grupo.condominioId);
              else next.add(grupo.condominioId);
              return next;
            });
          }}
          cadastros={cadastros}
          resumoPorProposta={resumoPorProposta}
          onSelecionar={onSelecionar}
          onEncaminharJuridico={onEncaminharJuridico}
        />
      ))}
    </div>
  );
}

/** Texto de busca em propostas (unidade, condomínio, advogado, status, valor). */
export function propostaCombinaBuscaGeral(item: PropostaNegociacao, cadastros: Cadastros, query: string): boolean {
  if (!query) return true;
  const unidade = nomeUnidade(item.unidadeId, cadastros).toLocaleLowerCase("pt-BR");
  const condominio = nomeCondominio(item.condominioId, cadastros).toLocaleLowerCase("pt-BR");
  const advogado =
    item.advogadoResponsavelId != null
      ? nomeUsuario(item.advogadoResponsavelId, cadastros)
      : "Sem advogado";
  const haystack = `${unidade} ${condominio} ${advogado} ${item.status} ${item.valorProposto}`.toLocaleLowerCase(
    "pt-BR",
  );
  return haystack.includes(query);
}
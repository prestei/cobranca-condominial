"use client";

import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { Building2, ChevronDown } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import {
  listGroupAccordionChevronClassName,
  listGroupAccordionToggleClassName,
} from "@/components/ui/list-group-accordion";
import {
  negociacoesPropostasGradeClassName,
  negociacoesPropostasGradeWrapClassName,
  negociacoesPropostasPainelClassName,
  negociacoesPropostasPainelFooterClassName,
} from "@/components/negociacoes/negociacoes-propostas-layout";

const negociacoesGrupoToggleClassName = `${listGroupAccordionToggleClassName} !py-sm`;
import { PAGE_SIZE, Pagination, paginacaoUmCondominio } from "@/components/ui/pagination";
import { abrirSomente, usePaginaUmGrupo } from "@/hooks/use-pagina-um-grupo";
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
  resumoPorProposta: Map<number, ResumoAcordo>;
  onSelecionar: (id: number) => void;
  onEncaminharJuridico?: (proposta: PropostaNegociacao) => void;
}) {
  return (
    <div className={negociacoesPropostasGradeClassName}>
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
  resumoPorProposta: Map<number, ResumoAcordo>;
  onSelecionar: (id: number) => void;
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
        <button
          type="button"
          className={negociacoesGrupoToggleClassName}
          aria-expanded={aberto}
          aria-controls={painelId}
          onClick={onToggle}
        >
          <span
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-container text-on-primary-container"
            aria-hidden
          >
            <Icon icon={Building2} size="sm" />
          </span>
          <span className="min-w-0 flex-1">{tituloResumo}</span>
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
          className={negociacoesPropostasPainelClassName}
        >
          <div className={negociacoesPropostasGradeWrapClassName}>
            <GradePropostas
              itens={pageItens}
              cadastros={cadastros}
              resumoPorProposta={resumoPorProposta}
              onSelecionar={onSelecionar}
              onEncaminharJuridico={onEncaminharJuridico}
            />
          </div>
          {total > PAGE_SIZE ? (
            <div className={negociacoesPropostasPainelFooterClassName}>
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
  resumoPorProposta: Map<number, ResumoAcordo>;
  emptyState: ReactNode;
  /** Na visão Pendentes, todos os blocos de condomínio começam expandidos. */
  expandirTodos?: boolean;
  onSelecionar: (id: number) => void;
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
  const pagina = usePaginaUmGrupo(grupos);
  const visiveis = pagina.visiveis;
  const [abertos, setAbertos] = useState<Set<number>>(() => new Set());

  const grupoVisivelId = visiveis[0]?.condominioId;
  useEffect(() => {
    setAbertos(abrirSomente(grupoVisivelId));
  }, [grupoVisivelId]);

  if (grupos.length === 0) {
    return <>{emptyState}</>;
  }

  return (
    <div className="flex flex-col gap-lg">
      {visiveis.map((grupo) => (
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
      {pagina.total > 0 ? (
        <Pagination
          page={pagina.page}
          total={pagina.total}
          pageCount={pagina.pageCount}
          onPageChange={pagina.setPage}
          itemLabel={pagina.total === 1 ? "condomínio" : "condomínios"}
          {...paginacaoUmCondominio}
        />
      ) : null}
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
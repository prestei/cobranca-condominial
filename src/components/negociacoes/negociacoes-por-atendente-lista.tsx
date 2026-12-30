"use client";

import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { ChevronDown, User } from "lucide-react";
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
import { PAGE_SIZE, Pagination, paginacaoUmNegociador } from "@/components/ui/pagination";
import { abrirSomente, usePaginaUmGrupo } from "@/hooks/use-pagina-um-grupo";
import { PropostaNegociacaoCard } from "@/components/negociacoes/proposta-negociacao-card";
import {
  formatarMoeda,
  nomeCondominio,
  type Cadastros,
  type PropostaNegociacao,
} from "@/data/catalogo";
import { identificadorColaboradorPorId } from "@/lib/colaboradores/re";
import type { ResumoAcordo } from "@/lib/acordos/resumo";

const negociacoesGrupoToggleClassName = `${listGroupAccordionToggleClassName} !py-sm`;

export type GrupoPropostasAtendente = {
  atendenteId: number;
  nome: string;
  itens: PropostaNegociacao[];
};

function rotuloNegociadorGrupo(
  atendenteId: number,
  itens: PropostaNegociacao[],
  cadastros: Cadastros,
): string {
  if (atendenteId === 0) return "Sem responsável";
  const daCarteira = identificadorColaboradorPorId(atendenteId, cadastros);
  if (daCarteira !== "—") return daCarteira;
  for (const proposta of itens) {
    const autor = identificadorColaboradorPorId(proposta.usuarioId, cadastros);
    if (autor !== "—") return autor;
  }
  return `Negociador #${atendenteId}`;
}

function mapaAtendenteCarteiraVigente(cadastros: Cadastros): Map<number, number> {
  const mapa = new Map<number, number>();
  for (const item of cadastros.atribuicoesCobranca) {
    if (!item.encerradoEm) {
      mapa.set(item.unidadeId, item.atendenteId);
    }
  }
  return mapa;
}

export function agruparPropostasPorAtendente(
  itens: PropostaNegociacao[],
  cadastros: Cadastros,
): GrupoPropostasAtendente[] {
  const atendentePorUnidade = mapaAtendenteCarteiraVigente(cadastros);
  const mapa = new Map<number, PropostaNegociacao[]>();

  for (const item of itens) {
    const atendenteId = atendentePorUnidade.get(item.unidadeId) ?? 0;
    const lista = mapa.get(atendenteId) ?? [];
    lista.push(item);
    mapa.set(atendenteId, lista);
  }

  return [...mapa.entries()]
    .map(([atendenteId, lista]) => ({
      atendenteId,
      nome: rotuloNegociadorGrupo(atendenteId, lista, cadastros),
      itens: [...lista].sort((a, b) => {
        const condo = nomeCondominio(a.condominioId, cadastros).localeCompare(
          nomeCondominio(b.condominioId, cadastros),
          "pt-BR",
        );
        if (condo !== 0) return condo;
        return b.criadoEm.localeCompare(a.criadoEm);
      }),
    }))
    .sort((a, b) => {
      if (a.atendenteId === 0) return 1;
      if (b.atendenteId === 0) return -1;
      return a.nome.localeCompare(b.nome, "pt-BR");
    });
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

function PainelAtendente({
  grupo,
  aberto,
  onToggle,
  cadastros,
  resumoPorProposta,
  onSelecionar,
  onEncaminharJuridico,
}: {
  grupo: GrupoPropostasAtendente;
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
  }, [grupo.atendenteId, total]);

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
            <Icon icon={User} size="sm" />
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
  grupos: GrupoPropostasAtendente[];
  cadastros: Cadastros;
  resumoPorProposta: Map<number, ResumoAcordo>;
  emptyState: ReactNode;
  expandirTodos?: boolean;
  onSelecionar: (id: number) => void;
  onEncaminharJuridico?: (proposta: PropostaNegociacao) => void;
};

export function NegociacoesPorAtendenteLista({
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

  const grupoVisivelId = visiveis[0]?.atendenteId;
  useEffect(() => {
    setAbertos(abrirSomente(grupoVisivelId));
  }, [grupoVisivelId]);

  if (grupos.length === 0) {
    return <>{emptyState}</>;
  }

  return (
    <div className="flex flex-col gap-lg">
      {visiveis.map((grupo) => (
        <PainelAtendente
          key={grupo.atendenteId}
          grupo={grupo}
          aberto={abertos.has(grupo.atendenteId)}
          onToggle={() => {
            setAbertos((atual) => {
              const next = new Set(atual);
              if (next.has(grupo.atendenteId)) next.delete(grupo.atendenteId);
              else next.add(grupo.atendenteId);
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
          itemLabel={pagina.total === 1 ? "negociador" : "negociadores"}
          {...paginacaoUmNegociador}
        />
      ) : null}
    </div>
  );
}
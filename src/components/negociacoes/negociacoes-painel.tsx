"use client";

import { useMemo, useState } from "react";
import { Briefcase, CalendarX2, CircleCheck, Clock, Handshake, ListChecks, TriangleAlert, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { EncaminhamentoJuridicoSheet } from "@/components/juridico/encaminhamento-juridico-sheet";
import {
  NegociacoesPorCondominioLista,
  type GrupoPropostasCondominio,
} from "@/components/negociacoes/negociacoes-por-condominio-lista";
import {
  NegociacoesPorAtendenteLista,
  type GrupoPropostasAtendente,
} from "@/components/negociacoes/negociacoes-por-atendente-lista";
import { NegociacoesVisaoListagemTabs } from "@/components/negociacoes/negociacoes-visao-listagem-tabs";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import {
  nomeCondominio,
  statusPropostaNegociacao,
  type Cadastros,
  type PropostaNegociacao,
} from "@/data/catalogo";
import { usePermissao } from "@/hooks/use-permissao";
import type { ResumoAcordo } from "@/lib/acordos/resumo";
import { resolverPerfilOperacional } from "@/lib/perfil-operacional";

type Metricas = {
  total: number;
  emAnalise: number;
  aceitas: number;
  parcelasVencidas: number;
  acordosComDescumprimento: number;
  etapasPendentes: number;
};

type Props = {
  cadastros: Cadastros;
  metricas: Metricas;
  resumoPorProposta: Map<number, ResumoAcordo>;
  selecionadaId: number | null;
  onSelecionar: (id: number | null) => void;
  onRecarregar: () => void;
  erro?: string;
  status: string;
  onStatusChange: (value: string) => void;
  visao: "condominio" | "atendente";
  onVisaoChange: (value: "condominio" | "atendente") => void;
  gruposCondominio: GrupoPropostasCondominio[];
  gruposAtendente: GrupoPropostasAtendente[];
};

function FaixaIndicador({
  rotulo,
  valor,
  destaque,
  icon,
  iconClassName,
}: {
  rotulo: string;
  valor: string;
  destaque?: boolean;
  icon: LucideIcon;
  iconClassName: string;
}) {
  return (
    <div
      className={[
        "flex min-w-[7.5rem] flex-1 items-center gap-sm rounded-lg px-md py-sm",
        destaque ? "bg-error-container/15" : "bg-surface-subtle",
      ].join(" ")}
    >
      <div
        className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${iconClassName}`}
        aria-hidden
      >
        <Icon icon={icon} size="sm" />
      </div>
      <div className="flex min-w-0 flex-col gap-xs">
        <span className="text-metric tabular-nums text-on-surface">{valor}</span>
        <span className="text-body-sm leading-snug text-on-surface-variant">{rotulo}</span>
      </div>
    </div>
  );
}

export function NegociacoesPainel({
  cadastros,
  metricas,
  resumoPorProposta,
  selecionadaId,
  onSelecionar,
  onRecarregar,
  erro,
  status,
  onStatusChange,
  visao,
  onVisaoChange,
  gruposCondominio,
  gruposAtendente,
}: Props) {
  const { pode, permissoes } = usePermissao();
  const perfil = useMemo(() => resolverPerfilOperacional(permissoes), [permissoes]);
  const visaoGeral = pode("usuarios", "criar");
  const visaoAtiva = visaoGeral ? visao : "condominio";
  const visaoAdvogado = perfil === "advogado";
  const podeEncaminharJuridico = !visaoAdvogado && pode("juridico", "criar");
  const [juridicoContexto, setJuridicoContexto] = useState<{
    unidadeId: number;
    condominioId: number;
    tituloUnidade: string;
    tituloCondominio: string;
  } | null>(null);

  const metricValor = (n: number) => String(n).padStart(2, "0");

  function abrirJuridico(proposta: PropostaNegociacao) {
    const unidade = cadastros.unidades.find((item) => item.id === proposta.unidadeId);
    setJuridicoContexto({
      unidadeId: proposta.unidadeId,
      condominioId: proposta.condominioId,
      tituloUnidade: unidade?.identificacao?.trim() || "—",
      tituloCondominio: nomeCondominio(proposta.condominioId, cadastros),
    });
  }

  function selecionarChip(novoStatus: string) {
    onStatusChange(novoStatus);
  }

  const emptyPropostas = (
    <EmptyState
      icon={<Icon icon={Handshake} size="md" />}
      title={
        status === "quitadas"
          ? "Nenhuma negociação quitada"
          : status === "pendentes"
            ? "Nenhuma negociação pendente"
            : "Nenhuma proposta"
      }
      description={
        status === "quitadas"
          ? "Acordos com saldo zerado por pagamentos confirmados aparecem aqui."
          : status === "pendentes"
            ? "Não há propostas em aberto no seu escopo."
            : "Altere o status no topo ou registre uma nova tratativa."
      }
    />
  );

  return (
    <div className="flex flex-col gap-lg">
      <section className="overflow-hidden rounded-xl border border-border-subtle bg-gradient-to-br from-primary-fixed/35 via-surface-card to-surface-card shadow-card">
        <div className="flex flex-col gap-md p-lg min-[768px]:flex-row min-[768px]:items-center min-[768px]:justify-between">
          <div className="flex items-center gap-md">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary-container/15 text-primary-container">
              <Icon icon={Handshake} size="lg" />
            </div>
            <div>
              <p className="text-label-sm uppercase tracking-wide text-on-surface-variant">Centro de negociações</p>
              <h2 className="text-headline-sm text-on-surface">Propostas e acompanhamento de acordos</h2>
            </div>
          </div>
          <div className="flex flex-wrap gap-sm">
            <Button
              type="button"
              size="sm"
              variant={status === "pendentes" ? "primary" : "secondary"}
              onClick={() => selecionarChip("pendentes")}
            >
              Pendentes
            </Button>
            {statusPropostaNegociacao.map((item) => (
              <Button
                key={item}
                type="button"
                size="sm"
                variant={status === item ? "primary" : "secondary"}
                onClick={() => selecionarChip(item)}
              >
                {item}
              </Button>
            ))}
            <Button
              type="button"
              size="sm"
              variant={status === "quitadas" ? "primary" : "secondary"}
              onClick={() => selecionarChip("quitadas")}
            >
              Quitadas
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap gap-sm border-t border-border-subtle bg-surface-card/80 px-lg py-md">
          <FaixaIndicador
            rotulo="Propostas na carteira"
            valor={metricValor(metricas.total)}
            icon={Briefcase}
            iconClassName="bg-primary-fixed/50 text-primary-container"
          />
          <FaixaIndicador
            rotulo="Em análise"
            valor={metricValor(metricas.emAnalise)}
            icon={Clock}
            iconClassName="bg-tertiary-fixed/40 text-tertiary-container"
          />
          <FaixaIndicador
            rotulo="Acordos ativos"
            valor={metricValor(metricas.aceitas)}
            icon={CircleCheck}
            iconClassName="bg-badge-success-subtle text-badge-success-emphasis"
          />
          <FaixaIndicador
            rotulo="Parcelas vencidas"
            valor={metricValor(metricas.parcelasVencidas)}
            destaque
            icon={CalendarX2}
            iconClassName="bg-error-container/25 text-error"
          />
          <FaixaIndicador
            rotulo="Risco de descumprimento"
            valor={metricValor(metricas.acordosComDescumprimento)}
            destaque
            icon={TriangleAlert}
            iconClassName="bg-error-container/25 text-error"
          />
          <FaixaIndicador
            rotulo="Etapas pendentes"
            valor={metricValor(metricas.etapasPendentes)}
            destaque={metricas.etapasPendentes > 0}
            icon={ListChecks}
            iconClassName="bg-badge-secondary-subtle text-badge-secondary-emphasis"
          />
        </div>
      </section>

      {erro ? <p className="text-body-sm text-error">{erro}</p> : null}

      <Tabs
        value={visaoAtiva}
        onValueChange={(value) => {
          if (!visaoGeral) return;
          onVisaoChange(value as "condominio" | "atendente");
        }}
        defaultValue={visaoGeral ? "atendente" : "condominio"}
        className="flex flex-col gap-md"
      >
        <div className="border-b border-border-subtle">
          <NegociacoesVisaoListagemTabs
            className="min-w-0 w-full"
            value={visaoAtiva}
            onValueChange={onVisaoChange}
            mostrarPorAtendente={visaoGeral}
          />
        </div>

        <TabsContent value="atendente" className="flex flex-col gap-md !bg-transparent !p-0">
          <NegociacoesPorAtendenteLista
            grupos={gruposAtendente}
            cadastros={cadastros}
            resumoPorProposta={resumoPorProposta}
            emptyState={emptyPropostas}
            expandirTodos={status === "pendentes"}
            onSelecionar={(id) => onSelecionar(id)}
            onEncaminharJuridico={podeEncaminharJuridico ? abrirJuridico : undefined}
          />
        </TabsContent>

        <TabsContent value="condominio" className="flex flex-col gap-md !bg-transparent !p-0">
          <NegociacoesPorCondominioLista
            grupos={gruposCondominio}
            cadastros={cadastros}
            resumoPorProposta={resumoPorProposta}
            emptyState={emptyPropostas}
            expandirTodos={status === "pendentes"}
            onSelecionar={(id) => onSelecionar(id)}
            onEncaminharJuridico={podeEncaminharJuridico ? abrirJuridico : undefined}
          />
        </TabsContent>
      </Tabs>

      <EncaminhamentoJuridicoSheet
        unidadeId={juridicoContexto?.unidadeId ?? null}
        condominioId={juridicoContexto?.condominioId ?? null}
        tituloUnidade={juridicoContexto?.tituloUnidade}
        tituloCondominio={juridicoContexto?.tituloCondominio}
        onClose={() => setJuridicoContexto(null)}
        onSalvo={() => {
          onRecarregar();
        }}
      />
    </div>
  );
}

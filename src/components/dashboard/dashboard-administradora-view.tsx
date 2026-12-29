"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  BarChart3,
  Building2,
  CalendarDays,
  ChevronDown,
  PieChart,
  Trophy,
  Users,
} from "lucide-react";
import {
  GraficoBarras,
  GraficoRosca,
  tomPorIndice,
  type TomGrafico,
} from "@/components/ui/charts";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { tituloInicio } from "@/data/catalogo";
import type { DashboardAdministradora } from "@/shared/types/dashboard";
import { periodPresets, rotuloPeriodo, type PeriodPreset, type PeriodValue } from "@/lib/periodo";
import {
  PainelGrafico,
  dinheiro,
  percentual,
} from "@/components/dashboard/dashboard-shared";

type Props = {
  dados: DashboardAdministradora;
  chaveGrafico: string;
  nomeUsuario: string;
  periodo: PeriodValue;
  onPeriodoChange: (value: PeriodValue) => void;
  filtrosQuery?: string;
};

function percentualDuasCasas(valor: number | null | undefined) {
  if (valor == null || !Number.isFinite(valor)) return "—";
  return `${valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
}

const corTomLegenda: Record<TomGrafico, string> = {
  navy: "var(--color-primary-container)",
  brass: "var(--color-brass)",
  settled: "var(--color-status-settled)",
  pending: "var(--color-status-pending)",
  critical: "var(--color-status-critical)",
  mist: "var(--color-inverse-primary)",
};

export function DashboardAdministradoraView({
  dados,
  chaveGrafico,
  nomeUsuario,
  periodo,
  onPeriodoChange,
}: Props) {
  const router = useRouter();
  const [periodoAberto, setPeriodoAberto] = useState(false);
  const ind = dados.indicadores;
  const grupoLider = useMemo(
    () => [...dados.porGrupo].sort((a, b) => b.valor - a.valor)[0],
    [dados.porGrupo],
  );

  const totalFaixas = ind.ateLimite + ind.acimaLimite;
  const pctAteLimite = totalFaixas > 0 ? (ind.ateLimite / totalFaixas) * 100 : null;
  const pctAcimaLimite = totalFaixas > 0 ? (ind.acimaLimite / totalFaixas) * 100 : null;

  const vazioGrafico = (
    <EmptyState icon={<Icon icon={BarChart3} size="lg" />} title="Sem dados" description="Não há valores para exibir no momento." />
  );

  const presetsResumo = periodPresets.filter((item) => ["7", "30", "mes", "anterior"].includes(item.id));

  return (
    <div className="flex flex-col gap-lg">
      <header className="flex flex-wrap items-end justify-between gap-md pb-xs">
        <div className="min-w-0">
          <h1 className="text-headline-lg font-bold leading-none text-on-surface">
            <span aria-hidden="true" className="mr-1.5">
              👋
            </span>
            {tituloInicio(nomeUsuario)}!
          </h1>
          <p className="mt-xs max-w-2xl text-body-sm leading-snug text-on-surface-variant">
            Aqui está um resumo da sua operação hoje.
          </p>
        </div>
        <div className="relative z-20">
          <button
            type="button"
            className="inline-flex items-center gap-sm rounded-full border border-border-subtle bg-surface-card px-md py-sm text-body-sm font-semibold text-on-surface shadow-card"
            aria-expanded={periodoAberto}
            aria-haspopup="listbox"
            onClick={() => setPeriodoAberto((aberto) => !aberto)}
          >
            <Icon icon={CalendarDays} size="sm" className="text-primary-container" />
            {rotuloPeriodo(periodo)}
            <Icon icon={ChevronDown} size="sm" className="text-on-surface-variant" />
          </button>
          {periodoAberto ? (
            <ul
              className="absolute right-0 top-full z-30 mt-xs min-w-[12rem] overflow-hidden rounded-xl border border-border-subtle bg-surface-card py-xs shadow-modal"
              role="listbox"
              aria-label="Período do resumo"
            >
              {presetsResumo.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={periodo.preset === item.id}
                    className={[
                      "flex w-full px-md py-sm text-left text-body-sm transition-colors",
                      periodo.preset === item.id
                        ? "bg-primary-fixed/50 font-semibold text-on-surface"
                        : "text-on-surface-variant hover:bg-surface-subtle hover:text-on-surface",
                    ].join(" ")}
                    onClick={() => {
                      onPeriodoChange({ preset: item.id as PeriodPreset, de: "", ate: "" });
                      setPeriodoAberto(false);
                    }}
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </header>

      <section aria-label="Inadimplência" className="flex flex-col gap-5">
        <div className="grid grid-cols-1 gap-5 min-[1024px]:grid-cols-2">
          <PainelGrafico
            icone={BarChart3}
            titulo="Inadimplência por tempo"
            descricao="Quanto do total em aberto se concentra em cada faixa."
          >
            <GraficoRosca
              chave={chaveGrafico}
              vazio={vazioGrafico}
              tamanho="grande"
              centro="100%"
              legenda={dinheiro(ind.totalAtualizado)}
              legendaComPercentualEmDestaque
              fatias={[
                {
                  nome: `Até ${dados.limiteDias} dias`,
                  valor: ind.ateLimite,
                  detalhe: percentualDuasCasas(pctAteLimite),
                  tom: "navy",
                },
                {
                  nome: `Acima de ${dados.limiteDias} dias`,
                  valor: ind.acimaLimite,
                  detalhe: percentualDuasCasas(pctAcimaLimite),
                  tom: "brass",
                },
              ]}
            />
          </PainelGrafico>
          <PainelGrafico
            icone={PieChart}
            titulo="Inadimplência por motivo"
            descricao="Condomínios, taxas, acordos e outros."
          >
            <div className="flex flex-1 flex-col gap-lg min-[640px]:flex-row min-[640px]:items-center min-[640px]:justify-between">
              <GraficoRosca
                chave={`${chaveGrafico}-grupos`}
                vazio={vazioGrafico}
                tamanho="grande"
                semLegenda
                centro={grupoLider && grupoLider.valor > 0 ? percentual(grupoLider.percentual) : "—"}
                legenda="Valor coberto"
                fatias={dados.porGrupo
                  .filter((linha) => linha.valor > 0)
                  .map((linha, indice) => ({
                    nome: linha.nome,
                    valor: linha.valor,
                    detalhe: percentualDuasCasas(linha.percentual),
                    tom: tomPorIndice(indice),
                  }))}
              />
              <ul className="flex w-full min-w-0 flex-1 flex-col gap-md">
                {dados.porGrupo
                  .filter((linha) => linha.valor > 0)
                  .map((linha, indice) => {
                    const tom = tomPorIndice(indice);
                    return (
                    <li
                      key={linha.nome}
                      className="grid grid-cols-[minmax(0,1.2fr)_auto_auto] items-center gap-md"
                    >
                      <span className="flex min-w-0 items-center gap-sm">
                        <span
                          className="size-2 shrink-0 rounded-full"
                          style={{ backgroundColor: corTomLegenda[tom] }}
                        />
                        <span className="truncate text-body-sm text-on-surface-variant">{linha.nome}</span>
                      </span>
                      <span className="shrink-0 text-body-sm tabular-nums text-on-surface-variant">
                        {dinheiro(linha.valor)}
                      </span>
                      <span className="shrink-0 text-body-sm font-medium tabular-nums text-on-surface">
                        {percentualDuasCasas(linha.percentual)}
                      </span>
                    </li>
                    );
                  })}
              </ul>
            </div>
          </PainelGrafico>
        </div>
      </section>

      <section aria-label="Desempenho da equipe" className="flex flex-col gap-5">
        <div className="grid grid-cols-1 gap-5 min-[1024px]:grid-cols-2">
          <PainelGrafico icone={Building2} titulo="Condomínios com mais débito" descricao="Onde o valor em aberto está concentrado.">
            <GraficoBarras
              chave={`${chaveGrafico}-ranking`}
              vazio={vazioGrafico}
              itens={dados.rankingCondominio.map((linha) => ({
                nome: linha.nome,
                valor: linha.valor,
                detalhe: dinheiro(linha.valor),
              }))}
            />
          </PainelGrafico>
          <PainelGrafico
            icone={Trophy}
            titulo="Ranking de negociadores"
            descricao={`No período: ${rotuloPeriodo(periodo).toLowerCase()}.`}
            acao={
              <Button
                size="sm"
                variant="ghost"
                className="gap-xs text-body-sm font-medium text-on-surface-variant"
                onClick={() => router.push("/relatorios?relatorio=produtividade")}
              >
                Ver todos
                <Icon icon={ArrowUpRight} size="sm" />
              </Button>
            }
          >
            {dados.operacao.colaboradores.length === 0 ? (
              vazioGrafico
            ) : (
              <ol className="flex flex-col gap-md">
                {dados.operacao.colaboradores.slice(0, 5).map((linha, indice) => {
                  const taxa = linha.taxaResposta ?? 0;
                  const selo =
                    indice === 0
                      ? "bg-brass text-primary"
                      : indice === 1
                        ? "bg-primary-container text-on-primary"
                        : indice === 2
                          ? "bg-status-pending text-on-primary"
                          : "bg-surface-subtle text-on-surface-variant";
                  return (
                    <li key={linha.usuarioId} className="grid grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-sm">
                      <span className={`flex size-6 items-center justify-center rounded-full text-body-sm font-bold ${selo}`}>
                        {indice + 1}
                      </span>
                      <span className="flex size-8 items-center justify-center rounded-full bg-primary-fixed text-label-md font-bold text-primary-container">
                        {linha.iniciais}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-body-sm font-medium text-on-surface">{linha.nome}</span>
                        <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-surface-subtle">
                          <span className="block h-full rounded-full bg-primary-container" style={{ width: `${Math.min(100, taxa)}%` }} />
                        </span>
                      </span>
                      <span className="text-right">
                        <span className="block text-body-sm font-semibold tabular-nums text-on-surface">{percentual(linha.taxaResposta)}</span>
                        <span className="block text-body-sm tabular-nums text-on-surface-variant">{linha.atendimentos}</span>
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </PainelGrafico>
        </div>

        <PainelGrafico icone={Users} titulo="Detalhamento por negociador">
          {dados.operacao.colaboradores.length === 0 ? (
            vazioGrafico
          ) : (
            <Table aria-label="Detalhamento por negociador" showExport={false} fitContainer containerClassName="border-0 shadow-none">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Negociador</TableHead>
                  <TableHead align="right">Atendimentos</TableHead>
                  <TableHead align="right">Responderam</TableHead>
                  <TableHead align="right">Taxa de resposta</TableHead>
                  <TableHead align="right">Resolvidos</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {dados.operacao.colaboradores.map((linha) => (
                  <TableRow key={linha.usuarioId}>
                    <TableCell>
                      <span className="inline-flex items-center gap-sm">
                        <span className="flex size-8 items-center justify-center rounded-full bg-primary-fixed text-label-md font-bold text-primary-container">
                          {linha.iniciais}
                        </span>
                        {linha.nome}
                      </span>
                    </TableCell>
                    <TableCell align="right" className="tabular-nums">{linha.atendimentos}</TableCell>
                    <TableCell align="right" className="tabular-nums">{linha.respostas}</TableCell>
                    <TableCell align="right">
                      <span className="inline-flex rounded-full bg-[color-mix(in_srgb,var(--color-status-settled)_14%,white)] px-sm py-0.5 text-body-sm font-semibold tabular-nums text-status-settled">
                        {percentual(linha.taxaResposta)}
                      </span>
                    </TableCell>
                    <TableCell align="right" className="tabular-nums">{linha.resolvidos}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </PainelGrafico>
      </section>
    </div>
  );
}
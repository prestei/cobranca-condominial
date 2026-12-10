"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  BarChart3,
  BadgeDollarSign,
  Building2,
  CalendarDays,
  ChevronDown,
  CircleCheck,
  ClipboardList,
  Clock,
  FileText,
  Percent,
  PieChart,
  Trophy,
  Users,
} from "lucide-react";
import { CardMetric, type CardMetricTendencia } from "@/components/ui/card-metric";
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
import { yearMonthFromIso } from "@/lib/condominios/issued-amounts";
import type { DashboardAdministradora, DebitoIndicadores } from "@/shared/types/dashboard";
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

function tendenciaNeutra(): CardMetricTendencia {
  return { direcao: "neutro", texto: "Sem alteração no período" };
}

function rotuloMesAnoDataBase(dataBase: string) {
  const yearMonth = yearMonthFromIso(dataBase);
  if (!yearMonth) return null;
  const [ano, mes] = yearMonth.split("-");
  const nomeMes = new Date(Number(ano), Number(mes) - 1, 1).toLocaleDateString("pt-BR", { month: "short" });
  return `${nomeMes.replace(".", "")}/${ano}`;
}

function tendenciaPercentualValor(ind: DebitoIndicadores, dataBase: string): CardMetricTendencia {
  if (ind.percentualValor != null) return tendenciaNeutra();
  if (ind.valorTotalEmitidoPeriodo != null) return tendenciaNeutra();
  const mes = rotuloMesAnoDataBase(dataBase);
  return {
    direcao: "neutro",
    texto: mes
      ? `Informe o valor emitido em ${mes} (condomínio ou /debitos)`
      : "Informe o valor emitido no mês da data-base",
  };
}

function tendenciaDeVariacao(valor: number | null): CardMetricTendencia {
  if (valor == null || !Number.isFinite(valor)) return tendenciaNeutra();
  if (Math.abs(valor) < 0.05) return tendenciaNeutra();
  const sinal = valor >= 0 ? "+" : "";
  return {
    direcao: valor > 0 ? "subiu" : "desceu",
    texto: `${sinal}${valor.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`,
  };
}

function variacaoPercentual(atual: number, anterior: number | null | undefined) {
  if (anterior == null || anterior <= 0) return null;
  return ((atual - anterior) / anterior) * 100;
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

  const evolucao = dados.evolucaoMensal;
  const mesAtual = evolucao.length > 0 ? evolucao[evolucao.length - 1] : null;
  const mesAnterior = evolucao.length > 1 ? evolucao[evolucao.length - 2] : null;
  const variacaoSaldo = mesAtual && mesAnterior ? variacaoPercentual(mesAtual.saldoAberto, mesAnterior.saldoAberto) : null;

  const valorComMulta = Math.max(0, ind.totalAtualizado - ind.totalOriginal);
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

      <section aria-label="Indicadores de inadimplência" className="flex flex-col gap-5">
        <div className="grid grid-cols-1 gap-5 min-[720px]:grid-cols-2 min-[1100px]:grid-cols-3">
          <CardMetric
            variant="resumo"
            iconClassName="bg-[color-mix(in_srgb,var(--color-status-settled)_14%,white)] text-status-settled"
            icon={<Icon icon={BadgeDollarSign} size="md" className="text-status-settled" />}
            rotulo="Total em aberto"
            valor={dinheiro(ind.totalAtualizado)}
            tendencia={tendenciaDeVariacao(variacaoSaldo)}
            onClick={() => router.push("/debitos")}
          />
          <CardMetric
            variant="resumo"
            iconClassName="bg-primary-fixed/50 text-primary-container"
            icon={<Icon icon={FileText} size="md" className="text-primary-container" />}
            rotulo="Em dias em multa"
            valor={dinheiro(valorComMulta > 0 ? valorComMulta : ind.totalOriginal)}
            tendencia={tendenciaNeutra()}
            onClick={() => router.push("/debitos")}
          />
          <CardMetric
            variant="resumo"
            iconClassName="bg-[color-mix(in_srgb,var(--color-status-pending)_18%,white)] text-status-pending"
            icon={<Icon icon={Clock} size="md" className="text-status-pending" />}
            rotulo={`Atraso de até ${dados.limiteDias} dias`}
            valor={dinheiro(ind.ateLimite)}
            tendencia={tendenciaNeutra()}
            onClick={() => router.push("/debitos")}
          />
          <CardMetric
            variant="resumo"
            iconClassName="bg-primary-fixed/50 text-primary-container"
            icon={<Icon icon={ClipboardList} size="md" className="text-primary-container" />}
            rotulo="Cobranças ativas"
            valor={dados.fila.emCobranca}
            tendencia={{
              direcao: "neutro",
              texto:
                dados.fila.retornosHoje === 1
                  ? "1 retorno previsto para hoje"
                  : `${dados.fila.retornosHoje} retornos previstos para hoje`,
            }}
            onClick={() => router.push("/atendimentos")}
          />
          <CardMetric
            variant="resumo"
            iconClassName="bg-gold-subtle text-brass"
            icon={<Icon icon={Percent} size="md" className="text-brass" />}
            rotulo="% de inadimplência (valor)"
            valor={percentual(ind.percentualValor)}
            tendencia={tendenciaPercentualValor(ind, dados.dataBase)}
            onClick={() => router.push("/debitos")}
          />
          <CardMetric
            variant="resumo"
            iconClassName="bg-[color-mix(in_srgb,var(--color-status-settled)_14%,white)] text-status-settled"
            icon={<Icon icon={CircleCheck} size="md" className="text-status-settled" />}
            rotulo="% de inadimplência (unidades)"
            valor={percentual(ind.percentualUnidades)}
            tendencia={tendenciaNeutra()}
            onClick={() => router.push("/debitos")}
          />
        </div>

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
            titulo="Ranking de atendentes"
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

        <PainelGrafico icone={Users} titulo="Detalhamento por atendente">
          {dados.operacao.colaboradores.length === 0 ? (
            vazioGrafico
          ) : (
            <Table aria-label="Detalhamento por atendente" showExport={false} fitContainer containerClassName="border-0 shadow-none">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Atendente</TableHead>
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
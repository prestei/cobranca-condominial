"use client";

import type { ReactNode } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  Handshake,
  Home,
  LineChart,
  PieChart,
} from "lucide-react";
import {
  GraficoBarras,
  GraficoLinhasMultiplas,
  GraficoRosca,
  Sparkline,
  type TomGrafico,
} from "@/components/ui/charts";
import { Icon } from "@/components/ui/icon";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ResumoPainelSituacao, SituacaoPainelId } from "@/lib/debitos/painel-situacao";
import type { ResumoPainelUnidade, UnidadePainelId } from "@/lib/debitos/painel-unidade";

const DETALHE_KPI: Record<SituacaoPainelId, string> = {
  em_aberto: "Dívidas pendentes",
  em_negociacao: "Acordos ativos",
  quitadas: "Dívidas pagas",
  prescritas: "Dívidas prescritas",
};

const TOM_FATIA: Record<SituacaoPainelId, TomGrafico> = {
  em_aberto: "critical",
  em_negociacao: "navy",
  quitadas: "settled",
  prescritas: "brass",
};

const ICON_KPI: Record<SituacaoPainelId, typeof AlertTriangle> = {
  em_aberto: AlertTriangle,
  em_negociacao: Handshake,
  quitadas: Clock,
  prescritas: FileText,
};

const FUNDO_KPI: Record<SituacaoPainelId, string> = {
  em_aberto: "border-error-container/30 bg-error-container/20",
  em_negociacao: "border-primary-container/25 bg-primary-fixed/30",
  quitadas: "border-status-settled/25 bg-status-settled/10",
  prescritas: "border-brass/25 bg-gold-subtle/40",
};

const ICON_FUNDO: Record<SituacaoPainelId, string> = {
  em_aberto: "bg-error-container text-status-critical",
  em_negociacao: "bg-primary-fixed/50 text-primary-container",
  quitadas: "bg-status-settled/15 text-status-settled",
  prescritas: "bg-gold-subtle text-brass",
};

const DETALHE_KPI_UNIDADE: Record<UnidadePainelId, string> = {
  em_aberto: "Unidades devedoras",
  em_negociacao: "Unidades em acordo",
  em_dia: "Unidades em dia",
  quitada: "Unidades quitadas",
};

const TOM_FATIA_UNIDADE: Record<UnidadePainelId, TomGrafico> = {
  em_aberto: "critical",
  em_negociacao: "navy",
  em_dia: "settled",
  quitada: "brass",
};

const ICON_KPI_UNIDADE: Record<UnidadePainelId, typeof AlertTriangle> = {
  em_aberto: AlertTriangle,
  em_negociacao: Handshake,
  em_dia: Home,
  quitada: CheckCircle2,
};

const FUNDO_KPI_UNIDADE: Record<UnidadePainelId, string> = {
  em_aberto: "border-error-container/30 bg-error-container/20",
  em_negociacao: "border-primary-container/25 bg-primary-fixed/30",
  em_dia: "border-status-settled/25 bg-status-settled/10",
  quitada: "border-brass/25 bg-gold-subtle/40",
};

const ICON_FUNDO_UNIDADE: Record<UnidadePainelId, string> = {
  em_aberto: "bg-error-container text-status-critical",
  em_negociacao: "bg-primary-fixed/50 text-primary-container",
  em_dia: "bg-status-settled/15 text-status-settled",
  quitada: "bg-gold-subtle text-brass",
};

function percentual(valor: number) {
  return `${valor.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

const formatarPercentualGrafico = (valor: number) =>
  `${valor.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

const OPCOES_GRAFICO_EVOLUCAO_PERCENTUAL = {
  mostrarEixoY: true,
  escalaEixo: "percentual" as const,
  serieMedia: "Em aberto",
  serieDestaque: "Em aberto",
  gradienteAreaPrimaria: true,
  legendaCompacta: true,
  formatarEixoY: (valor: number) =>
    `${valor.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%`,
  formatarValorDestaque: formatarPercentualGrafico,
  formatarValorSerie: formatarPercentualGrafico,
};

const OPCOES_GRAFICO_EVOLUCAO_CONTAGEM = {
  mostrarEixoY: true,
  serieMedia: "Com débito vencido",
  serieDestaque: "Com débito vencido",
  gradienteAreaPrimaria: true,
  formatarEixoY: (valor: number) =>
    valor.toLocaleString("pt-BR", { maximumFractionDigits: 0 }),
};

function TituloGraficoPainel({ icone, titulo, subtitulo }: { icone: typeof LineChart; titulo: string; subtitulo: string }) {
  return (
    <div className="flex flex-col gap-xs">
      <div className="flex items-center gap-sm">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-fixed/35 text-primary-container">
          <Icon icon={icone} size="sm" />
        </span>
        <h3 className="text-label-lg text-on-surface">{titulo}</h3>
      </div>
      <p className="text-body-sm text-on-surface-variant">{subtitulo}</p>
    </div>
  );
}

function CartaoGraficoPainel({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full min-w-0 flex-1 flex-col gap-md rounded-xl border border-border-subtle/80 bg-surface-container-low/60 p-md shadow-card sm:p-lg">
      {children}
    </div>
  );
}

function AreaGraficoPainel({ children }: { children: ReactNode }) {
  return <div className="flex min-h-[15.5rem] flex-1 flex-col justify-center">{children}</div>;
}

const COR_TENDENCIA_KPI: Record<TomGrafico, string> = {
  critical: "text-status-critical",
  navy: "text-primary-container",
  settled: "text-status-settled",
  brass: "text-brass",
  pending: "text-status-pending",
  mist: "text-on-surface-variant",
};

const GRADIENTE_SPARKLINE_KPI: Record<TomGrafico, string> = {
  critical: "from-transparent to-error-container/30",
  navy: "from-transparent to-primary-fixed/40",
  settled: "from-transparent to-status-settled/25",
  brass: "from-transparent to-gold-subtle",
  pending: "from-transparent to-surface-subtle",
  mist: "from-transparent to-surface-subtle",
};

function IndicadorPercentualKpi({
  percentualParticipacao,
  tom,
}: {
  percentualParticipacao: number | null;
  tom: TomGrafico;
}) {
  if (percentualParticipacao == null) {
    return (
      <span className={`inline-flex min-h-[1.25rem] shrink-0 items-center text-body-sm tabular-nums ${COR_TENDENCIA_KPI[tom]}`}>
        —
      </span>
    );
  }
  return (
    <span
      className={`inline-flex shrink-0 items-center text-body-sm font-medium tabular-nums ${COR_TENDENCIA_KPI[tom]}`}
    >
      {percentual(percentualParticipacao)}
    </span>
  );
}

function KpiPainelCard<T extends string>({
  id,
  valor,
  detalhe,
  percentualParticipacao,
  serie,
  chave,
  fundo,
  iconFundo,
  Icone,
  tom,
}: {
  id: T;
  valor: number;
  detalhe: string;
  percentualParticipacao: number | null;
  serie: number[];
  chave: string;
  fundo: string;
  iconFundo: string;
  Icone: typeof AlertTriangle;
  tom: TomGrafico;
}) {
  const rotuloAcessivel =
    percentualParticipacao == null
      ? `${detalhe}: ${valor.toLocaleString("pt-BR")}`
      : `${detalhe}: ${valor.toLocaleString("pt-BR")} (${percentual(percentualParticipacao)})`;
  return (
    <article
      className={`flex min-h-[7.25rem] min-w-0 flex-col gap-sm rounded-xl border p-md shadow-card ${fundo}`}
      aria-label={rotuloAcessivel}
    >
      <div className="flex items-start justify-between gap-sm">
        <div className={`flex size-9 shrink-0 items-center justify-center rounded-full ${iconFundo}`}>
          <Icon icon={Icone} size="sm" aria-hidden />
        </div>
        <IndicadorPercentualKpi percentualParticipacao={percentualParticipacao} tom={tom} />
      </div>
      <div className="grid min-w-0 flex-1 grid-cols-1 items-end gap-sm min-[400px]:grid-cols-[minmax(0,1fr)_minmax(5.25rem,42%)] min-[400px]:gap-md">
        <div className="flex min-w-0 flex-col gap-xs">
          <p className="text-metric tabular-nums text-on-surface">{valor.toLocaleString("pt-BR")}</p>
          <p className="text-body-sm text-on-surface-variant">{detalhe}</p>
        </div>
        <div
          className={`relative flex min-h-[3rem] w-full items-end justify-end overflow-hidden rounded-lg bg-gradient-to-b ${GRADIENTE_SPARKLINE_KPI[tom]}`}
        >
          <Sparkline valores={serie} tom={tom} chave={`${chave}-${id}`} className="relative z-[1] h-11 w-full px-xs" />
        </div>
      </div>
    </article>
  );
}

type VisaoGraficoPainel = "situacao" | "unidades" | "faixas";

type Props = {
  chaveGraficos: string;
  vazioGrafico: ReactNode;
  resumo: ResumoPainelSituacao;
  visaoGrafico: VisaoGraficoPainel;
  onVisaoGraficoChange: (visao: VisaoGraficoPainel) => void;
  unidades: {
    resumo: ResumoPainelUnidade;
    subtitulo: string;
  };
  faixas: {
    subtitulo: string;
    itens: Array<{ nome: string; valor: number; detalhe: string; tom: "brass" | "critical" }>;
  };
};

export type { VisaoGraficoPainel };

export function InadimplenciaPainelGraficos({
  chaveGraficos,
  vazioGrafico,
  resumo,
  visaoGrafico,
  onVisaoGraficoChange,
  unidades,
  faixas,
}: Props) {
  const fatiasRosca = resumo.fatias
    .filter((fatia) => fatia.quantidade > 0)
    .map((fatia) => ({
      nome: fatia.nome,
      valor: fatia.quantidade,
      detalhe: fatia.percentual == null ? String(fatia.quantidade) : percentual(fatia.percentual),
      resumo:
        fatia.percentual == null
          ? undefined
          : `${fatia.quantidade} registro(s) · ${percentual(fatia.percentual)}`,
      tom: TOM_FATIA[fatia.id],
    }));

  const evolucaoPercentualTemDado = resumo.evolucao.some(
    (ponto) => ponto.percentualEmAberto != null && ponto.percentualEmAberto > 0,
  );
  const evolucaoContagemTemDado = resumo.evolucao.some(
    (ponto) =>
      ponto.emAberto > 0 ||
      ponto.emNegociacao > 0 ||
      ponto.quitadas > 0 ||
      ponto.prescritas > 0,
  );

  return (
    <section
      className="flex flex-col gap-md rounded-xl border border-border-subtle bg-surface-card p-md shadow-card min-[768px]:p-lg"
      aria-label="Gráficos de inadimplência"
    >
      <Tabs
        value={visaoGrafico}
        onValueChange={(value) => onVisaoGraficoChange(value as VisaoGraficoPainel)}
      >
        <TabsList className="w-full min-[768px]:w-auto">
          <TabsTrigger value="situacao">Por situação</TabsTrigger>
          <TabsTrigger value="unidades">Por unidade</TabsTrigger>
          <TabsTrigger value="faixas">Por faixa de atraso</TabsTrigger>
        </TabsList>

        <TabsContent value="situacao" className="flex flex-col gap-lg !bg-transparent !p-0 pt-md">
          <div className="grid grid-cols-1 gap-lg min-[768px]:grid-cols-2 min-[768px]:items-stretch">
            <CartaoGraficoPainel>
              <TituloGraficoPainel
                icone={LineChart}
                titulo="Evolução da inadimplência"
                subtitulo="% de registros em aberto no recorte · últimos 5 meses até a data-base"
              />
              {evolucaoPercentualTemDado ? (
                <AreaGraficoPainel>
                  <GraficoLinhasMultiplas
                    chave={`${chaveGraficos}-evolucao-situacao`}
                    vazio={vazioGrafico}
                    categorias={resumo.evolucao.map((ponto) => ponto.mesRotulo)}
                    {...OPCOES_GRAFICO_EVOLUCAO_PERCENTUAL}
                    series={[
                      {
                        nome: "Em aberto",
                        valores: resumo.evolucao.map((ponto) => ponto.percentualEmAberto ?? 0),
                        tom: "critical",
                        area: true,
                      },
                    ]}
                  />
                </AreaGraficoPainel>
              ) : (
                vazioGrafico
              )}
            </CartaoGraficoPainel>
            <CartaoGraficoPainel>
              <TituloGraficoPainel
                icone={PieChart}
                titulo="Resumo por situação"
                subtitulo={
                  resumo.totalRegistros > 0
                    ? `${resumo.totalRegistros} registro(s) no recorte filtrado na data-base`
                    : "Sem registros no recorte filtrado"
                }
              />
              {resumo.totalRegistros > 0 ? (
                <AreaGraficoPainel>
                  <GraficoRosca
                    chave={`${chaveGraficos}-situacao`}
                    vazio={vazioGrafico}
                    centro={String(resumo.totalRegistros)}
                    legenda="Registros"
                    legendaComPercentualEmDestaque
                    fatias={fatiasRosca.length > 0 ? fatiasRosca : [{ nome: "—", valor: 1, detalhe: "0", tom: "mist" as const }]}
                  />
                </AreaGraficoPainel>
              ) : (
                vazioGrafico
              )}
            </CartaoGraficoPainel>
          </div>
          <div className="grid grid-cols-1 gap-sm min-[480px]:grid-cols-2 min-[1024px]:grid-cols-4">
            {resumo.kpis.map((kpi) => (
              <KpiPainelCard
                key={kpi.id}
                id={kpi.id}
                valor={kpi.valor}
                detalhe={DETALHE_KPI[kpi.id]}
                percentualParticipacao={kpi.percentualParticipacao}
                serie={kpi.seriePercentual}
                chave={chaveGraficos}
                fundo={FUNDO_KPI[kpi.id]}
                iconFundo={ICON_FUNDO[kpi.id]}
                Icone={ICON_KPI[kpi.id]}
                tom={TOM_FATIA[kpi.id]}
              />
            ))}
          </div>
        </TabsContent>

        <TabsContent value="unidades" className="flex flex-col gap-lg !bg-transparent !p-0 pt-md">
          <div className="grid grid-cols-1 gap-lg min-[768px]:grid-cols-2 min-[768px]:items-stretch">
            <CartaoGraficoPainel>
              <TituloGraficoPainel
                icone={LineChart}
                titulo="Evolução da inadimplência por unidade"
                subtitulo={unidades.subtitulo}
              />
              {unidades.resumo.evolucao.some(
                (ponto) =>
                  ponto.emAberto > 0 ||
                  ponto.emNegociacao > 0 ||
                  ponto.emDia > 0 ||
                  ponto.quitada > 0,
              ) ? (
                <AreaGraficoPainel>
                  <GraficoLinhasMultiplas
                    chave={`${chaveGraficos}-evolucao-unidades`}
                    vazio={vazioGrafico}
                    categorias={unidades.resumo.evolucao.map((ponto) => ponto.mesRotulo)}
                    {...OPCOES_GRAFICO_EVOLUCAO_CONTAGEM}
                    series={[
                    {
                      nome: "Com débito vencido",
                      valores: unidades.resumo.evolucao.map(
                        (ponto) => ponto.emAberto + ponto.emNegociacao,
                      ),
                      tom: "critical",
                      area: true,
                    },
                    {
                      nome: "Sem débito vencido",
                      valores: unidades.resumo.evolucao.map((ponto) => ponto.emDia),
                      tom: "settled",
                    },
                    {
                      nome: "Quitada",
                      valores: unidades.resumo.evolucao.map((ponto) => ponto.quitada),
                      tom: "brass",
                    },
                  ]}
                  />
                </AreaGraficoPainel>
              ) : (
                vazioGrafico
              )}
            </CartaoGraficoPainel>
            <CartaoGraficoPainel>
              <TituloGraficoPainel
                icone={PieChart}
                titulo="Resumo por unidade"
                subtitulo={
                  unidades.resumo.totalUnidades > 0
                    ? `${unidades.resumo.totalUnidades} unidade(s) no recorte filtrado na data-base`
                    : "Sem unidades no recorte filtrado"
                }
              />
              {unidades.resumo.totalUnidades > 0 ? (
                <AreaGraficoPainel>
                  <GraficoRosca
                    chave={`${chaveGraficos}-unidades`}
                    vazio={vazioGrafico}
                    centro={String(unidades.resumo.totalUnidades)}
                    legenda="Unidades"
                    legendaComPercentualEmDestaque
                    fatias={
                    unidades.resumo.fatias.filter((fatia) => fatia.quantidade > 0).length > 0
                      ? unidades.resumo.fatias
                          .filter((fatia) => fatia.quantidade > 0)
                          .map((fatia) => ({
                            nome: fatia.nome,
                            valor: fatia.quantidade,
                            detalhe: fatia.percentual == null ? String(fatia.quantidade) : percentual(fatia.percentual),
                            resumo:
                              fatia.percentual == null
                                ? undefined
                                : `${fatia.quantidade} unidade(s) · ${percentual(fatia.percentual)}`,
                            tom: TOM_FATIA_UNIDADE[fatia.id],
                          }))
                      : [{ nome: "—", valor: 1, detalhe: "0", tom: "mist" as const }]
                    }
                  />
                </AreaGraficoPainel>
              ) : (
                vazioGrafico
              )}
            </CartaoGraficoPainel>
          </div>
          <div className="grid grid-cols-1 gap-sm min-[480px]:grid-cols-2 min-[1024px]:grid-cols-4">
            {unidades.resumo.kpis.map((kpi) => (
              <KpiPainelCard
                key={kpi.id}
                id={kpi.id}
                valor={kpi.valor}
                detalhe={DETALHE_KPI_UNIDADE[kpi.id]}
                percentualParticipacao={kpi.percentualParticipacao}
                serie={kpi.seriePercentual}
                chave={`${chaveGraficos}-unidades`}
                fundo={FUNDO_KPI_UNIDADE[kpi.id]}
                iconFundo={ICON_FUNDO_UNIDADE[kpi.id]}
                Icone={ICON_KPI_UNIDADE[kpi.id]}
                tom={TOM_FATIA_UNIDADE[kpi.id]}
              />
            ))}
          </div>
        </TabsContent>

        <TabsContent value="faixas" className="!bg-transparent !p-0 pt-md">
          <div className="flex min-w-0 flex-col gap-md">
            <div>
              <h3 className="text-label-lg text-on-surface">Valor por faixa de atraso</h3>
              <p className="mt-xs text-body-sm text-on-surface-variant">{faixas.subtitulo}</p>
            </div>
            <GraficoBarras chave={`${chaveGraficos}-faixas`} vazio={vazioGrafico} itens={faixas.itens} />
          </div>
        </TabsContent>
      </Tabs>
    </section>
  );
}
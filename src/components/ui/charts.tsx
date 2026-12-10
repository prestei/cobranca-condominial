"use client";

import { useEffect, useId, useState } from "react";
import type { ReactNode } from "react";
import { escalaEixoYContagem, escalaEixoYPercentagem } from "@/lib/charts/axis-scale";

export type TomGrafico = "navy" | "brass" | "settled" | "pending" | "critical" | "mist";

const preenchimento: Record<TomGrafico, string> = {
  navy: "bg-primary-container",
  brass: "bg-brass",
  settled: "bg-status-settled",
  pending: "bg-status-pending",
  critical: "bg-status-critical",
  mist: "bg-inverse-primary",
};

const preenchimentoSvg: Record<TomGrafico, string> = {
  navy: "fill-primary-container",
  brass: "fill-brass",
  settled: "fill-status-settled",
  pending: "fill-status-pending",
  critical: "fill-status-critical",
  mist: "fill-inverse-primary",
};

const traco: Record<TomGrafico, string> = {
  navy: "stroke-primary-container",
  brass: "stroke-brass",
  settled: "stroke-status-settled",
  pending: "stroke-status-pending",
  critical: "stroke-status-critical",
  mist: "stroke-inverse-primary",
};

/** Cores explícitas no SVG — classes Tailwind de `stroke` nem sempre aplicam em `<path>`. */
const corTracoSvg: Record<TomGrafico, string> = {
  navy: "var(--color-primary-container)",
  brass: "var(--color-brass)",
  settled: "var(--color-status-settled)",
  pending: "var(--color-status-pending)",
  critical: "var(--color-status-critical)",
  mist: "var(--color-inverse-primary)",
};

const corPreenchimentoSvg: Record<TomGrafico, string> = {
  navy: "var(--color-primary-container)",
  brass: "var(--color-brass)",
  settled: "var(--color-status-settled)",
  pending: "var(--color-status-pending)",
  critical: "var(--color-status-critical)",
  mist: "var(--color-inverse-primary)",
};

const tons: TomGrafico[] = ["navy", "brass", "settled", "pending", "critical", "mist"];

export function tomPorIndice(indice: number): TomGrafico {
  return tons[indice % tons.length] ?? "navy";
}

function casa(valor: number) {
  return Math.round(valor * 100) / 100;
}

function useProgresso(chave: string) {
  const [progresso, setProgresso] = useState(0);

  useEffect(() => {
    const reduzir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduzir) {
      setProgresso(1);
      return;
    }

    let quadro = 0;
    const inicio = performance.now();
    const passo = (agora: number) => {
      const t = Math.min(1, (agora - inicio) / 900);
      setProgresso(1 - (1 - t) ** 3);
      if (t < 1) quadro = requestAnimationFrame(passo);
    };

    setProgresso(0);
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [chave]);

  return progresso;
}

function avanco(progresso: number, indice: number) {
  return Math.min(1, Math.max(0, progresso * 1.2 - indice * 0.045));
}

function ListaOculta({ itens }: { itens: Array<{ nome: string; detalhe: string }> }) {
  return (
    <ul className="sr-only">
      {itens.map((item, indice) => (
        <li key={`${item.nome}-${indice}`}>
          {item.nome}: {item.detalhe}
        </li>
      ))}
    </ul>
  );
}

export function GraficoBarras({
  itens,
  vazio,
  chave,
}: {
  itens: Array<{ nome: string; valor: number; detalhe: string; tom?: TomGrafico }>;
  vazio: ReactNode;
  chave: string;
}) {
  const progresso = useProgresso(chave);
  const maximo = Math.max(...itens.map((item) => item.valor), 0);
  if (itens.length === 0 || maximo <= 0) return vazio;

  return (
    <div>
      <ul className="flex flex-col gap-md" aria-hidden="true">
        {itens.map((item, indice) => {
          const largura = item.valor <= 0 ? 0 : Math.max(2, (item.valor / maximo) * 100) * avanco(progresso, indice);
          return (
            <li key={`${item.nome}-${indice}`} className="flex flex-col gap-xs" title={`${item.nome}: ${item.detalhe}`}>
              <div className="flex items-baseline justify-between gap-sm">
                <span className="truncate text-body-md text-on-surface">{item.nome}</span>
                <span className="shrink-0 text-body-sm tabular-nums text-on-surface-variant">{item.detalhe}</span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-surface-subtle">
                <div className={`h-full rounded-full ${preenchimento[item.tom ?? "navy"]}`} style={{ width: `${casa(largura)}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
      <ListaOculta itens={itens.map((item) => ({ nome: item.nome, detalhe: item.detalhe }))} />
    </div>
  );
}

export function GraficoColunasAgrupadas({
  grupos,
  series,
  vazio,
  chave,
}: {
  grupos: Array<{ nome: string; valores: number[] }>;
  series: Array<{ nome: string; tom?: TomGrafico }>;
  vazio: ReactNode;
  chave: string;
}) {
  const progresso = useProgresso(chave);
  const maximo = Math.max(...grupos.flatMap((grupo) => grupo.valores), 0);
  if (grupos.length === 0 || maximo <= 0) return vazio;

  return (
    <div className="flex flex-col gap-md">
      <p className="flex flex-wrap gap-md text-body-sm text-on-surface-variant">
        {series.map((item, indice) => (
          <span key={item.nome} className="inline-flex items-center gap-xs">
            <span className={`size-2.5 rounded-full ${preenchimento[item.tom ?? tomPorIndice(indice)]}`} />
            {item.nome}
          </span>
        ))}
      </p>
      <div className="flex h-56 items-end gap-lg overflow-x-auto pb-xs" aria-hidden="true">
        {grupos.map((grupo, indiceGrupo) => (
          <div key={grupo.nome} className="flex min-w-[4.5rem] shrink-0 flex-col items-center gap-xs">
            <div className="flex h-40 w-full items-end justify-center gap-0.5">
              {grupo.valores.map((valor, indiceSerie) => {
                const altura = valor <= 0 ? 0 : Math.max(4, (valor / maximo) * 100) * avanco(progresso, indiceGrupo + indiceSerie * 0.2);
                return (
                  <div
                    key={`${grupo.nome}-${series[indiceSerie]?.nome ?? indiceSerie}`}
                    className={`w-2.5 rounded-t-sm ${preenchimento[series[indiceSerie]?.tom ?? tomPorIndice(indiceSerie)]}`}
                    style={{ height: `${casa(altura)}%` }}
                    title={`${grupo.nome} · ${series[indiceSerie]?.nome ?? ""}: ${valor}`}
                  />
                );
              })}
            </div>
            <span className="max-w-full truncate text-center text-body-sm text-on-surface-variant">{grupo.nome}</span>
          </div>
        ))}
      </div>
      <ListaOculta
        itens={grupos.flatMap((grupo) =>
          grupo.valores.map((valor, indice) => ({
            nome: `${grupo.nome} — ${series[indice]?.nome ?? ""}`,
            detalhe: String(valor),
          })),
        )}
      />
    </div>
  );
}

export function GraficoColunas({
  itens,
  vazio,
  chave,
}: {
  itens: Array<{ nome: string; valor: number; rotulo: string; tom?: TomGrafico }>;
  vazio: ReactNode;
  chave: string;
}) {
  const progresso = useProgresso(chave);
  const maximo = Math.max(...itens.map((item) => item.valor), 0);
  if (itens.length === 0 || maximo <= 0) return vazio;

  return (
    <div>
      <div className="flex h-56 items-end gap-md overflow-x-auto pb-xs" aria-hidden="true">
        {itens.map((item, indice) => {
          const altura = item.valor <= 0 ? 0 : Math.max(6, (item.valor / maximo) * 100) * avanco(progresso, indice);
          return (
            <div key={`${item.nome}-${indice}`} className="flex w-16 shrink-0 flex-col items-center gap-xs" title={`${item.nome}: ${item.rotulo}`}>
              <span className="max-w-full truncate text-center text-body-sm tabular-nums text-on-surface">{item.rotulo}</span>
              <div className="flex h-40 w-full items-end">
                <div className={`w-full rounded-t-md ${preenchimento[item.tom ?? "navy"]}`} style={{ height: `${casa(altura)}%` }} />
              </div>
              <span className="line-clamp-2 w-full text-center text-body-sm text-on-surface-variant">{item.nome}</span>
            </div>
          );
        })}
      </div>
      <ListaOculta itens={itens.map((item) => ({ nome: item.nome, detalhe: item.rotulo }))} />
    </div>
  );
}

export function GraficoEmpilhado({
  itens,
  vazio,
  chave,
  legenda,
}: {
  itens: Array<{ nome: string; ate: number; acima: number; detalhe: string }>;
  vazio: ReactNode;
  chave: string;
  legenda?: { ate: string; acima: string };
}) {
  const progresso = useProgresso(chave);
  const maximo = Math.max(...itens.map((item) => item.ate + item.acima), 0);
  const rotulos = legenda ?? { ate: "Até 60 dias", acima: "Acima de 60 dias" };

  return (
    <div className="flex flex-col gap-md">
      <p className="flex flex-wrap gap-md text-body-sm text-on-surface-variant">
        <span className="inline-flex items-center gap-xs">
          <span className="size-2.5 rounded-full bg-brass" />
          {rotulos.ate}
        </span>
        <span className="inline-flex items-center gap-xs">
          <span className="size-2.5 rounded-full bg-primary-container" />
          {rotulos.acima}
        </span>
      </p>
      {itens.length === 0 || maximo <= 0 ? (
        vazio
      ) : (
        <ul className="flex flex-col gap-md">
          {itens.map((item, indice) => {
            const soma = item.ate + item.acima;
            const largura = (soma / maximo) * 100 * avanco(progresso, indice);
            const parteAte = soma > 0 ? (item.ate / soma) * 100 : 0;
            return (
              <li key={`${item.nome}-${indice}`} className="flex flex-col gap-xs" title={`${item.nome}: ${item.detalhe}`}>
                <div className="flex items-baseline justify-between gap-sm">
                  <span className="truncate text-body-md text-on-surface">{item.nome}</span>
                  <span className="shrink-0 text-body-sm tabular-nums text-on-surface-variant">{item.detalhe}</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-surface-subtle">
                  <div className="flex h-full" style={{ width: `${casa(largura)}%` }}>
                    <div className="h-full bg-brass" style={{ width: `${casa(parteAte)}%` }} />
                    <div className="h-full bg-primary-container" style={{ width: `${casa(100 - parteAte)}%` }} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function GraficoRosca({
  fatias,
  centro,
  legenda,
  vazio,
  chave,
  semLegenda = false,
  legendaComPercentualEmDestaque = false,
  tamanho = "padrao",
}: {
  fatias: Array<{ nome: string; valor: number; detalhe: string; tom?: TomGrafico; resumo?: string }>;
  centro: string;
  legenda: string;
  vazio: ReactNode;
  chave: string;
  semLegenda?: boolean;
  /** Valor principal à direita na legenda (ex.: 72,4%); detalhe secundário fica no title da linha. */
  legendaComPercentualEmDestaque?: boolean;
  tamanho?: "padrao" | "grande";
}) {
  const progresso = useProgresso(chave);
  const ativas = fatias.filter((fatia) => fatia.valor > 0);
  const total = ativas.reduce((soma, fatia) => soma + fatia.valor, 0);
  if (ativas.length === 0 || total <= 0) return vazio;

  const grande = tamanho === "grande";
  const raio = grande ? 62 : 54;
  const espessura = grande ? 10 : 16;
  const circunferencia = casa(2 * Math.PI * raio);
  const folga = ativas.length > 1 ? (grande ? 3 : 6) : 0;
  let percorrido = 0;

  return (
    <div
      className={
        semLegenda
          ? "flex shrink-0 flex-col items-center"
          : "flex w-full flex-col items-center gap-lg min-[640px]:flex-row min-[640px]:items-center min-[640px]:justify-between min-[640px]:gap-xl"
      }
    >
      <svg
        viewBox="0 0 176 176"
        className={`shrink-0 ${grande ? "size-[13rem]" : "size-[11.5rem]"}`}
        role="img"
        aria-label={`${legenda}: ${centro}`}
      >
        <g transform="rotate(-90 88 88)">
          <circle cx="88" cy="88" r={raio} className="fill-none stroke-surface-subtle" strokeWidth={espessura} />
          {ativas.map((fatia, indice) => {
            const bruto = casa((fatia.valor / total) * circunferencia);
            const comprimento = casa(Math.max(0, bruto - folga) * progresso);
            const deslocamento = percorrido + folga / 2;
            percorrido = casa(percorrido + bruto);
            return (
              <circle
                key={fatia.nome}
                cx="88"
                cy="88"
                r={raio}
                fill="none"
                strokeWidth={espessura}
                strokeLinecap="round"
                className={traco[fatia.tom ?? tomPorIndice(indice)]}
                strokeDasharray={`${comprimento} ${circunferencia}`}
                strokeDashoffset={-deslocamento}
              />
            );
          })}
        </g>
        <text
          x="88"
          y={legenda ? 82 : 94}
          textAnchor="middle"
          className={`fill-on-surface font-sans tabular-nums ${grande ? "text-[22px] font-semibold" : "text-[22px] font-bold"}`}
        >
          {centro}
        </text>
        {legenda ? (
          <text x="88" y="106" textAnchor="middle" className="fill-on-surface-variant font-sans text-[12px]">
            {legenda}
          </text>
        ) : null}
      </svg>
      {semLegenda ? null : (
        <ul className="flex w-full min-w-0 flex-1 flex-col gap-sm min-[640px]:max-w-[16rem] min-[640px]:gap-md">
          {fatias.map((fatia, indice) => (
            <li
              key={fatia.nome}
              className="flex items-center justify-between gap-md"
              title={legendaComPercentualEmDestaque ? (fatia.resumo ?? `${fatia.nome}: ${fatia.detalhe}`) : undefined}
            >
              <span className="flex min-w-0 items-center gap-sm">
                <span className={`size-2 shrink-0 rounded-full ${preenchimento[fatia.tom ?? tomPorIndice(indice)]}`} />
                <span className="truncate text-body-sm text-on-surface-variant">{fatia.nome}</span>
              </span>
              <span
                className={`shrink-0 tabular-nums ${
                  legendaComPercentualEmDestaque
                    ? "text-body-md font-medium text-on-surface"
                    : "text-body-sm text-on-surface-variant"
                }`}
              >
                {fatia.detalhe}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Barras (eixo esquerdo) + linha com pontos (eixo direito) — resumo do período na home. */
export function GraficoMisto({
  itens,
  barras,
  linha,
  vazio,
  chave,
}: {
  itens: Array<{ nome: string; barra: number; linha: number; rotuloBarra: string; rotuloLinha: string }>;
  barras: { nome: string; tom?: TomGrafico };
  linha: { nome: string; tom?: TomGrafico };
  vazio: ReactNode;
  chave: string;
}) {
  const progresso = useProgresso(chave);
  const maxBarra = Math.max(...itens.map((item) => item.barra), 0);
  const maxLinha = Math.max(...itens.map((item) => item.linha), 0);
  if (itens.length === 0 || (maxBarra <= 0 && maxLinha <= 0)) return vazio;

  const largura = 640;
  const altura = 220;
  const margem = { topo: 20, direita: 28, base: 36, esquerda: 36 };
  const internoLargura = largura - margem.esquerda - margem.direita;
  const internoAltura = altura - margem.topo - margem.base;
  const faixa = Math.max(internoLargura / itens.length, 1);
  const barraLargura = Math.min(28, faixa * 0.45);
  const tomBarra = barras.tom ?? "settled";
  const tomLinha = linha.tom ?? "navy";

  const pontos = itens.map((item, indice) => {
    const cx = margem.esquerda + faixa * indice + faixa / 2;
    const alturaBarra =
      item.barra <= 0 || maxBarra <= 0
        ? 0
        : Math.max(4, (item.barra / maxBarra) * internoAltura) * avanco(progresso, indice);
    const yLinha =
      maxLinha <= 0
        ? margem.topo + internoAltura
        : margem.topo + internoAltura - (item.linha / maxLinha) * internoAltura * progresso;
    return { ...item, cx: casa(cx), alturaBarra: casa(alturaBarra), yLinha: casa(yLinha) };
  });

  const pathLinha = pontos
    .map((ponto, indice) => `${indice === 0 ? "M" : "L"} ${ponto.cx.toFixed(1)} ${ponto.yLinha.toFixed(1)}`)
    .join(" ");
  const base = margem.topo + internoAltura;

  return (
    <div className="flex flex-col gap-md">
      <p className="flex flex-wrap gap-md text-body-sm text-on-surface-variant">
        <span className="inline-flex items-center gap-xs">
          <span className={`size-2.5 rounded-full ${preenchimento[tomBarra]}`} />
          {barras.nome}
        </span>
        <span className="inline-flex items-center gap-xs">
          <span className={`size-2.5 rounded-full ${preenchimento[tomLinha]}`} />
          {linha.nome}
        </span>
      </p>
      <svg viewBox={`0 0 ${largura} ${altura}`} className="h-56 w-full" role="img" aria-label={`${barras.nome} e ${linha.nome}`}>
        {[0.25, 0.5, 0.75, 1].map((marca) => {
          const y = margem.topo + internoAltura * (1 - marca);
          return (
            <line
              key={marca}
              x1={margem.esquerda}
              x2={largura - margem.direita}
              y1={y}
              y2={y}
              className="stroke-border-subtle"
              strokeWidth="1"
              strokeDasharray="4 4"
            />
          );
        })}
        {pontos.map((ponto) => (
          <rect
            key={`b-${ponto.nome}`}
            x={ponto.cx - barraLargura / 2}
            y={base - ponto.alturaBarra}
            width={barraLargura}
            height={ponto.alturaBarra}
            rx="4"
            className={preenchimentoSvg[tomBarra]}
          >
            <title>{`${ponto.nome} · ${barras.nome}: ${ponto.rotuloBarra}`}</title>
          </rect>
        ))}
        {maxLinha > 0 ? (
          <>
            <path
              d={pathLinha}
              fill="none"
              className={traco[tomLinha]}
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {pontos.map((ponto) => (
              <circle
                key={`l-${ponto.nome}`}
                cx={ponto.cx}
                cy={ponto.yLinha}
                r="4.5"
                className={`fill-surface-card ${traco[tomLinha]}`}
                strokeWidth="2.5"
              >
                <title>{`${ponto.nome} · ${linha.nome}: ${ponto.rotuloLinha}`}</title>
              </circle>
            ))}
          </>
        ) : null}
        {pontos.map((ponto) => (
          <text
            key={`t-${ponto.nome}`}
            x={ponto.cx}
            y={altura - 10}
            textAnchor="middle"
            className="fill-on-surface-variant font-sans text-[11px]"
          >
            {ponto.nome}
          </text>
        ))}
      </svg>
      <ListaOculta
        itens={itens.flatMap((item) => [
          { nome: `${item.nome} — ${barras.nome}`, detalhe: item.rotuloBarra },
          { nome: `${item.nome} — ${linha.nome}`, detalhe: item.rotuloLinha },
        ])}
      />
    </div>
  );
}

export function GraficoLinha({
  itens,
  vazio,
  chave,
}: {
  itens: Array<{ nome: string; valor: number; rotulo: string }>;
  vazio: ReactNode;
  chave: string;
}) {
  const progresso = useProgresso(chave);
  const maximo = Math.max(...itens.map((item) => item.valor), 0);
  if (itens.length === 0 || maximo <= 0) return vazio;

  const largura = 640;
  const altura = 200;
  const margem = { topo: 16, direita: 16, base: 32, esquerda: 16 };
  const internoLargura = largura - margem.esquerda - margem.direita;
  const internoAltura = altura - margem.topo - margem.base;
  const pontos = itens.map((item, indice) => {
    const x = margem.esquerda + (itens.length === 1 ? internoLargura / 2 : (indice / (itens.length - 1)) * internoLargura);
    const y = margem.topo + internoAltura - (item.valor / maximo) * internoAltura * progresso;
    return { ...item, x: casa(x), y: casa(y) };
  });
  const linha = pontos.map((ponto, indice) => `${indice === 0 ? "M" : "L"} ${ponto.x.toFixed(1)} ${ponto.y.toFixed(1)}`).join(" ");
  const base = margem.topo + internoAltura;
  const area = `${linha} L ${pontos[pontos.length - 1]?.x.toFixed(1)} ${base} L ${pontos[0]?.x.toFixed(1)} ${base} Z`;

  return (
    <div>
      <svg viewBox={`0 0 ${largura} ${altura}`} className="h-52 w-full" role="img" aria-label="Evolução dos valores em aberto por referência">
        <path d={area} className="fill-primary-container opacity-10" />
        <path d={linha} fill="none" className="stroke-primary-container" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
        {pontos.map((ponto) => (
          <g key={ponto.nome}>
            <circle cx={ponto.x} cy={ponto.y} r="4.5" className="fill-surface-card stroke-brass" strokeWidth="2.5" />
            <text x={ponto.x} y={altura - 8} textAnchor="middle" className="fill-on-surface-variant font-sans text-[11px]">
              {ponto.nome}
            </text>
          </g>
        ))}
      </svg>
      <ListaOculta itens={itens.map((item) => ({ nome: item.nome, detalhe: item.rotulo }))} />
    </div>
  );
}

type SerieLinha = {
  nome: string;
  valores: number[];
  tom?: TomGrafico;
  /** Preenche área sob a linha (só a primeira série costuma usar). */
  area?: boolean;
};

export function GraficoLinhasMultiplas({
  categorias,
  series,
  vazio,
  chave,
  mostrarEixoY = false,
  formatarEixoY,
  serieMedia,
  serieDestaque,
  gradienteAreaPrimaria = false,
  escalaEixo = "contagem",
  formatarValorDestaque,
  formatarValorSerie,
  legendaCompacta = false,
}: {
  categorias: string[];
  series: SerieLinha[];
  vazio: ReactNode;
  chave: string;
  mostrarEixoY?: boolean;
  formatarEixoY?: (valor: number) => string;
  /** Nome da série cuja média aritmética vira linha tracejada (legenda “Média do período”). */
  serieMedia?: string;
  /** Callout no último ponto da série indicada. */
  serieDestaque?: string;
  /** Gradiente suave sob a primeira série com `area: true`. */
  gradienteAreaPrimaria?: boolean;
  escalaEixo?: "contagem" | "percentual";
  /** Rótulo do destaque no último ponto (padrão: mesmo formatador do eixo Y). */
  formatarValorDestaque?: (valor: number) => string;
  /** Legenda sem caixa, alinhada ao layout compacto do painel. */
  legendaCompacta?: boolean;
  /** Formato dos valores na lista acessível e no tooltip (padrão: string do número). */
  formatarValorSerie?: (valor: number) => string;
}) {
  const progresso = useProgresso(chave);
  const gradienteId = useId().replace(/:/g, "");
  const valorMaximoDados = Math.max(...series.flatMap((item) => item.valores), 0);
  if (categorias.length === 0 || series.length === 0 || valorMaximoDados <= 0) return vazio;

  const { teto: maximo, marcas: marcasEixoY } = mostrarEixoY
    ? escalaEixo === "percentual"
      ? escalaEixoYPercentagem(valorMaximoDados, 4)
      : escalaEixoYContagem(valorMaximoDados, 4)
    : { teto: valorMaximoDados, marcas: [] as number[] };

  const largura = 640;
  const altura = 240;
  const margem = {
    topo: 28,
    direita: 20,
    base: 40,
    esquerda: mostrarEixoY ? (escalaEixo === "percentual" ? 52 : 48) : 36,
  };
  const internoLargura = largura - margem.esquerda - margem.direita;
  const internoAltura = altura - margem.topo - margem.base;
  const base = margem.topo + internoAltura;
  const passo = categorias.length === 1 ? 0 : internoLargura / (categorias.length - 1);
  const rotuloEixo = formatarEixoY ?? ((valor: number) => String(Math.round(valor)));
  const rotuloDestaque = formatarValorDestaque ?? rotuloEixo;
  const rotuloSerie = formatarValorSerie ?? ((valor: number) => String(valor));

  const linhas = series.map((serie) => {
    const pontos = categorias.map((_, indice) => {
      const x = margem.esquerda + passo * indice;
      const valor = serie.valores[indice] ?? 0;
      const y =
        maximo <= 0
          ? base
          : margem.topo + internoAltura - (valor / maximo) * internoAltura * progresso;
      return { x: casa(x), y: casa(y), valor };
    });
    const path = pontos
      .map((ponto, indice) => `${indice === 0 ? "M" : "L"} ${ponto.x.toFixed(1)} ${ponto.y.toFixed(1)}`)
      .join(" ");
    const area =
      serie.area && pontos.length > 0
        ? `${path} L ${pontos[pontos.length - 1]?.x.toFixed(1)} ${base} L ${pontos[0]?.x.toFixed(1)} ${base} Z`
        : null;
    return { serie, pontos, path, area };
  });

  const serieMediaRef = serieMedia ? series.find((item) => item.nome === serieMedia) : undefined;
  const mediaValor =
    serieMediaRef && serieMediaRef.valores.length > 0
      ? serieMediaRef.valores.reduce((soma, valor) => soma + valor, 0) / serieMediaRef.valores.length
      : null;
  const yMedia =
    mediaValor != null && maximo > 0
      ? casa(margem.topo + internoAltura - (mediaValor / maximo) * internoAltura * progresso)
      : null;

  const destaqueLinha = serieDestaque ? linhas.find((item) => item.serie.nome === serieDestaque) : undefined;
  const ultimoDestaque = destaqueLinha?.pontos[destaqueLinha.pontos.length - 1];

  const areaComGradiente = gradienteAreaPrimaria ? linhas.find((item) => item.area) : undefined;
  const tomGradiente = areaComGradiente?.serie.tom ?? "navy";
  const corGradiente = corPreenchimentoSvg[tomGradiente];

  const marcasGrade =
    marcasEixoY.length > 0
      ? marcasEixoY
      : [0, maximo].filter((valor, indice, lista) => valor === lista[0] || indice > 0);

  const legendaItens = (
    <>
      {series.map((item, indice) => (
        <span key={item.nome} role="listitem" className="inline-flex min-w-0 items-center gap-xs">
          <span className={`size-2.5 shrink-0 rounded-full ${preenchimento[item.tom ?? tomPorIndice(indice)]}`} />
          <span className="truncate">{item.nome}</span>
        </span>
      ))}
      {yMedia != null && serieMedia ? (
        <span role="listitem" className="inline-flex min-w-0 items-center gap-xs">
          <span className="h-0 w-4 shrink-0 border-t border-dashed border-on-surface-variant/70" aria-hidden="true" />
          Média do período
        </span>
      ) : null}
    </>
  );

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-md">
      {legendaCompacta ? (
        <div
          className="flex flex-wrap items-center justify-center gap-x-lg gap-y-sm text-body-sm text-on-surface-variant"
          role="list"
          aria-label="Legenda do gráfico"
        >
          {legendaItens}
        </div>
      ) : (
        <div
          className="rounded-lg border border-border-subtle/70 bg-surface-subtle/50 px-md py-sm"
          role="list"
          aria-label="Legenda do gráfico"
        >
          <p className="grid grid-cols-1 gap-x-md gap-y-sm text-body-sm text-on-surface-variant min-[480px]:grid-cols-2">
            {legendaItens}
          </p>
        </div>
      )}
      <svg viewBox={`0 0 ${largura} ${altura}`} className="h-[15.5rem] w-full min-w-0" role="img" aria-label="Evolução por situação">
        {areaComGradiente ? (
          <defs>
            <linearGradient id={gradienteId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={corGradiente} stopOpacity="0.32" />
              <stop offset="100%" stopColor={corGradiente} stopOpacity="0.03" />
            </linearGradient>
          </defs>
        ) : null}
        {marcasGrade.map((valorMarca) => {
          const proporcao = maximo <= 0 ? 0 : valorMarca / maximo;
          const y = margem.topo + internoAltura * (1 - proporcao);
          return (
            <g key={valorMarca}>
              <line
                x1={margem.esquerda}
                x2={largura - margem.direita}
                y1={y}
                y2={y}
                className="stroke-border-subtle/80"
                strokeWidth="1"
                strokeDasharray={proporcao === 0 || proporcao === 1 ? undefined : "4 5"}
              />
              {mostrarEixoY ? (
                <text
                  x={margem.esquerda - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-on-surface-variant font-sans text-[10px] tabular-nums"
                >
                  {rotuloEixo(valorMarca)}
                </text>
              ) : null}
            </g>
          );
        })}
        {yMedia != null ? (
          <line
            x1={margem.esquerda}
            x2={largura - margem.direita}
            y1={yMedia}
            y2={yMedia}
            className="stroke-on-surface-variant/45"
            strokeWidth="1.5"
            strokeDasharray="6 5"
          />
        ) : null}
        {linhas.map(({ serie, path, area, pontos }) => {
          const tom = serie.tom ?? "navy";
          const usarGradiente = gradienteAreaPrimaria && area && areaComGradiente?.serie.nome === serie.nome;
          return (
            <g key={serie.nome}>
              {area ? (
                <path
                  d={area}
                  fill={usarGradiente ? `url(#${gradienteId})` : undefined}
                  className={usarGradiente ? undefined : `${preenchimentoSvg[tom]} opacity-[0.18]`}
                />
              ) : null}
              <path
                d={path}
                fill="none"
                stroke={corTracoSvg[tom]}
                strokeWidth={serie.area ? "3" : "2.25"}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {pontos.map((ponto, indice) => (
                <circle
                  key={`${serie.nome}-${indice}`}
                  cx={ponto.x}
                  cy={ponto.y}
                  r={serie.area ? "4.5" : "3.5"}
                  fill="var(--color-surface-card)"
                  stroke={corTracoSvg[tom]}
                  strokeWidth={serie.area ? "2.5" : "2"}
                >
                  <title>{`${categorias[indice] ?? ""} · ${serie.nome}: ${rotuloSerie(ponto.valor)}`}</title>
                </circle>
              ))}
            </g>
          );
        })}
        {ultimoDestaque && destaqueLinha ? (
          <g>
            <rect
              x={ultimoDestaque.x - 28}
              y={ultimoDestaque.y - 32}
              width="56"
              height="22"
              rx="6"
              fill={
                destaqueLinha.serie.tom
                  ? corTracoSvg[destaqueLinha.serie.tom ?? "navy"]
                  : "var(--color-primary-container)"
              }
            />
            <text
              x={ultimoDestaque.x}
              y={ultimoDestaque.y - 17}
              textAnchor="middle"
              className="fill-inverse-on-surface font-sans text-[11px] font-semibold tabular-nums"
            >
              {rotuloDestaque(ultimoDestaque.valor)}
            </text>
          </g>
        ) : null}
        {categorias.map((nome, indice) => {
          const x = margem.esquerda + passo * indice;
          const ultimo = categorias.length - 1;
          const ancora = indice === 0 ? "start" : indice === ultimo ? "end" : "middle";
          const xAjustado = indice === 0 ? x + 2 : indice === ultimo ? x - 2 : x;
          return (
            <text
              key={`${nome}-${indice}`}
              x={xAjustado}
              y={altura - 12}
              textAnchor={ancora}
              className="fill-on-surface-variant font-sans text-[11px]"
            >
              {nome}
            </text>
          );
        })}
      </svg>
      <ListaOculta
        itens={categorias.flatMap((nome, indice) =>
          series.map((serie) => ({
            nome: `${nome} — ${serie.nome}`,
            detalhe: rotuloSerie(serie.valores[indice] ?? 0),
          })),
        )}
      />
    </div>
  );
}

export function Sparkline({
  valores,
  tom = "navy",
  chave,
  className,
}: {
  valores: number[];
  tom?: TomGrafico;
  chave: string;
  className?: string;
}) {
  const progresso = useProgresso(chave);
  const maximo = Math.max(...valores, 0);
  const largura = 120;
  const altura = 32;
  const margem = 2;
  if (valores.length === 0) {
    return <div className={`h-8 w-full rounded-sm bg-surface-subtle ${className ?? ""}`} aria-hidden="true" />;
  }
  if (maximo <= 0) {
    const y = altura - margem;
    const path = `M ${margem} ${y} L ${largura - margem} ${y}`;
    return (
      <svg
        viewBox={`0 0 ${largura} ${altura}`}
        className={`h-8 w-full min-w-[5rem] ${className ?? ""}`}
        role="img"
        aria-hidden="true"
      >
        <path
          d={path}
          fill="none"
          className={traco[tom]}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  const internoLargura = largura - margem * 2;
  const internoAltura = altura - margem * 2;
  const passo = valores.length === 1 ? 0 : internoLargura / (valores.length - 1);
  const pontos = valores.map((valor, indice) => {
    const x = margem + passo * indice;
    const y = margem + internoAltura - (valor / maximo) * internoAltura * progresso;
    return `${indice === 0 ? "M" : "L"} ${casa(x).toFixed(1)} ${casa(y).toFixed(1)}`;
  });
  const path = pontos.join(" ");

  return (
    <svg
      viewBox={`0 0 ${largura} ${altura}`}
      className={`h-8 w-full min-w-[5rem] ${className ?? ""}`}
      role="img"
      aria-hidden="true"
    >
      <path d={path} fill="none" className={traco[tom]} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function intensidadeCalor(valor: number, maximo: number) {
  if (valor <= 0 || maximo <= 0) return 0.06;
  return 0.18 + (valor / maximo) * 0.82;
}

export function GraficoCalor({
  celulas,
  dias,
  horas,
  vazio,
  chave,
}: {
  celulas: Array<{ x: number; y: number; v: number }>;
  dias: string[];
  horas: number[];
  vazio: ReactNode;
  chave: string;
}) {
  const progresso = useProgresso(chave);
  const mapa = new Map(celulas.map((celula) => [`${celula.y}-${celula.x}`, celula.v]));
  const maximo = Math.max(...celulas.map((celula) => celula.v), 0);
  if (maximo <= 0) return vazio;

  return (
    <div className="flex flex-col gap-md">
      <div className="overflow-x-auto">
        <div
          className="inline-grid min-w-full gap-1"
          style={{ gridTemplateColumns: `3.5rem repeat(${horas.length}, minmax(2.25rem, 1fr))` }}
          aria-hidden="true"
        >
          <div />
          {horas.map((hora) => (
            <div key={`h-${hora}`} className="pb-xs text-center text-label-sm text-on-surface-variant">
              {hora}h
            </div>
          ))}
          {dias.map((dia, indiceDia) => (
            <div key={dia} className="contents">
              <div className="flex items-center pr-sm text-body-sm font-medium text-on-surface">{dia}</div>
              {horas.map((hora) => {
                const valor = mapa.get(`${indiceDia}-${hora}`) ?? 0;
                const alpha = intensidadeCalor(valor, maximo) * progresso;
                return (
                  <div
                    key={`${indiceDia}-${hora}`}
                    title={`${dia}, ${hora}h — ${valor} atendimento${valor === 1 ? "" : "s"}`}
                    className="aspect-square min-h-7 rounded-sm border border-border-subtle/40 bg-primary-container"
                    style={{ opacity: Math.max(0.08, alpha) }}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <p className="flex flex-wrap items-center gap-sm text-body-sm text-on-surface-variant">
        <span>Menos contatos</span>
        <span className="h-2.5 w-28 rounded-full bg-gradient-to-r from-surface-subtle via-primary-container/40 to-primary-container" />
        <span>Mais contatos</span>
      </p>
      <ListaOculta
        itens={celulas
          .filter((celula) => celula.v > 0)
          .map((celula) => ({
            nome: `${dias[celula.y] ?? ""} ${celula.x}h`,
            detalhe: String(celula.v),
          }))}
      />
    </div>
  );
}

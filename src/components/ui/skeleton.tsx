import type { HTMLAttributes, ReactNode } from "react";

type SkeletonProps = HTMLAttributes<HTMLDivElement>;

/** Bloco base de loading — pulse suave, tokens de superfície. */
export function Skeleton({ className = "", ...props }: SkeletonProps) {
  const fundoPadrao = /\bbg-/.test(className) ? "" : "bg-surface-container";
  return (
    <div
      aria-hidden="true"
      className={`rounded-md motion-safe:animate-pulse ${fundoPadrao} ${className}`.trim()}
      {...props}
    />
  );
}

type SkeletonStatusProps = {
  label?: string;
  className?: string;
  children: ReactNode;
};

/** Wrapper acessível para qualquer composição de skeleton. */
export function SkeletonStatus({ label = "Carregando", className = "", children }: SkeletonStatusProps) {
  return (
    <div role="status" aria-busy="true" aria-live="polite" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

export function SkeletonText({
  lines = 3,
  className = "",
}: {
  lines?: number;
  className?: string;
}) {
  return (
    <div className={`flex flex-col gap-sm ${className}`}>
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton
          key={index}
          className={`h-3.5 ${index === lines - 1 && lines > 1 ? "w-[66%]" : "w-full"}`}
        />
      ))}
    </div>
  );
}

export function SkeletonMetricCard({ className = "" }: { className?: string }) {
  return (
    <div
      className={`flex h-full min-w-0 items-start gap-md rounded-xl border border-border-subtle bg-surface-card p-md shadow-card ${className}`}
    >
      <Skeleton className="size-9 shrink-0 rounded-lg" />
      <div className="flex min-w-0 flex-1 flex-col gap-sm">
        <Skeleton className="h-6 w-16" />
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-3 w-20" />
      </div>
    </div>
  );
}

function SkeletonMetricResumoCard() {
  return (
    <div className="flex h-full w-full min-w-0 flex-col rounded-2xl border border-border-subtle bg-surface-card p-lg shadow-card">
      <div className="flex items-start gap-md">
        <Skeleton className="size-11 shrink-0 rounded-full" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <Skeleton className="h-7 w-28" />
          <Skeleton className="h-3.5 w-36" />
          <Skeleton className="mt-0.5 h-3 w-44" />
        </div>
      </div>
    </div>
  );
}

function SkeletonPainelGraficoHome({
  tipo,
  comAcao,
}: {
  tipo: "rosca" | "barras" | "ranking" | "tabela";
  comAcao?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-lg rounded-2xl border border-border-subtle bg-surface-card p-lg shadow-card">
      <div className="flex items-start justify-between gap-md">
        <div className="flex min-w-0 flex-col gap-xs">
          <Skeleton className="h-5 w-48 max-w-full" />
          <Skeleton className="h-3 w-56 max-w-full" />
        </div>
        {comAcao ? <Skeleton className="hidden h-8 w-24 shrink-0 rounded-md min-[480px]:block" /> : null}
      </div>

      {tipo === "rosca" ? (
        <div className="flex flex-col items-center gap-md min-[640px]:flex-row min-[640px]:items-center min-[640px]:justify-between">
          <Skeleton className="aspect-square size-[13rem] max-w-full shrink-0 rounded-full" />
          <div className="flex w-full min-w-0 flex-col gap-sm min-[640px]:max-w-[12rem]">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="flex items-center gap-sm">
                <Skeleton className="size-2 shrink-0 rounded-full" />
                <Skeleton className="h-3 flex-1" />
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {tipo === "barras" ? (
        <div className="flex flex-col gap-md">
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} className="flex flex-col gap-xs">
              <Skeleton className="h-3 w-32" />
              <Skeleton className="h-2.5 w-full rounded-full" style={{ width: `${88 - index * 12}%` }} />
            </div>
          ))}
        </div>
      ) : null}

      {tipo === "ranking" ? (
        <ul className="flex flex-col gap-sm">
          {Array.from({ length: 5 }, (_, index) => (
            <li key={index} className="flex items-center gap-md py-1">
              <Skeleton className="size-8 shrink-0 rounded-full" />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <Skeleton className="h-3.5 w-36" />
                <Skeleton className="h-3 w-24" />
              </div>
              <Skeleton className="h-4 w-14 shrink-0" />
            </li>
          ))}
        </ul>
      ) : null}

      {tipo === "tabela" ? (
        <SkeletonTable rows={5} cols={4} withStatus={false} />
      ) : null}
    </div>
  );
}

export function SkeletonMetrics({
  count = 4,
  desktopCols = 4,
  className = "",
  label = "Carregando indicadores",
  withStatus = true,
}: {
  count?: number;
  desktopCols?: 2 | 3 | 4 | 5;
  className?: string;
  label?: string;
  withStatus?: boolean;
}) {
  const desktopColsClass: Record<2 | 3 | 4 | 5, string> = {
    2: "min-[768px]:grid-cols-2",
    3: "min-[768px]:grid-cols-3",
    4: "min-[768px]:grid-cols-4",
    5: "min-[768px]:grid-cols-2 min-[1024px]:grid-cols-5",
  };
  const items = Array.from({ length: count }, (_, index) => index);

  const carousel = (
    <div
      className={[
        "flex gap-md overflow-x-auto overscroll-x-contain scroll-px-md px-0 pb-px snap-x snap-mandatory",
        "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        "min-[768px]:mx-0 min-[768px]:grid min-[768px]:items-stretch min-[768px]:gap-md min-[768px]:overflow-visible min-[768px]:scroll-p-0 min-[768px]:px-0 min-[768px]:pb-0",
        desktopColsClass[desktopCols],
      ].join(" ")}
    >
      {items.map((index) => (
        <div
          key={index}
          className="flex min-h-full min-w-full shrink-0 snap-start min-[768px]:min-w-0 min-[768px]:w-auto [&>*]:w-full"
        >
          <SkeletonMetricCard />
        </div>
      ))}
    </div>
  );

  const body = (
    <>
      {carousel}
      {count > 1 ? (
        <div className="mt-sm flex justify-center gap-xs min-[768px]:hidden" aria-hidden>
          {items.map((index) => (
            <span
              key={index}
              className={`size-2 rounded-full ${index === 0 ? "bg-border-strong" : "bg-border-subtle"}`}
            />
          ))}
        </div>
      ) : null}
    </>
  );

  if (!withStatus) {
    return <div className={`w-full min-w-0 ${className}`}>{body}</div>;
  }

  return (
    <SkeletonStatus label={label} className={`w-full min-w-0 ${className}`}>
      {body}
    </SkeletonStatus>
  );
}

export function SkeletonFilterBar({ className = "" }: { className?: string }) {
  return (
    <div
      className={`w-full min-w-0 rounded-xl border border-border-subtle bg-surface-subtle p-md ${className}`}
      aria-hidden="true"
    >
      <div className="grid grid-cols-1 gap-md min-[480px]:grid-cols-2 min-[768px]:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="flex flex-col gap-xs">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-input w-full rounded-md" />
          </div>
        ))}
        <div className="col-span-full flex justify-end gap-sm">
          <Skeleton className="h-8 w-20 rounded-md" />
          <Skeleton className="h-8 w-24 rounded-md" />
        </div>
      </div>
    </div>
  );
}

export function SkeletonTable({
  rows = 6,
  cols = 5,
  className = "",
  label = "Carregando listagem",
  withStatus = true,
}: {
  rows?: number;
  cols?: number;
  className?: string;
  label?: string;
  withStatus?: boolean;
}) {
  const colunasGrid = { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` } as const;

  const body = (
    <>
      <div className="hidden w-full min-w-0 max-w-full overflow-x-auto rounded-xl border border-border-subtle bg-surface-card min-[768px]:block">
        <div
          className="grid w-full min-w-0 gap-md border-b border-border-subtle bg-surface-subtle px-md py-sm"
          style={colunasGrid}
        >
          {Array.from({ length: cols }, (_, index) => (
            <Skeleton key={index} className="h-3 min-w-0 w-full" />
          ))}
        </div>
        <div className="flex min-w-0 flex-col">
          {Array.from({ length: rows }, (_, row) => (
            <div
              key={row}
              className="grid w-full min-w-0 gap-md border-b border-border-subtle/40 px-md py-md last:border-b-0"
              style={colunasGrid}
            >
              {Array.from({ length: cols }, (_, col) => (
                <Skeleton key={col} className="h-3.5 min-w-0 w-full" />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-sm min-[768px]:hidden" aria-hidden="true">
        {Array.from({ length: Math.min(rows, 4) }, (_, index) => (
          <div
            key={index}
            className="flex flex-col gap-sm rounded-xl border border-border-subtle bg-surface-card p-md shadow-card"
          >
            <div className="flex items-center justify-between gap-md">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="size-8 rounded-md" />
            </div>
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-[66%]" />
          </div>
        ))}
      </div>
    </>
  );

  if (!withStatus) {
    return <div className={`w-full min-w-0 ${className}`}>{body}</div>;
  }

  return (
    <SkeletonStatus label={label} className={`w-full min-w-0 ${className}`}>
      {body}
    </SkeletonStatus>
  );
}

/** Listagem típica: filtros + métricas + tabela. */
export function SkeletonListPage({
  metrics = 4,
  rows = 8,
  cols = 5,
  showFilters = true,
  showMetrics = true,
  label = "Carregando página",
  className = "",
}: {
  metrics?: number;
  rows?: number;
  cols?: number;
  showFilters?: boolean;
  showMetrics?: boolean;
  label?: string;
  className?: string;
}) {
  return (
    <SkeletonStatus label={label} className={`flex w-full min-w-0 flex-col gap-lg ${className}`}>
      {showFilters ? <SkeletonFilterBar /> : null}
      {showMetrics ? <SkeletonMetrics count={metrics} withStatus={false} /> : null}
      <SkeletonTable rows={rows} cols={cols} withStatus={false} />
    </SkeletonStatus>
  );
}

/** Painel / card com título e linhas (dashboard, relatórios). */
export function SkeletonPanel({
  lines = 4,
  className = "",
  label = "Carregando painel",
  withStatus = true,
}: {
  lines?: number;
  className?: string;
  label?: string;
  withStatus?: boolean;
}) {
  const body = (
    <div className="flex min-w-0 flex-col gap-md rounded-xl border border-border-subtle bg-surface-card p-md shadow-card min-[768px]:p-lg">
      <Skeleton className="h-5 w-48" />
      <Skeleton className="h-3 w-64" />
      <SkeletonText lines={lines} />
    </div>
  );

  if (!withStatus) {
    return <div className={className}>{body}</div>;
  }

  return (
    <SkeletonStatus label={label} className={className}>
      {body}
    </SkeletonStatus>
  );
}

/** Dashboard da home administrativa (métricas resumo, roscas, equipe). */
export function SkeletonDashboard({
  metrics = 4,
  panels = 2,
  label = "Carregando dashboard",
  className = "",
  layout = "home-administradora",
}: {
  /** Usado apenas com `layout="compact"`. */
  metrics?: number;
  /** Usado apenas com `layout="compact"`. */
  panels?: number;
  label?: string;
  className?: string;
  layout?: "home-administradora" | "compact";
}) {
  if (layout === "compact") {
    return (
      <SkeletonStatus label={label} className={`flex flex-col gap-xl ${className}`}>
        <SkeletonMetrics count={metrics} withStatus={false} />
        <div className="grid grid-cols-1 gap-lg min-[768px]:grid-cols-2">
          {Array.from({ length: panels }, (_, index) => (
            <SkeletonPanel key={index} lines={5} withStatus={false} />
          ))}
        </div>
      </SkeletonStatus>
    );
  }

  return (
    <SkeletonStatus label={label} className={`flex w-full min-w-0 flex-col gap-lg ${className}`}>
      <div className="flex flex-wrap items-end justify-between gap-md pb-xs">
        <div className="flex min-w-0 flex-col gap-xs">
          <Skeleton className="h-8 w-64 max-w-full" />
          <Skeleton className="h-3 w-72 max-w-full" />
        </div>
        <Skeleton className="h-10 w-44 shrink-0 rounded-full" />
      </div>

      <div className="grid grid-cols-1 gap-5 min-[1024px]:grid-cols-2">
        <SkeletonPainelGraficoHome tipo="rosca" />
        <SkeletonPainelGraficoHome tipo="rosca" />
      </div>

      <div className="flex flex-col gap-5">
        <div className="grid grid-cols-1 gap-5 min-[1024px]:grid-cols-2">
          <SkeletonPainelGraficoHome tipo="barras" />
          <SkeletonPainelGraficoHome tipo="ranking" comAcao />
        </div>
        <SkeletonPainelGraficoHome tipo="tabela" />
      </div>
    </SkeletonStatus>
  );
}

function SkeletonAlertBannerPlaceholder() {
  return (
    <div className="flex flex-col gap-sm rounded-lg border border-border-subtle bg-badge-secondary-subtle/40 p-md min-[768px]:flex-row min-[768px]:items-center min-[768px]:gap-md">
      <div className="flex min-w-0 flex-1 gap-md">
        <Skeleton className="mt-0.5 size-5 shrink-0 min-[768px]:mt-0" />
        <div className="flex min-w-0 flex-1 flex-col gap-xs">
          <Skeleton className="h-3.5 w-48 max-w-full" />
          <Skeleton className="h-3 w-full max-w-md" />
        </div>
      </div>
      <Skeleton className="h-8 w-full rounded-md pl-9 min-[768px]:w-36 min-[768px]:pl-0" />
    </div>
  );
}

function SkeletonMetaFichaGrid({ items = 5 }: { items?: number }) {
  return (
    <div className="grid gap-md min-[768px]:grid-cols-2 min-[1024px]:grid-cols-5">
      {Array.from({ length: items }, (_, index) => (
        <div
          key={index}
          className="min-w-0 rounded-lg border border-border-subtle bg-surface-subtle px-md py-sm"
        >
          <Skeleton className="h-3 w-16" />
          <Skeleton className="mt-xs h-4 w-28 max-w-full" />
        </div>
      ))}
    </div>
  );
}

function SkeletonResumoFinanceiroNegociacao() {
  return (
    <section className="rounded-xl border border-border-subtle bg-surface-card p-md shadow-card min-[768px]:p-lg">
      <div className="grid grid-cols-1 gap-y-lg min-[480px]:grid-cols-2 min-[480px]:gap-x-xl min-[900px]:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="min-w-0">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="mt-xs h-6 w-32 min-[768px]:h-7" />
          </div>
        ))}
      </div>
      <div className="mt-lg flex flex-col gap-sm">
        <Skeleton className="h-2 w-full rounded-full" />
        <div className="flex flex-wrap gap-md">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-3 w-28" />
        </div>
      </div>
    </section>
  );
}

function SkeletonSecaoTituloNegociacao({ comAcoes = false }: { comAcoes?: boolean }) {
  return (
    <div className="flex flex-col gap-sm min-[768px]:flex-row min-[768px]:items-center min-[768px]:justify-between">
      <div className="flex items-center gap-sm">
        <Skeleton className="size-5 shrink-0 rounded-md" />
        <Skeleton className="h-4 w-28 min-[768px]:h-5 min-[768px]:w-32" />
      </div>
      {comAcoes ? (
        <div className="grid w-full grid-cols-1 gap-sm min-[480px]:grid-cols-2 min-[768px]:flex min-[768px]:w-auto">
          <Skeleton className="h-8 w-full rounded-md min-[768px]:w-36" />
          <Skeleton className="h-8 w-full rounded-md min-[768px]:w-32" />
        </div>
      ) : (
        <Skeleton className="h-8 w-full rounded-md min-[768px]:hidden" />
      )}
    </div>
  );
}

function SkeletonPassoAPassoNegociacao() {
  return (
    <section className="flex flex-col gap-md">
      <div className="flex flex-col gap-sm min-[768px]:flex-row min-[768px]:items-center min-[768px]:justify-between">
        <div className="flex items-center gap-sm">
          <Skeleton className="size-5 shrink-0 rounded-md" />
          <Skeleton className="h-4 w-52 min-[768px]:h-5" />
        </div>
        <Skeleton className="h-6 w-44 max-w-full rounded-full" />
      </div>
      <div className="rounded-lg border border-border-subtle bg-surface-card p-md shadow-card min-[640px]:p-lg">
        <ol className="flex flex-col gap-sm">
          {Array.from({ length: 5 }, (_, index) => (
            <li key={index} className="flex gap-sm rounded-md px-sm py-sm">
              <Skeleton className="mt-0.5 size-6 shrink-0 rounded-full" />
              <div className="flex min-w-0 flex-1 flex-col gap-xs">
                <Skeleton className="h-3.5 w-56 max-w-full" />
                <Skeleton className="h-3 w-full" />
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function SkeletonHistoricoNegociacaoResumo() {
  return (
    <section className="flex flex-col gap-md">
      <div className="flex flex-col gap-sm min-[768px]:flex-row min-[768px]:items-center min-[768px]:justify-between">
        <div className="flex items-center gap-sm">
          <Skeleton className="size-5 shrink-0 rounded-md" />
          <Skeleton className="h-4 w-24 min-[768px]:h-5" />
        </div>
      </div>
      <div className="rounded-lg border border-border-subtle bg-surface-card p-md shadow-card min-[640px]:p-lg">
        <div className="relative flex flex-col gap-md">
          <span className="pointer-events-none absolute inset-y-2 left-[11px] w-px bg-border-subtle" aria-hidden />
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="relative pl-7">
              <Skeleton className="absolute left-[11px] top-3 size-2.5 -translate-x-1/2 rounded-full" />
              <div className="flex flex-col gap-xs py-1">
                <Skeleton className="h-3.5 w-40" />
                <Skeleton className="h-3 w-56 max-w-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Detalhe exclusivo de proposta (tela / sheet incorporado). */
export function SkeletonPropostaNegociacaoDetalhe({
  className = "",
  label = "Carregando proposta",
  variante = "pagina",
}: {
  className?: string;
  label?: string;
  /** `pagina`: rota exclusiva; `incorporado`: corpo no sheet de unidade/atendimento. */
  variante?: "pagina" | "incorporado";
}) {
  return (
    <SkeletonStatus label={label} className={`flex w-full min-w-0 flex-col gap-lg ${className}`}>
      {variante === "incorporado" ? (
        <div className="flex flex-wrap items-center justify-between gap-sm">
          <Skeleton className="h-6 w-24 rounded-full" />
          <Skeleton className="h-3 w-32" />
        </div>
      ) : null}

      <SkeletonAlertBannerPlaceholder />

      {variante === "pagina" ? (
        <SkeletonMetaFichaGrid items={5} />
      ) : (
        <div className="grid gap-sm sm:grid-cols-2">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="flex flex-col gap-xs">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-4 w-36 max-w-full" />
            </div>
          ))}
        </div>
      )}

      {variante === "pagina" ? (
        <>
          <SkeletonResumoFinanceiroNegociacao />
          <div className="flex min-w-0 flex-col gap-md">
            <SkeletonSecaoTituloNegociacao comAcoes />
            <SkeletonTable rows={3} cols={4} withStatus={false} />
          </div>
          <SkeletonPassoAPassoNegociacao />
          <SkeletonHistoricoNegociacaoResumo />
        </>
      ) : (
        <SkeletonPassoAPassoNegociacao />
      )}
    </SkeletonStatus>
  );
}

/** Lista em cards (notificações, agenda). */
export function SkeletonCardList({
  rows = 5,
  className = "",
  label = "Carregando lista",
}: {
  rows?: number;
  className?: string;
  label?: string;
}) {
  return (
    <SkeletonStatus label={label} className={className}>
      <ul className="divide-y divide-border-subtle overflow-hidden rounded-xl border border-border-subtle bg-surface-card">
        {Array.from({ length: rows }, (_, index) => (
          <li key={index} className="flex flex-col gap-sm px-md py-sm">
            <div className="flex items-start justify-between gap-md">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-3 w-20" />
            </div>
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-[60%]" />
          </li>
        ))}
      </ul>
    </SkeletonStatus>
  );
}

/** Formulário / corpo de Sheet. */
export function SkeletonForm({
  fields = 4,
  className = "",
  label = "Carregando formulário",
}: {
  fields?: number;
  className?: string;
  label?: string;
}) {
  return (
    <SkeletonStatus label={label} className={`flex flex-col gap-md ${className}`}>
      {Array.from({ length: fields }, (_, index) => (
        <div key={index} className="flex flex-col gap-xs">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-input w-full rounded-md" />
        </div>
      ))}
    </SkeletonStatus>
  );
}

/** Linha do tempo / histórico — cartões no fundo `surface-subtle` (mesmo layout dos eventos). */
export function SkeletonTimeline({
  items = 4,
  className = "",
  label = "Carregando histórico",
}: {
  items?: number;
  className?: string;
  label?: string;
}) {
  return (
    <SkeletonStatus label={label} className={`flex flex-col gap-md ${className}`}>
      <div className="relative flex flex-col gap-md">
        <span className="pointer-events-none absolute inset-y-0 left-[11px] w-px bg-border-strong" aria-hidden />
        {Array.from({ length: items }, (_, index) => (
          <div key={index} className="relative pl-7">
            <Skeleton className="absolute left-[11px] top-4 size-2.5 -translate-x-1/2 rounded-full bg-surface-container-highest" />
            <div className="flex flex-col gap-sm rounded-md border border-border-subtle bg-surface-card px-md py-sm shadow-sm">
              <div className="flex items-center justify-between gap-sm">
                <Skeleton className="h-5 w-28 rounded-full bg-surface-container-high" />
                <Skeleton className="h-3 w-16 bg-surface-container-high" />
              </div>
              <Skeleton className="h-3.5 w-44 bg-surface-container-high" />
              <Skeleton className="h-3 w-full bg-surface-container-high" />
              <Skeleton className="h-3 w-[66%] bg-surface-container-high" />
            </div>
          </div>
        ))}
      </div>
    </SkeletonStatus>
  );
}

/** Card de conta / perfil. */
export function SkeletonProfileCard({
  className = "",
  label = "Carregando conta",
}: {
  className?: string;
  label?: string;
}) {
  return (
    <SkeletonStatus label={label} className={className}>
      <section className="w-full rounded-card border border-outline-variant bg-surface-card p-lg shadow-card">
        <div className="flex items-center gap-md">
          <Skeleton className="size-14 shrink-0 rounded-full" />
          <div className="flex min-w-0 flex-1 flex-col gap-sm">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-3.5 w-28" />
          </div>
        </div>
        <div className="mt-lg flex flex-col gap-md">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="flex flex-col gap-xs">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-4 w-48" />
            </div>
          ))}
        </div>
      </section>
    </SkeletonStatus>
  );
}

/** Tela de login (Suspense / pré-mount). */
export function SkeletonLogin({ label = "Carregando" }: { label?: string }) {
  return (
    <SkeletonStatus
      label={label}
      className="fixed inset-0 h-dvh max-h-dvh w-full overflow-hidden overscroll-none"
    >
      <div
        className="pointer-events-none absolute inset-0 bg-[url(/bg-split.jpg)] bg-cover bg-center"
        aria-hidden
      />
      <div className="relative z-10 flex h-full min-h-0 flex-col lg:grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:grid-rows-[minmax(0,1fr)]">
        <div className="hidden h-full items-center justify-start py-lg lg:flex lg:pl-[clamp(2rem,4.5vw,4rem)] lg:pr-[clamp(1rem,6vw,4.5rem)]">
          <div className="flex w-full max-w-[27rem] flex-col gap-lg xl:max-w-[28rem] xl:gap-xl">
            <Skeleton className="h-[3.75rem] w-56 rounded-md xl:h-[4.25rem] xl:w-60" />
            <div className="flex flex-col gap-sm">
              <Skeleton className="h-7 w-full max-w-[15rem]" />
              <Skeleton className="h-8 w-64" />
              <Skeleton className="h-4 w-full max-w-[20rem]" />
            </div>
            <div className="flex flex-col gap-sm xl:gap-md">
              {Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="flex items-center gap-sm">
                  <Skeleton className="h-9 w-9 rounded-md" />
                  <Skeleton className="h-4 w-48" />
                </div>
              ))}
            </div>
            <Skeleton className="h-3 w-72 max-w-full" />
          </div>
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center px-md py-md lg:h-full lg:flex-none lg:justify-start lg:pl-[clamp(0.5rem,2.5vw,1.75rem)] lg:pr-sm lg:py-lg xl:pl-[clamp(0.75rem,3vw,2.25rem)]">
          <div className="w-full max-w-[29.5rem] rounded-xl border border-white/10 bg-[#121e2c] p-lg lg:p-10">
            <div className="mb-lg flex flex-col items-center gap-md border-b border-brass/25 pb-md">
              <Skeleton className="h-[4.5rem] w-52 rounded-md lg:h-20 lg:w-56" />
              <Skeleton className="h-4 w-36" />
            </div>
            <div className="flex flex-col gap-md">
              <div className="flex flex-col gap-xs">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-input w-full rounded-md" />
              </div>
              <div className="flex flex-col gap-xs">
                <Skeleton className="h-3 w-14" />
                <Skeleton className="h-input w-full rounded-md" />
              </div>
              <Skeleton className="mt-xs h-control w-full rounded-md bg-brass/40" />
            </div>
          </div>
        </div>
      </div>
    </SkeletonStatus>
  );
}

/** Dropdown compacto (ex.: painel de notificações do header). */
export function SkeletonInlineList({
  rows = 3,
  className = "",
  label = "Carregando",
}: {
  rows?: number;
  className?: string;
  label?: string;
}) {
  return (
    <SkeletonStatus label={label} className={`flex flex-col gap-sm px-md py-sm ${className}`}>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex flex-col gap-xs border-t border-border-subtle pt-sm first:border-t-0 first:pt-0">
          <Skeleton className="h-3.5 w-36" />
          <Skeleton className="h-3 w-full" />
        </div>
      ))}
    </SkeletonStatus>
  );
}

/** Área do usuário no header do AppShell enquanto a sessão carrega. */
export function SkeletonAppHeader({
  className = "",
  label = "Carregando cabeçalho",
}: {
  className?: string;
  label?: string;
}) {
  return (
    <SkeletonStatus
      label={label}
      className={`flex w-full items-center justify-between gap-md ${className}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-sm px-xs">
        <Skeleton className="size-10 shrink-0 rounded-full" />
        <Skeleton className="h-4 w-36 max-w-full" />
      </div>
      <div className="flex shrink-0 items-center gap-sm">
        <div className="flex items-center gap-0 rounded-xl border border-border-subtle bg-[#F4F7FB] px-0.5">
          <Skeleton className="m-0.5 size-10 rounded-[10px]" />
          <Skeleton className="m-0.5 size-10 rounded-[10px]" />
        </div>
        <Skeleton className="size-11 rounded-[10px]" />
      </div>
    </SkeletonStatus>
  );
}

/** Faixa da marca no topo da sidebar (mesmas medidas de `AppShellBrand`). */
export function SkeletonAppShellBrand({ className = "" }: { className?: string }) {
  return (
    <div
      className={`sticky top-0 z-10 flex h-16 shrink-0 items-center border-b border-[#31496C] bg-primary-container px-[14px] ${className}`}
      aria-hidden="true"
    >
      <Skeleton className="h-12 w-[12.75rem] max-w-full rounded-md bg-[#31496C]/90" />
    </div>
  );
}

/** Menu lateral do AppShell (fundo navy) enquanto a sessão/permissões carregam. */
export function SkeletonSidebarNav({
  sections = [
    { items: 4 },
    { items: 2 },
    { items: 2 },
    { items: 3 },
  ],
  className = "",
  label = "Carregando menu",
}: {
  sections?: Array<{ items: number }>;
  className?: string;
  label?: string;
}) {
  return (
    <SkeletonStatus label={label} className={`flex flex-col ${className}`}>
      {sections.map((section, sectionIndex) => (
        <div key={sectionIndex} className="flex flex-col">
          <div className="px-[14px] pb-xs pt-[18px]">
            <Skeleton className="h-3 w-16 bg-[#31496C]/90" />
          </div>
          {Array.from({ length: section.items }, (_, itemIndex) => (
            <div
              key={itemIndex}
              className="flex min-h-11 items-center gap-md rounded-[10px] px-[14px]"
            >
              <Skeleton className="size-5 shrink-0 rounded-md bg-[#31496C]/90" />
              <Skeleton
                className={`h-3.5 rounded-md bg-[#31496C]/90 ${
                  itemIndex % 3 === 0 ? "w-28" : itemIndex % 3 === 1 ? "w-24" : "w-32"
                }`}
              />
            </div>
          ))}
        </div>
      ))}
    </SkeletonStatus>
  );
}

/** Layout operacional de atendimentos: fila (chips + lista) + painel do caso (desktop). */
export function SkeletonAtendimentosOperacao({
  filaRows = 8,
  showHeaderAction = false,
  className = "",
  label = "Carregando atendimentos",
}: {
  filaRows?: number;
  showHeaderAction?: boolean;
  className?: string;
  label?: string;
}) {
  return (
    <SkeletonStatus
      label={label}
      className={`flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden bg-surface-card ${className}`}
    >
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden min-[1024px]:flex-row">
        <aside
          className="flex min-h-0 w-full flex-col border-border-subtle min-[1024px]:w-[min(100%,22rem)] min-[1024px]:shrink-0 min-[1024px]:border-r"
          aria-hidden="true"
        >
          <div className="flex shrink-0 items-center gap-2 border-b border-border-subtle px-2 py-2">
            <div className="grid min-w-0 flex-1 grid-cols-3 gap-1 overflow-hidden">
              <Skeleton className="h-9 min-w-0 rounded-full" />
              <Skeleton className="h-9 min-w-0 rounded-full" />
              <Skeleton className="h-9 min-w-0 rounded-full" />
            </div>
            {showHeaderAction ? <Skeleton className="h-9 w-44 shrink-0 rounded-md" /> : null}
          </div>
          <div className="min-h-0 flex-1 overflow-hidden bg-surface-container-low">
            {Array.from({ length: filaRows }, (_, index) => (
              <div
                key={index}
                className="flex w-full gap-3 border-b border-border-subtle px-3 py-2.5"
              >
                <Skeleton className="size-12 shrink-0 rounded-full" />
                <div className="flex min-w-0 flex-1 flex-col gap-sm pt-0.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <Skeleton className={`h-4 ${index % 2 === 0 ? "w-36" : "w-28"}`} />
                    <Skeleton className="h-3 w-10 shrink-0" />
                  </div>
                  <Skeleton className="h-3.5 w-full max-w-[90%]" />
                </div>
              </div>
            ))}
          </div>
        </aside>

        <div
          className="hidden min-h-0 min-w-0 flex-1 flex-col overflow-hidden border-border-subtle min-[1024px]:flex min-[1024px]:border-l"
          aria-hidden="true"
        >
          <div className="flex shrink-0 flex-wrap items-center gap-sm border-b border-border-subtle bg-surface-container-low px-md py-2">
            <Skeleton className="size-10 shrink-0 rounded-full" />
            <div className="flex min-w-0 flex-1 flex-col gap-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Skeleton className="h-5 w-44 max-w-full" />
                <Skeleton className="h-6 w-24 rounded-full" />
              </div>
              <Skeleton className="h-3 w-64 max-w-full" />
            </div>
            <Skeleton className="hidden h-4 w-28 min-[720px]:block" />
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-md overflow-hidden bg-surface-container-low p-md">
            <div className="flex flex-wrap gap-sm">
              <Skeleton className="h-6 w-28 rounded-full" />
              <Skeleton className="h-6 w-20 rounded-full" />
            </div>
            <div className="flex flex-col gap-md border-l border-border-subtle pl-md">
              {Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="relative flex flex-col gap-xs">
                  <Skeleton className="absolute -left-[calc(0.5rem+5px)] top-1 size-2.5 rounded-full" />
                  <Skeleton className="h-20 w-full rounded-md" />
                </div>
              ))}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 border-t border-border-subtle bg-surface-card px-md py-md">
            <Skeleton className="size-11 shrink-0 rounded-md" />
            <Skeleton className="size-11 shrink-0 rounded-md" />
            <Skeleton className="h-11 min-h-11 flex-1 rounded-md" />
            <Skeleton className="size-11 shrink-0 rounded-md" />
          </div>
        </div>
      </div>
    </SkeletonStatus>
  );
}

/** Fila de disparo de cobrança por WhatsApp (`/disparos-whatsapp`). */
export function SkeletonDisparoWhatsapp({
  rows = 4,
  grupos = 2,
  className = "",
  label = "Carregando disparos",
}: {
  rows?: number;
  grupos?: number;
  className?: string;
  label?: string;
}) {
  const colunasGrid = {
    gridTemplateColumns:
      "3.25rem minmax(6rem,0.8fr) minmax(5.5rem,1fr) minmax(8rem,1fr) minmax(10rem,1.15fr) minmax(12rem,1.2fr) 3.5rem 4.5rem 7.25rem",
  } as const;

  return (
    <SkeletonStatus label={label} className={`flex w-full min-w-0 flex-col gap-lg ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-md rounded-xl border border-border-subtle bg-surface-subtle px-md py-sm">
        <div className="flex flex-wrap items-center gap-sm">
          <Skeleton className="h-6 w-28 rounded-full" />
          <Skeleton className="h-6 w-24 rounded-full" />
        </div>
        <Skeleton className="h-10 w-44 max-w-full rounded-md" />
      </div>

      <div className="flex flex-col gap-lg">
        {Array.from({ length: grupos }, (_, grupo) => (
          <div
            key={grupo}
            className="overflow-hidden rounded-lg border border-border-subtle bg-surface-card shadow-card"
          >
            <div className="flex items-center gap-sm border-b border-border-subtle px-md py-md">
              <Skeleton className="size-10 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-xs">
                <Skeleton className="h-4 w-56 max-w-full" />
                <Skeleton className="h-3 w-28 max-w-full" />
              </div>
              <Skeleton className="size-8 shrink-0 rounded-md" />
            </div>
            <div className="min-w-0 w-full overflow-x-auto">
              <div
                className="grid w-full min-w-max gap-x-md border-b border-border-subtle/40 bg-surface-subtle px-md py-md"
                style={colunasGrid}
              >
                {Array.from({ length: 9 }, (_, index) => (
                  <Skeleton
                    key={index}
                    className={`h-3 min-w-0 ${index === 0 ? "mx-auto w-12" : "w-full max-w-[5.5rem]"}`}
                  />
                ))}
              </div>
              <div className="flex min-w-max flex-col">
                {Array.from({ length: rows }, (_, row) => (
                  <div
                    key={row}
                    className="grid w-full items-center gap-x-md border-b border-border-subtle/30 px-md py-sm last:border-b-0"
                    style={colunasGrid}
                  >
                    <div className="flex justify-center">
                      <Skeleton className="h-6 w-11 rounded-full" />
                    </div>
                    <div className="flex min-w-0 items-center gap-sm">
                      <Skeleton className="size-8 shrink-0 rounded-md" />
                      <Skeleton className="h-3.5 w-16 max-w-full" />
                    </div>
                    <Skeleton className="h-3.5 w-32 max-w-full" />
                    <div className="flex flex-col gap-xs">
                      <Skeleton className="h-5 w-24 rounded-full" />
                      <Skeleton className="h-5 w-20 rounded-full" />
                    </div>
                    <Skeleton className="h-input min-w-[10rem] w-full max-w-[12rem] rounded-md" />
                    <Skeleton className="h-input min-w-[12rem] w-full max-w-[14rem] rounded-md" />
                    <Skeleton className="h-3.5 w-10" />
                    <Skeleton className="h-3.5 w-14" />
                    <Skeleton className="h-6 w-28 rounded-full" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </SkeletonStatus>
  );
}

/** Calendário / grade mensal. */
export function SkeletonCalendar({
  className = "",
  label = "Carregando calendário",
}: {
  className?: string;
  label?: string;
}) {
  return (
    <SkeletonStatus label={label} className={className}>
      <div className="rounded-xl border border-border-subtle bg-surface-card p-md shadow-card">
        <div className="mb-md flex items-center justify-between">
          <Skeleton className="h-5 w-36" />
          <div className="flex gap-sm">
            <Skeleton className="size-8 rounded-md" />
            <Skeleton className="size-8 rounded-md" />
          </div>
        </div>
        <div className="mb-sm grid grid-cols-7 gap-sm">
          {Array.from({ length: 7 }, (_, index) => (
            <Skeleton key={index} className="mx-auto h-3 w-6" />
          ))}
        </div>
        <div className="grid grid-cols-7 gap-sm">
          {Array.from({ length: 35 }, (_, index) => (
            <Skeleton key={index} className="aspect-square w-full rounded-md" />
          ))}
        </div>
      </div>
    </SkeletonStatus>
  );
}

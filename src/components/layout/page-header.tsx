"use client";

import type { LucideIcon } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/icon";

type PageHeaderProps = {
  title: ReactNode;
  description?: ReactNode;
  descriptionClassName?: string;
  /** Ícone Lucide no padrão visual do título (caixa arredondada à esquerda). */
  icon?: LucideIcon;
  actions?: ReactNode;
  className?: string;
};

const actionsWrapClass =
  "flex w-full shrink-0 flex-wrap items-center gap-sm min-[768px]:w-auto min-[768px]:gap-md min-[768px]:justify-end";

/** Evita mismatch de hidratação quando `actions` depende de sessão ou URL no cliente. */
function PageHeaderActions({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return <div className={actionsWrapClass}>{children}</div>;
}

/** Bloco título + descrição: no desktop ocupa no máximo metade da linha (ação fica na outra metade). */
const headerLeadClass = "min-w-0 w-full max-w-2xl min-[768px]:max-w-[50%]";

export function PageHeader({
  title,
  description,
  descriptionClassName,
  icon,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <section className={`px-md py-sm min-[768px]:px-8 min-[768px]:py-md ${className ?? ""}`}>
      <div className="flex flex-col gap-y-md min-[768px]:flex-row min-[768px]:items-end min-[768px]:justify-between min-[768px]:gap-x-lg min-[768px]:gap-y-sm">
        <div className={headerLeadClass}>
          <h1 className="text-headline-sm font-bold leading-snug text-[#12213A] min-[768px]:text-headline-lg min-[768px]:leading-none">
            {icon ? (
              <span className="inline-flex items-start gap-sm min-[768px]:items-center">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-fixed/40 text-primary-container min-[768px]:mt-0 min-[768px]:size-9">
                  <Icon icon={icon} size="sm" />
                </span>
                <span className="min-w-0 flex-1">{title}</span>
              </span>
            ) : (
              title
            )}
          </h1>
          {description ? (
            <p
              className={`mt-xs max-w-2xl text-body-sm leading-snug text-on-surface-variant min-[768px]:truncate ${descriptionClassName ?? ""}`}
              title={typeof description === "string" ? description : undefined}
            >
              {description}
            </p>
          ) : null}
        </div>
        {actions ? <PageHeaderActions>{actions}</PageHeaderActions> : null}
      </div>
    </section>
  );
}

type PageContentProps = {
  children: ReactNode;
  className?: string;
};

export function PageContent({ children, className }: PageContentProps) {
  return (
    <div className={`flex w-full min-w-0 flex-col gap-lg px-md py-lg pb-12 min-[768px]:px-8 ${className ?? ""}`}>
      {children}
    </div>
  );
}

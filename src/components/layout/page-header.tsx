"use client";

import type { LucideIcon } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { ActionToolbarLayout } from "@/components/ui/action-toolbar-layout";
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

/** Evita mismatch de hidratação quando `actions` depende de sessão ou URL no cliente. */
function PageHeaderActions({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return <ActionToolbarLayout>{children}</ActionToolbarLayout>;
}

/** Bloco título + descrição: no desktop ocupa no máximo metade da linha (ação fica na outra metade). */
const headerLeadClass = "min-w-0 w-full max-w-2xl min-[768px]:max-w-[50%]";

const headerDescriptionClass =
  "mt-xs text-label-md font-normal normal-case tracking-normal leading-snug text-on-surface-variant min-[768px]:truncate";

export function PageHeader({
  title,
  description,
  descriptionClassName,
  icon,
  actions,
  className,
}: PageHeaderProps) {
  const descriptionNode = description ? (
    <p
      className={`${headerDescriptionClass} ${descriptionClassName ?? ""}`}
      title={typeof description === "string" ? description : undefined}
    >
      {description}
    </p>
  ) : null;

  return (
    <section
      className={`px-md py-sm max-md:[&_h1]:leading-tight max-md:[&_p]:leading-snug min-[768px]:px-8 min-[768px]:py-md ${className ?? ""}`}
    >
      <div className="flex flex-col gap-y-md min-[768px]:flex-row min-[768px]:items-end min-[768px]:justify-between min-[768px]:gap-x-lg min-[768px]:gap-y-sm">
        <div className={headerLeadClass}>
          {icon ? (
            <div className="flex min-w-0 items-center gap-sm">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-fixed/40 text-primary-container min-[768px]:size-9">
                <Icon icon={icon} size="sm" />
              </span>
              <div className="min-w-0 flex-1">
                <h1 className="text-headline-sm font-bold leading-snug text-[#12213A] min-[768px]:text-headline-lg min-[768px]:leading-none">
                  {title}
                </h1>
                {descriptionNode}
              </div>
            </div>
          ) : (
            <>
              <h1 className="text-headline-sm font-bold leading-snug text-[#12213A] min-[768px]:text-headline-lg min-[768px]:leading-none">
                {title}
              </h1>
              {descriptionNode}
            </>
          )}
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

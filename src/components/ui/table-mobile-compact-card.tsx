import type { HTMLAttributes, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import { listGroupAccordionLeadIconClassName } from "@/components/ui/list-group-accordion";
import {
  TableMobileCard,
  TableMobileCardBody,
  TableMobileCardFooter,
  TableMobileCardHeader,
  TableMobileFooterDivider,
  TableMobileFooterItem,
  TableMobileMetricGrid,
  TableMobileMetricTile,
  TableMobileSpotlight,
  TableMobileTitle,
} from "@/components/ui/table";

export type TableMobileCompactMetric = {
  icon: LucideIcon;
  label: string;
  children: ReactNode;
  valueClassName?: string;
};

export type TableMobileCompactFooterItem = {
  icon?: LucideIcon;
  label: string;
  statusDot?: "success" | "error" | "warning";
  children: ReactNode;
};

type TableMobilePositionBadgeProps = {
  index: number;
  total: number;
  className?: string;
};

/** Contador «n de total» no cabeçalho do card. */
export function TableMobilePositionBadge({ index, total, className }: TableMobilePositionBadgeProps) {
  if (total <= 0) return null;
  return (
    <span
      className={[
        "shrink-0 rounded-full border border-border-subtle bg-surface-subtle px-2 py-0.5 text-body-sm tabular-nums text-on-surface-variant",
        className ?? "",
      ].join(" ")}
    >
      {index} de {total}
    </span>
  );
}

type TableMobileLeadIconProps = {
  icon: LucideIcon;
  className?: string;
};

/** Ícone circular padrão das listagens mobile. */
export function TableMobileLeadIcon({ icon, className }: TableMobileLeadIconProps) {
  return (
    <span className={[listGroupAccordionLeadIconClassName, className].filter(Boolean).join(" ")} aria-hidden="true">
      <Icon icon={icon} size="sm" />
    </span>
  );
}

export type TableMobileCompactCardProps = Omit<HTMLAttributes<HTMLElement>, "title"> & {
  /** Conteúdo à esquerda do título (checkbox, botão expandir). Sobrescreve `leadIcon`. */
  lead?: ReactNode;
  /** Ícone circular quando `lead` não é informado. */
  leadIcon?: LucideIcon;
  title: ReactNode;
  subtitle?: ReactNode;
  /** Ex.: `{ index: 3, total: 10 }` — usa posição 1-based na UI. */
  position?: { index: number; total: number };
  /** Menu de ações ou espaçador. */
  trailing?: ReactNode;
  spotlight?: {
    icon: LucideIcon;
    label: string;
    children: ReactNode;
  };
  /** Até quatro células exibidas em grade 2×2. */
  metrics?: TableMobileCompactMetric[];
  footer?: [TableMobileCompactFooterItem | undefined, TableMobileCompactFooterItem | undefined];
  children?: ReactNode;
};

/**
 * Card compacto para listagens mobile: cabeçalho (ícone, título, posição, ações),
 * destaque opcional, grade 2×2 de métricas e rodapé em duas colunas.
 */
export function TableMobileCompactCard({
  lead,
  leadIcon,
  title,
  subtitle,
  position,
  trailing,
  spotlight,
  metrics,
  footer,
  children,
  className,
  ...props
}: TableMobileCompactCardProps) {
  const leadNode = lead ?? (leadIcon ? <TableMobileLeadIcon icon={leadIcon} /> : null);
  const footerLeft = footer?.[0];
  const footerRight = footer?.[1];

  return (
    <TableMobileCard className={["pb-sm", className].filter(Boolean).join(" ")} {...props}>
      <TableMobileCardHeader>
        {leadNode}
        <div className="flex min-w-0 flex-1 flex-col justify-center self-stretch">
          {subtitle ? (
            <>
              <TableMobileTitle className="truncate text-body-md font-semibold leading-snug">{title}</TableMobileTitle>
              <div className="mt-xs flex min-w-0 items-center justify-between gap-sm">
                <p className="min-w-0 flex-1 truncate text-body-sm font-medium text-on-surface-variant">
                  {subtitle}
                </p>
                {position ? (
                  <TableMobilePositionBadge index={position.index} total={position.total} className="shrink-0" />
                ) : null}
              </div>
            </>
          ) : (
            <div className="flex min-w-0 items-center justify-between gap-sm">
              <TableMobileTitle className="min-w-0 flex-1 truncate text-body-md font-semibold leading-snug">
                {title}
              </TableMobileTitle>
              {position ? (
                <TableMobilePositionBadge index={position.index} total={position.total} className="shrink-0" />
              ) : null}
            </div>
          )}
        </div>
        {trailing ?? <span className="size-8 shrink-0" aria-hidden="true" />}
      </TableMobileCardHeader>

      {spotlight || (metrics && metrics.length > 0) || footerLeft || footerRight ? (
        <TableMobileCardBody className="flex flex-col gap-sm">
          {spotlight ? (
            <TableMobileSpotlight icon={spotlight.icon} label={spotlight.label}>
              {spotlight.children}
            </TableMobileSpotlight>
          ) : null}
          {metrics && metrics.length > 0 ? (
            <TableMobileMetricGrid>
              {metrics.map((metric) => (
                <TableMobileMetricTile
                  key={metric.label}
                  icon={metric.icon}
                  label={metric.label}
                  valueClassName={metric.valueClassName}
                >
                  {metric.children}
                </TableMobileMetricTile>
              ))}
            </TableMobileMetricGrid>
          ) : null}
          {footerLeft || footerRight ? (
            <TableMobileCardFooter>
              {footerLeft ? (
                <TableMobileFooterItem icon={footerLeft.icon} label={footerLeft.label} statusDot={footerLeft.statusDot}>
                  {footerLeft.children}
                </TableMobileFooterItem>
              ) : (
                <span className="min-w-0 flex-1" />
              )}
              {footerLeft && footerRight ? <TableMobileFooterDivider /> : null}
              {footerRight ? (
                <TableMobileFooterItem
                  icon={footerRight.icon}
                  label={footerRight.label}
                  statusDot={footerRight.statusDot}
                >
                  {footerRight.children}
                </TableMobileFooterItem>
              ) : null}
            </TableMobileCardFooter>
          ) : null}
        </TableMobileCardBody>
      ) : null}

      {children}
    </TableMobileCard>
  );
}
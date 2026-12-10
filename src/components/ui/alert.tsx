import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { CheckCircle2, CircleAlert, Info, TriangleAlert } from "lucide-react";
import { Icon } from "@/components/ui/icon";

const variants = {
  info: {
    icon: Info,
    container: "border-border-subtle bg-primary-fixed/40",
    iconClass: "text-primary-container",
  },
  success: {
    icon: CheckCircle2,
    container: "border-status-settled/25 bg-status-settled/10",
    iconClass: "text-status-settled",
  },
  warning: {
    icon: TriangleAlert,
    container: "border-badge-secondary-emphasis/20 bg-badge-secondary-subtle",
    iconClass: "text-badge-secondary-emphasis",
  },
  error: {
    icon: CircleAlert,
    container: "border-status-critical/25 bg-error-container/80",
    iconClass: "text-status-critical",
  },
} as const satisfies Record<
  string,
  { icon: LucideIcon; container: string; iconClass: string }
>;

export const feedbackVariants = variants;

export type AlertVariant = keyof typeof variants;

type AlertProps = {
  variant?: AlertVariant;
  title?: string;
  children: ReactNode;
  /** Ação à direita (ex.: botão no banner). */
  action?: ReactNode;
  className?: string;
};

export function Alert({ variant = "info", title, children, action, className }: AlertProps) {
  const config = variants[variant];
  const layoutClass = action
    ? "flex flex-col gap-sm min-[768px]:flex-row min-[768px]:items-center min-[768px]:gap-md"
    : "flex items-start gap-md";

  return (
    <div
      role="alert"
      className={`rounded-lg border p-md ${layoutClass} ${config.container} ${className ?? ""}`}
    >
      <div className="flex min-w-0 flex-1 gap-md">
        <Icon icon={config.icon} size="md" className={`mt-0.5 shrink-0 min-[768px]:mt-0 ${config.iconClass}`} />
        <div className="min-w-0 flex-1 text-left">
          {title ? (
            <p className="text-label-md leading-snug text-on-surface min-[768px]:text-label-lg">{title}</p>
          ) : null}
          <div className={`text-body-sm text-on-surface-variant ${title ? "mt-xs" : ""}`}>{children}</div>
        </div>
      </div>
      {action ? (
        <div className="w-full shrink-0 pl-9 min-[768px]:w-auto min-[768px]:pl-0 [&_button]:w-full min-[768px]:[&_button]:w-auto">
          {action}
        </div>
      ) : null}
    </div>
  );
}

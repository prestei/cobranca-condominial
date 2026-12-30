import type { LucideIcon } from "lucide-react";
import type { FilledLucideIcon } from "@/components/icons/whatsapp-icon";

function iconePreenchido(icon: LucideIcon | undefined): icon is FilledLucideIcon {
  return Boolean(icon && (icon as FilledLucideIcon).filled);
}

export const iconSizes = {
  sm: "size-4",
  md: "size-5",
  lg: "size-6",
} as const;

export const iconStrokeWidths = {
  sm: 2,
  md: 1.75,
  lg: 1.75,
} as const;

export type IconSize = keyof typeof iconSizes;

type IconProps = {
  icon: LucideIcon | undefined;
  size?: IconSize;
  className?: string;
  label?: string;
};

export function Icon({ icon: LucideComponent, size = "md", className, label }: IconProps) {
  if (!LucideComponent) return null;

  const aria = {
    "aria-hidden": label ? undefined : true,
    "aria-label": label,
  } as const;

  if (iconePreenchido(LucideComponent)) {
    return (
      <LucideComponent className={`${iconSizes[size]} shrink-0 ${className ?? ""}`} {...aria} />
    );
  }

  return (
    <LucideComponent
      className={`${iconSizes[size]} shrink-0 ${className ?? ""}`}
      strokeWidth={iconStrokeWidths[size]}
      {...aria}
    />
  );
}

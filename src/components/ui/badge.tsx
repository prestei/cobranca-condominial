import type { HTMLAttributes } from "react";

const variants = {
  primary: "bg-primary-container text-on-primary",
  secondary: "bg-badge-secondary-subtle text-badge-secondary-emphasis",
  neutral: "border border-border-subtle bg-surface-subtle text-on-surface",
  success: "bg-badge-success-subtle text-badge-success-emphasis",
  error: "bg-badge-danger-subtle text-badge-danger-emphasis",
} as const;

type BadgeProps = HTMLAttributes<HTMLSpanElement> & {
  variant?: keyof typeof variants;
};

export function Badge({ variant = "primary", className, ...props }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-body-sm ${variants[variant]} ${className ?? ""}`}
      {...props}
    />
  );
}

"use client";

import { useRef, type InputHTMLAttributes } from "react";
import { Calendar } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import { formControlBaseClassName } from "@/components/ui/input";

type DateInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange"> & {
  /** Valor canônico `AAAA-MM-DD` (vazio = sem data). */
  value: string;
  onChange: (iso: string) => void;
  invalid?: boolean;
};

const paddingComIcone = "pl-[calc(var(--spacing-md)+1rem+var(--spacing-sm))]";

function isoParaValorInputDate(iso: string): string {
  const parte = (iso ?? "").trim().split("T")[0] ?? "";
  return /^\d{4}-\d{2}-\d{2}$/.test(parte) ? parte : "";
}

function controlStateClass(invalid?: boolean) {
  return invalid
    ? "border-status-critical focus-visible:border-status-critical focus-visible:ring-status-critical/20"
    : "border-border-strong";
}

const botaoCalendarioClassName =
  "absolute top-1/2 left-md z-[2] -translate-y-1/2 rounded-sm text-on-surface-variant transition-colors hover:text-on-surface focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brass/20 disabled:pointer-events-none disabled:opacity-60";

/**
 * `input type="date"` nativo — calendário do navegador; exibição em pt-BR (dd/mm/aaaa).
 */
export function DateInput({
  value,
  onChange,
  invalid,
  onBlur,
  className,
  disabled,
  ...rest
}: DateInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const isoValue = isoParaValorInputDate(value);

  function abrirCalendario() {
    const input = inputRef.current;
    if (!input || disabled) return;
    if (typeof input.showPicker === "function") {
      try {
        input.showPicker();
        return;
      } catch {
        /* gesto do usuário exigido em alguns browsers */
      }
    }
    input.focus();
    input.click();
  }

  return (
    <span className="relative block w-full">
      <button
        type="button"
        className={botaoCalendarioClassName}
        onClick={abrirCalendario}
        disabled={disabled}
        aria-label="Abrir calendário"
      >
        <Icon icon={Calendar} size="sm" aria-hidden />
      </button>
      <input
        {...rest}
        ref={inputRef}
        disabled={disabled}
        className={`date-input-native ${formControlBaseClassName} pr-md ${paddingComIcone} ${controlStateClass(invalid)} w-full ${className ?? ""}`}
        type="date"
        lang="pt-BR"
        autoComplete="off"
        value={isoValue}
        aria-invalid={invalid || undefined}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
      />
    </span>
  );
}
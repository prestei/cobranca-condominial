"use client";

import { useEffect, useRef, useState, type InputHTMLAttributes } from "react";
import { Calendar } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import { formControlBaseClassName } from "@/components/ui/input";
import {
  aplicarMascaraDataPtBr,
  isoParaExibicaoDataPtBr,
  parseDataPtBrParaIso,
} from "@/lib/data-input";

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
 * Exibição `dd/mm/aaaa` na digitação + `input type="date"` (calendário nativo pelo ícone).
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
  const pickerRef = useRef<HTMLInputElement>(null);
  const [texto, setTexto] = useState(() => isoParaExibicaoDataPtBr(value));

  useEffect(() => {
    setTexto(isoParaExibicaoDataPtBr(value));
  }, [value]);

  const isoPicker = isoParaValorInputDate(value);

  function aplicarIso(iso: string) {
    onChange(iso);
    setTexto(iso ? isoParaExibicaoDataPtBr(iso) : "");
  }

  function abrirCalendario() {
    const picker = pickerRef.current;
    if (!picker || disabled) return;
    if (typeof picker.showPicker === "function") {
      try {
        picker.showPicker();
        return;
      } catch {
        // Alguns browsers só permitem showPicker dentro de um gesto do usuário; fallback abaixo.
      }
    }
    picker.focus();
    picker.click();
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
        disabled={disabled}
        className={`${formControlBaseClassName} pr-md ${paddingComIcone} ${controlStateClass(invalid)} w-full ${className ?? ""}`}
        type="text"
        inputMode="numeric"
        lang="pt-BR"
        placeholder={rest.placeholder ?? "dd/mm/aaaa"}
        autoComplete="off"
        value={texto}
        aria-invalid={invalid || undefined}
        onChange={(event) => setTexto(aplicarMascaraDataPtBr(event.target.value))}
        onBlur={(event) => {
          const iso = parseDataPtBrParaIso(texto);
          if (iso === null && texto.trim()) {
            setTexto(isoParaExibicaoDataPtBr(value));
          } else if (iso !== null) {
            aplicarIso(iso);
          }
          onBlur?.(event);
        }}
      />
      <input
        ref={pickerRef}
        type="date"
        lang="pt-BR"
        tabIndex={-1}
        aria-hidden
        disabled={disabled}
        className="sr-only"
        value={isoPicker}
        onChange={(event) => aplicarIso(event.target.value)}
      />
    </span>
  );
}
"use client";

import { useEffect, useState, type InputHTMLAttributes } from "react";
import { Calendar } from "lucide-react";
import { Input } from "@/components/ui/input";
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

/** Campo de data com máscara e placeholder no padrão brasileiro. */
export function DateInput({ value, onChange, invalid, onBlur, ...rest }: DateInputProps) {
  const [texto, setTexto] = useState(() => isoParaExibicaoDataPtBr(value));

  useEffect(() => {
    setTexto(isoParaExibicaoDataPtBr(value));
  }, [value]);

  return (
    <Input
      {...rest}
      icon={Calendar}
      type="text"
      inputMode="numeric"
      lang="pt-BR"
      placeholder={rest.placeholder ?? "dd/mm/aaaa"}
      autoComplete="off"
      value={texto}
      invalid={invalid}
      onChange={(event) => setTexto(aplicarMascaraDataPtBr(event.target.value))}
      onBlur={(event) => {
        const iso = parseDataPtBrParaIso(texto);
        if (iso === null && texto.trim()) {
          setTexto(isoParaExibicaoDataPtBr(value));
        } else if (iso !== null) {
          onChange(iso);
          setTexto(iso ? isoParaExibicaoDataPtBr(iso) : "");
        }
        onBlur?.(event);
      }}
    />
  );
}
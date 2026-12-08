"use client";

import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import type { ColunaPreVisualizacaoImportacao } from "@/components/importacao-pre-visualizacao/types";
import { valorBrutoCorrecaoColunaPrevia } from "@/components/importacao-pre-visualizacao/valor-bruto-correcao-previa";
import type { LinhaPreVisualizacaoImportacaoUi } from "@/components/importacao-pre-visualizacao/types";

type Props = {
  linha: LinhaPreVisualizacaoImportacaoUi;
  coluna: ColunaPreVisualizacaoImportacao;
  valorExibido: string;
  editavel: boolean;
  permissaoCorrigir: boolean;
  salvandoCampo: boolean;
  celulaAtiva: boolean;
  onAtivar: () => void;
  onDesativar: () => void;
  onSalvar: (linha: number, campos: Record<string, string>) => Promise<boolean>;
};

export function CelulaEdicaoImportacaoPrevia({
  linha,
  coluna,
  valorExibido,
  editavel,
  permissaoCorrigir,
  salvandoCampo,
  celulaAtiva,
  onAtivar,
  onDesativar,
  onSalvar,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [rascunho, setRascunho] = useState("");

  useEffect(() => {
    if (!celulaAtiva) return;
    setRascunho(valorBrutoCorrecaoColunaPrevia(linha, coluna));
    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
    return () => cancelAnimationFrame(frame);
  }, [celulaAtiva, linha, coluna]);

  async function confirmarEdicao() {
    const campo = coluna.campoNormalizado;
    if (!campo) {
      onDesativar();
      return;
    }
    const valorInicial = valorBrutoCorrecaoColunaPrevia(linha, coluna).trim();
    const proximo = rascunho.trim();
    if (proximo === valorInicial) {
      onDesativar();
      return;
    }
    if (!proximo) {
      onDesativar();
      return;
    }
    const ok = await onSalvar(linha.linha, { [campo]: proximo });
    if (ok) onDesativar();
  }

  if (!editavel || !permissaoCorrigir || !coluna.campoNormalizado) {
    return <span className="block truncate">{valorExibido}</span>;
  }

  if (celulaAtiva) {
    const alinhamentoDireita = coluna.alinhamento === "right";
    return (
      <Input
        ref={inputRef}
        type="text"
        value={rascunho}
        disabled={salvandoCampo}
        className={[
          "h-8 min-w-0 w-full max-w-full px-xs py-0 text-body-sm",
          alinhamentoDireita ? "text-right tabular-nums" : undefined,
        ]
          .filter(Boolean)
          .join(" ")}
        onChange={(event) => setRascunho(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            void confirmarEdicao();
          }
          if (event.key === "Escape") {
            event.preventDefault();
            onDesativar();
          }
        }}
        onBlur={() => {
          void confirmarEdicao();
        }}
        aria-label={`Editar ${coluna.rotulo}`}
      />
    );
  }

  return (
    <button
      type="button"
      className={[
        "block w-full min-h-8 truncate rounded-sm border border-transparent px-xs py-1 text-left transition-colors",
        "hover:border-border-subtle hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brass",
        coluna.alinhamento === "right" ? "text-right tabular-nums" : undefined,
        linha.ignoradoPeloUsuario ? "cursor-not-allowed opacity-70" : "cursor-text",
      ]
        .filter(Boolean)
        .join(" ")}
      title={typeof valorExibido === "string" && valorExibido !== "—" ? `Editar: ${valorExibido}` : `Editar ${coluna.rotulo}`}
      disabled={salvandoCampo || linha.ignoradoPeloUsuario}
      onClick={() => onAtivar()}
    >
      {valorExibido}
    </button>
  );
}
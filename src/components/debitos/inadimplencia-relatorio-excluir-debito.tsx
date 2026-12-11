"use client";

import { useState, type ReactNode } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import { TableCell } from "@/components/ui/table";
import type { Debito } from "@/data/catalogo";

export type ExcluirDebitoRelatorioConfig = {
  onExcluir: (debito: Debito) => Promise<boolean>;
};

function rotuloExcluirDebito(debito: Debito) {
  return debito.descricao?.trim() || debito.referencia?.trim() || "lançamento";
}

export function BotaoExcluirDebitoRelatorio({
  debito,
  onExcluir,
  className,
}: {
  debito: Debito;
  onExcluir: (debito: Debito) => Promise<boolean>;
  className?: string;
}) {
  const [excluindo, setExcluindo] = useState(false);

  return (
    <button
      type="button"
      disabled={excluindo}
      aria-label={`Excluir ${rotuloExcluirDebito(debito)}`}
      title="Excluir lançamento"
      className={[
        "inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-on-surface-variant transition-colors",
        "hover:bg-surface-subtle hover:text-error focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass",
        "disabled:cursor-not-allowed disabled:opacity-60",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      onClick={() => {
        if (excluindo) return;
        setExcluindo(true);
        void onExcluir(debito).finally(() => setExcluindo(false));
      }}
    >
      {excluindo ? (
        <Icon icon={Loader2} size="sm" className="animate-spin" aria-hidden />
      ) : (
        <Icon icon={Trash2} size="sm" aria-hidden />
      )}
    </button>
  );
}

export const relatorioColunaAcaoTableCellClassName =
  "w-10 shrink-0 whitespace-nowrap !p-0 align-middle";

export function RelatorioColunaAcaoConteudo({ children }: { children?: ReactNode }) {
  return <div className="flex min-h-8 items-center justify-end pr-md">{children}</div>;
}

export function CelulaAcaoRelatorio({
  children,
  ariaHidden,
}: {
  children?: ReactNode;
  ariaHidden?: boolean;
}) {
  return (
    <TableCell align="right" className={relatorioColunaAcaoTableCellClassName} aria-hidden={ariaHidden}>
      <RelatorioColunaAcaoConteudo>{children}</RelatorioColunaAcaoConteudo>
    </TableCell>
  );
}

export function CelulaExcluirDebitoRelatorio({
  debito,
  onExcluir,
}: {
  debito: Debito;
  onExcluir: (debito: Debito) => Promise<boolean>;
}) {
  return (
    <CelulaAcaoRelatorio>
      <BotaoExcluirDebitoRelatorio debito={debito} onExcluir={onExcluir} />
    </CelulaAcaoRelatorio>
  );
}
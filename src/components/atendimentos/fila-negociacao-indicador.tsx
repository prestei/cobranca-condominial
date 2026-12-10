import { textoIndicadorNegociacaoFila, type FilaNegociacaoResumo } from "@/shared/lib/negociacao-fila-reflexo";

type Props = {
  negociacao: FilaNegociacaoResumo | null | undefined;
  className?: string;
};

/** Linha auxiliar na fila / detalhe do caso com status da proposta e valor. */
export function FilaNegociacaoIndicador({ negociacao, className }: Props) {
  if (!negociacao) return null;
  return (
    <p className={`text-body-sm text-on-surface-variant ${className ?? ""}`.trim()}>
      {textoIndicadorNegociacaoFila(negociacao)}
    </p>
  );
}
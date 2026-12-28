"use client";

import { Alert } from "@/components/ui/alert";
import { MARCADORES_MINUTA_UI } from "@/shared/constants/minuta-marcadores";

export function MinutasGuiaInterativo() {
  return (
    <Alert variant="info" title="Como funciona">
      <ol className="list-none space-y-1 p-0">
        <li className="flex gap-sm">
          <span className="shrink-0 font-semibold tabular-nums text-primary-container">1.</span>
          <span>
            Edite o texto do termo nos <strong className="font-semibold text-on-surface">Docs do Google</strong>. O
            nome do arquivo deve começar com <strong className="font-semibold text-on-surface">minuta</strong>.
          </span>
        </li>
        <li className="flex gap-sm">
          <span className="shrink-0 font-semibold tabular-nums text-primary-container">2.</span>
          <span>Nesta tela, escolha qual documento usar em cada negociação.</span>
        </li>
        <li className="flex gap-sm">
          <span className="shrink-0 font-semibold tabular-nums text-primary-container">3.</span>
          <span>
            No modelo, use variáveis entre colchetes (ex.:{" "}
            <code className="font-mono text-[0.8125rem] text-on-surface">[CREDOR_NOME]</code>) e linguagem neutra com{" "}
            <strong className="font-semibold text-on-surface">(a)</strong> (ex.: CONDÔMINO(A) DEVEDOR(A), residente e
            domiciliado(a)). Na proposta, o sistema preenche com os dados do acordo.
          </span>
        </li>
      </ol>
      <details className="mt-xs group">
        <summary className="cursor-pointer text-body-sm font-medium text-primary-container marker:content-none [&::-webkit-details-marker]:hidden">
          <span className="underline-offset-2 group-open:underline">Ver variáveis disponíveis</span>
        </summary>
        <ul
          className="mt-xs grid list-none grid-cols-1 gap-x-md gap-y-0.5 overflow-x-hidden rounded-md border border-border-subtle/80 bg-surface-card/80 p-xs text-body-sm leading-snug min-[720px]:grid-cols-2 min-[1100px]:grid-cols-3"
          aria-label="Variáveis da minuta"
        >
          {MARCADORES_MINUTA_UI.map((item) => (
            <li key={item.token} className="min-w-0">
              <span className="font-mono text-[0.8125rem] text-primary-container">{item.token}</span>
              <span className="text-on-surface-variant"> · {item.rotulo}</span>
            </li>
          ))}
        </ul>
      </details>
    </Alert>
  );
}
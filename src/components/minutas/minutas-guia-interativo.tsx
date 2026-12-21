"use client";

import { Alert } from "@/components/ui/alert";
import { MARCADORES_MINUTA_UI } from "@/shared/constants/minuta-marcadores";

export function MinutasGuiaInterativo() {
  return (
    <Alert variant="info" title="Como funciona">
      <p>
        O texto do termo é editado nos <strong className="font-semibold text-on-surface">Docs do Google</strong> (nome
        começando com <strong className="font-semibold text-on-surface">minuta</strong>). Aqui você só escolhe qual
        documento usar na negociação. Use variáveis entre colchetes no modelo — na proposta, o sistema substitui pelos
        dados do acordo.
      </p>
      <details className="mt-sm group">
        <summary className="cursor-pointer text-body-sm font-medium text-primary-container marker:content-none [&::-webkit-details-marker]:hidden">
          <span className="underline-offset-2 group-open:underline">Ver variáveis disponíveis</span>
        </summary>
        <ul
          className="mt-sm max-h-36 list-none space-y-xs overflow-y-auto rounded-md border border-border-subtle/80 bg-surface-card/80 p-sm text-body-sm min-[640px]:columns-2 min-[640px]:gap-x-md"
          aria-label="Variáveis da minuta"
        >
          {MARCADORES_MINUTA_UI.map((item) => (
            <li key={item.token} className="break-inside-avoid">
              <span className="font-mono text-primary-container">{item.token}</span>
              <span className="text-on-surface-variant"> — {item.rotulo}</span>
            </li>
          ))}
        </ul>
      </details>
    </Alert>
  );
}
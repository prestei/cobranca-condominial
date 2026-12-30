"use client";

import { Badge } from "@/components/ui/badge";
import type { FaseOperacionalUnidadeListagem } from "@/shared/lib/fase-operacional-unidade-listagem";

type Props = {
  fase: FaseOperacionalUnidadeListagem | null;
};

export function UnidadeFaseOperacionalBadge({ fase }: Props) {
  if (!fase) {
    return <span className="text-on-surface-variant">—</span>;
  }
  return (
    <Badge variant={fase.variant} className="max-w-full truncate">
      {fase.rotulo}
    </Badge>
  );
}
"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { MinutaEditorPage } from "@/components/minutas/minuta-editor-page";
import { idMinutaEhPadraoFabrica } from "@/lib/minutas/ids";

export default function MinutaEditarPage() {
  const params = useParams();
  const router = useRouter();
  const id = params && typeof params.id === "string" ? params.id : undefined;

  useEffect(() => {
    if (id && idMinutaEhPadraoFabrica(id)) {
      router.replace("/minutas/padrao/editar");
    }
  }, [id, router]);

  if (id && idMinutaEhPadraoFabrica(id)) {
    return null;
  }

  return <MinutaEditorPage minutaId={id} />;
}
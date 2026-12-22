"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { idMinutaEhPadraoFabrica } from "@/lib/minutas/modelo";

export default function MinutaEditarPage() {
  const params = useParams();
  const router = useRouter();
  const id = params && typeof params.id === "string" ? params.id : undefined;

  useEffect(() => {
    if (!id) {
      router.replace("/minutas");
      return;
    }
    if (idMinutaEhPadraoFabrica(id)) {
      router.replace("/minutas?editar=padrao");
      return;
    }
    router.replace(`/minutas?editar=${encodeURIComponent(id)}`);
  }, [id, router]);

  return null;
}
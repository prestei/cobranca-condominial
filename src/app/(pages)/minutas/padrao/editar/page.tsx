"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function MinutaPadraoEditarPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/minutas?editar=padrao");
  }, [router]);

  return null;
}
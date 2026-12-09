"use client";

import { useParams } from "next/navigation";
import { MinutaEditorPage } from "@/components/minutas/minuta-editor-page";

export default function MinutaEditarPage() {
  const params = useParams();
  const id = params && typeof params.id === "string" ? params.id : undefined;
  return <MinutaEditorPage minutaId={id} />;
}
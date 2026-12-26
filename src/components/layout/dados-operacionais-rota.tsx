"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { useCadastrosStatus } from "@/context/cadastros-context";
import { usePermissao } from "@/hooks/use-permissao";
import { modulosParaPathname } from "@/lib/client/modulos-por-rota";

function precisaColaboradoresParaGestaoAtendimentos(pathname: string, podeCriarUsuario: boolean) {
  if (!podeCriarUsuario) return false;
  return pathname.startsWith("/atendimentos") || pathname.startsWith("/minha-agenda");
}

/** Dispara apenas as requisições de domínio necessárias para a rota atual. */
export function DadosOperacionaisRota() {
  const pathname = usePathname() ?? "/";
  const { user, loading: sessaoCarregando } = useAuth();
  const { pode } = usePermissao();
  const { ensureModulo, ensureModulos, loading: referenciasCarregando } = useCadastrosStatus();
  const gestaoAtendimentos = precisaColaboradoresParaGestaoAtendimentos(pathname, pode("usuarios", "criar"));

  useEffect(() => {
    if (sessaoCarregando || referenciasCarregando || !user?.userId) return;
    if (!gestaoAtendimentos) return;
    void ensureModulos(["cargos", "usuarios"]);
  }, [ensureModulos, gestaoAtendimentos, referenciasCarregando, sessaoCarregando, user?.userId]);

  useEffect(() => {
    if (sessaoCarregando || referenciasCarregando || !user?.userId) return;
    const modulos = modulosParaPathname(pathname);
    if (modulos.length === 0) return;
    let cancelado = false;
    void (async () => {
      for (const modulo of modulos) {
        if (cancelado) break;
        await ensureModulo(modulo);
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [ensureModulo, pathname, referenciasCarregando, sessaoCarregando, user?.userId]);

  return null;
}
"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { useCadastrosStatus } from "@/context/cadastros-context";
import { usePermissao } from "@/hooks/use-permissao";
import type { ModuloDadosOperacionais } from "@/lib/client/dados-operacionais-fetch";

function modulosParaPathname(pathname: string): ModuloDadosOperacionais[] {
  if (pathname === "/" || pathname.startsWith("/dashboard")) {
    return ["atendimentos", "debitos"];
  }
  if (pathname.startsWith("/debitos")) {
    return ["debitos"];
  }
  if (pathname.startsWith("/importacoes")) {
    return ["debitos", "negociacoes"];
  }
  if (pathname.startsWith("/atendimentos") || pathname.startsWith("/minha-agenda")) {
    return ["debitos", "atendimentos", "negociacoes", "juridico"];
  }
  if (pathname.startsWith("/negociacoes")) {
    return ["negociacoes", "debitos"];
  }
  if (pathname.startsWith("/juridico")) {
    return ["juridico", "debitos", "negociacoes"];
  }
  if (pathname.startsWith("/relatorios")) {
    return ["atendimentos", "debitos", "usuarios"];
  }
  if (pathname.startsWith("/unidades") || pathname.startsWith("/condominios")) {
    return ["debitos"];
  }
  if (pathname.startsWith("/cargos")) {
    return ["cargos", "usuarios"];
  }
  if (pathname.startsWith("/usuarios")) {
    return ["usuarios", "cargos"];
  }
  if (pathname.startsWith("/auditoria")) {
    return ["usuarios"];
  }
  if (pathname.startsWith("/minutas")) {
    return ["negociacoes", "debitos"];
  }
  if (pathname.startsWith("/integracao-whatsapp") || pathname.includes("disparo")) {
    return ["debitos"];
  }
  return [];
}

function precisaColaboradoresParaGestaoAtendimentos(pathname: string, podeCriarUsuario: boolean) {
  if (!podeCriarUsuario) return false;
  return pathname.startsWith("/atendimentos") || pathname.startsWith("/minha-agenda");
}

/** Dispara apenas as requisições de domínio necessárias para a rota atual. */
export function DadosOperacionaisRota() {
  const pathname = usePathname() ?? "/";
  const { user, loading: sessaoCarregando } = useAuth();
  const { pode } = usePermissao();
  const { ensureModulos, loading: referenciasCarregando } = useCadastrosStatus();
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
    void ensureModulos(modulos);
  }, [ensureModulos, pathname, referenciasCarregando, sessaoCarregando, user?.userId]);

  return null;
}
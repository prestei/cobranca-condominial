import type { ModuloDadosOperacionais } from "@/lib/client/dados-operacionais-fetch";

/** Módulos operacionais a pré-carregar conforme a rota do menu. */
export function modulosParaPathname(pathname: string): ModuloDadosOperacionais[] {
  if (pathname === "/" || pathname.startsWith("/dashboard")) {
    return [];
  }
  if (pathname.startsWith("/debitos")) {
    /** Propostas Aceitas / «Em acordo» entram em `unidadePodeIniciarAtendimento`. */
    return ["negociacoes"];
  }
  if (pathname.startsWith("/importacoes")) {
    return ["negociacoes"];
  }
  if (pathname.startsWith("/atendimentos") || pathname.startsWith("/minha-agenda")) {
    return [];
  }
  if (pathname.startsWith("/negociacoes")) {
    return ["negociacoes"];
  }
  if (pathname.startsWith("/juridico")) {
    return ["juridico"];
  }
  if (pathname.startsWith("/relatorios")) {
    return ["atendimentos", "usuarios"];
  }
  if (pathname.startsWith("/unidades") || pathname.startsWith("/condominios")) {
    return [];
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
    return ["negociacoes"];
  }
  if (pathname.startsWith("/integracao-whatsapp") || pathname.includes("disparo")) {
    return [];
  }
  return [];
}

/** Pré-carrega apenas o primeiro módulo pesado da rota (evita rajada no hover). */
export function moduloLeveParaPrefetch(pathname: string): ModuloDadosOperacionais | null {
  const modulos = modulosParaPathname(pathname);
  return modulos[0] ?? null;
}
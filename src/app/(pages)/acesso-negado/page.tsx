"use client";

import { Suspense, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ShieldOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { PageContent, PageHeader } from "@/components/layout/page-header";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { useAuth } from "@/context/auth-context";
import { usePermissao } from "@/hooks/use-permissao";
import { destinoSeguroAposLogin } from "@/lib/auth/destino-pos-login";
import { podeAcessarRota } from "@/lib/permissions/check";
import { MODULOS_PERMISSAO, moduloDaRota, type ModuloPermissao } from "@/lib/permissions/modulos";

function moduloPermissaoDeQuery(id: string): ModuloPermissao | null {
  return MODULOS_PERMISSAO.some((item) => item.id === id) ? (id as ModuloPermissao) : null;
}

function AcessoNegadoConteudo() {
  const router = useRouter();
  const params = useSearchParams();
  const { refresh } = useAuth();
  const moduloId = params?.get("modulo") ?? "";
  const modulo = MODULOS_PERMISSAO.find((item) => item.id === moduloId);
  const { permissoes, carregando } = usePermissao();
  const destinoPrincipal = carregando ? "/" : destinoSeguroAposLogin("/", permissoes);
  const voltarEhInicio = destinoPrincipal === "/" || destinoPrincipal.startsWith("/?");

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (carregando) return;
    const from = params?.get("from")?.trim();
    if (from && from.startsWith("/") && !from.startsWith("//")) {
      const caminho = from.split("?")[0] ?? from;
      if (podeAcessarRota(permissoes, moduloDaRota(caminho))) {
        router.replace(from);
        return;
      }
    }
    const moduloNegado = moduloPermissaoDeQuery(moduloId);
    if (moduloNegado && podeAcessarRota(permissoes, moduloNegado)) {
      const destino = destinoSeguroAposLogin("/", permissoes);
      if (destino !== "/acesso-negado") router.replace(destino);
    }
  }, [carregando, moduloId, params, permissoes, router]);

  return (
    <WorkspaceShell>
      <PageHeader icon={ShieldOff} title="Acesso restrito" />
      <PageContent>
        <EmptyState
          icon={<Icon icon={ShieldOff} size="lg" />}
          title="Você não tem permissão para esta área"
          description={
            modulo
              ? `Seu cargo não inclui permissão de visualização em ${modulo.label}. Peça ao administrador para ajustar o cargo em Cargos.`
              : "Seu cargo não inclui permissão para acessar esta página. Peça ao administrador para ajustar o cargo."
          }
          action={
            destinoPrincipal === "/acesso-negado" ? undefined : (
              <Link href={destinoPrincipal} className="inline-flex">
                <Button size="sm" type="button" disabled={carregando}>
                  {voltarEhInicio ? "Voltar ao início" : "Ir para área liberada"}
                </Button>
              </Link>
            )
          }
        />
      </PageContent>
    </WorkspaceShell>
  );
}

export default function AcessoNegadoPage() {
  return (
    <Suspense fallback={null}>
      <AcessoNegadoConteudo />
    </Suspense>
  );
}

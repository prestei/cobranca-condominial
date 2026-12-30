"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LayoutDashboard } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { PageContent, PageHeader } from "@/components/layout/page-header";
import { SkeletonDashboard } from "@/components/ui/skeleton";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { tituloInicio, usuarioSessaoApp } from "@/data/catalogo";
import { useAuth } from "@/context/auth-context";
import { resolverPerfilOperacional } from "@/lib/perfil-operacional";
import { useCadastros } from "@/context/cadastros-context";
import type { DashboardPayload } from "@/shared/types/dashboard";
import { resolverPeriodo, type PeriodValue } from "@/lib/periodo";
import { DashboardAdministradoraView } from "@/components/dashboard/dashboard-administradora-view";
import { DashboardAtendenteView } from "@/components/dashboard/dashboard-atendente-view";
import { DashboardAdvogadoView } from "@/components/dashboard/dashboard-advogado-view";
import { DashboardComemoracaoFaixa } from "@/components/dashboard/dashboard-comemoracao-faixa";
export function DashboardHome() {
  const router = useRouter();
  const { user: sessao, permissoes, loading: sessaoCarregando } = useAuth();
  const perfilOperacionalSessao = permissoes ? resolverPerfilOperacional(permissoes) : null;
  const cadastros = useCadastros();
  const usuario = usuarioSessaoApp(cadastros, sessao?.userId, sessao);
  const [dados, setDados] = useState<DashboardPayload | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [periodoAdmin, setPeriodoAdmin] = useState<PeriodValue>({ preset: "30", de: "", ate: "" });

  const carregar = useCallback(async () => {
    if (!sessao?.userId) return;
    setCarregando(true);
    setErro(null);
    try {
      const hoje = new Date().toISOString().slice(0, 10);
      const { inicio, fim } = resolverPeriodo(periodoAdmin, hoje);
      const params = new URLSearchParams();
      if (fim) params.set("dataBase", fim);
      if (inicio) params.set("operacaoDe", inicio);
      if (fim) params.set("operacaoAte", fim);
      const query = params.toString();
      const response = await fetch(`/api/dashboard${query ? `?${query}` : ""}`, { credentials: "same-origin" });
      const contentType = response.headers.get("content-type") ?? "";
      if (!contentType.includes("application/json")) {
        if (response.status === 401) {
          router.replace("/login?from=/");
          return;
        }
        setErro("Não foi possível carregar o dashboard.");
        setDados(null);
        return;
      }
      const body = (await response.json()) as { dashboard?: DashboardPayload; error?: string };
      if (response.status === 401) {
        router.replace("/login?from=/");
        return;
      }
      if (!response.ok) {
        setDados(null);
        setErro(body.error ?? "Não foi possível carregar o dashboard.");
        return;
      }
      const payload = body.dashboard;
      if (!payload || typeof payload !== "object" || !("perfil" in payload)) {
        setErro("Resposta inválida do servidor.");
        setDados(null);
        return;
      }
      setDados(payload);
    } catch {
      setErro("Falha de comunicação ao carregar o dashboard.");
      setDados(null);
    } finally {
      setCarregando(false);
    }
  }, [router, sessao?.userId, periodoAdmin]);

  useEffect(() => {
    if (sessaoCarregando) return;
    if (!sessao?.userId) {
      router.replace("/login?from=/");
      return;
    }
    void carregar();
  }, [carregar, router, sessao?.userId, sessaoCarregando]);

  const chaveGrafico = dados
    ? `dash|${dados.perfil}|${dados.dataBase}|${dados.operacao?.periodo.inicio ?? ""}|${dados.operacao?.periodo.fim ?? ""}`
    : "dash";
  const perfilAtendente = !carregando && !erro && dados?.perfil === "atendente";
  const perfilAdvogado = !carregando && !erro && dados?.perfil === "advogado";
  const perfilAdministradora = !carregando && !erro && dados?.perfil === "administradora";

  return (
    <WorkspaceShell>
      {perfilAtendente || perfilAdvogado || perfilAdministradora || perfilOperacionalSessao === "atendente" ? null : (
        <PageHeader
          icon={LayoutDashboard}
          title={tituloInicio(usuario.name)}
          description="Visão operacional da carteira."
        />
      )}
      <PageContent className="flex flex-col gap-xl">
        {!carregando && !erro ? <DashboardComemoracaoFaixa /> : null}

        {carregando ? (
          <SkeletonDashboard
            label="Carregando dashboard"
            layout={perfilOperacionalSessao === "atendente" ? "compact" : "home-administradora"}
            metrics={4}
            panels={2}
          />
        ) : null}

        {!carregando && erro ? (
          <Alert variant="error" title="Erro ao carregar">
            {erro}
            <div className="mt-md">
              <Button size="sm" variant="secondary" onClick={() => void carregar()}>
                Tentar novamente
              </Button>
            </div>
          </Alert>
        ) : null}

        {!carregando && !erro && dados?.perfil === "administradora" ? (
          <DashboardAdministradoraView
            dados={dados}
            chaveGrafico={chaveGrafico}
            nomeUsuario={usuario.name}
            periodo={periodoAdmin}
            onPeriodoChange={setPeriodoAdmin}
          />
        ) : null}

        {perfilAtendente && dados?.perfil === "atendente" ? (
          <DashboardAtendenteView dados={dados} nomeUsuario={usuario.name} />
        ) : null}

        {!carregando && !erro && dados?.perfil === "advogado" ? (
          <DashboardAdvogadoView
            dados={dados}
            cadastros={cadastros}
            nomeUsuario={usuario.name}
            chaveGrafico={chaveGrafico}
          />
        ) : null}
      </PageContent>
    </WorkspaceShell>
  );
}

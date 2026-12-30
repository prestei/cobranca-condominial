"use client";

import { Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Handshake } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { EmptyState } from "@/components/ui/empty-state";
import { PageContent, PageHeader } from "@/components/layout/page-header";
import { SkeletonListPage } from "@/components/ui/skeleton";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { NegociacaoNovaPropostaSheet } from "@/components/negociacoes/negociacao-nova-proposta-sheet";
import { NegociacoesPainel } from "@/components/negociacoes/negociacoes-painel";
import { PropostaNegociacaoExclusiva } from "@/components/negociacoes/proposta-negociacao-exclusiva";
import { agruparPropostasPorAtendente } from "@/components/negociacoes/negociacoes-por-atendente-lista";
import { agruparPropostasPorCondominio } from "@/components/negociacoes/negociacoes-por-condominio-lista";
import { type PropostaNegociacao } from "@/data/catalogo";
import { useCadastros, useCadastrosStatus } from "@/context/cadastros-context";
import { useGarantirDadosOperacionais } from "@/hooks/use-garantir-dados-operacionais";
import { usePermissao } from "@/hooks/use-permissao";
import { calcularResumoAcordo } from "@/lib/acordos/resumo";
import { propostaAcordoQuitado } from "@/lib/negociacoes/helpers";
import { pendingAgreementPipelineStep } from "@/shared/lib/agreement-pipeline";
import { parsePropostaNegociacaoId } from "@/lib/api/parse-proposta-id";
import { resolverPerfilOperacional } from "@/lib/perfil-operacional";

const negociacoesPageHeaderClassName = "max-md:py-sm max-md:[&_h1]:leading-tight max-md:[&_p]:leading-snug";

function descricaoPaginaNegociacoes(advogado: boolean): ReactNode {
  return (
    <>
      <span className="block truncate min-[768px]:hidden">
        {advogado ? "Propostas e acordos na sua alçada." : "Propostas, alçada e parcelas."}
      </span>
      <span className="hidden min-[768px]:block">
        {advogado
          ? "Propostas sob sua alçada, decisões e acompanhamento de acordos nos seus condomínios."
          : "Centro exclusivo de propostas, alçada e acompanhamento de parcelas."}
      </span>
    </>
  );
}

function NegociacoesPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const cadastros = useCadastros();
  const {
    sincronizarAposNegociacao,
    ensureModulo,
    modulosCarregados,
    moduloCarregando,
  } = useCadastrosStatus();
  const { pode, permissoes, carregando: permissoesCarregando } = usePermissao();

  const podeLer = pode("negociacoes", "ler") || pode("atendimentos", "ler");
  const podeCriar = pode("negociacoes", "criar") || pode("atendimentos", "criar");
  const perfil = useMemo(() => resolverPerfilOperacional(permissoes), [permissoes]);

  useGarantirDadosOperacionais("negociacoes", "usuarios", "cargos");

  const [propostas, setPropostas] = useState<PropostaNegociacao[]>([]);
  const [carregandoApi, setCarregandoApi] = useState(true);
  const [erro, setErro] = useState("");

  const statusParam = searchParams?.get("status")?.trim();
  const statusInicial =
    !statusParam || statusParam === "todos" || statusParam === "pendentes" || statusParam === "etapas_pendentes"
      ? "pendentes"
      : statusParam;
  const [status, setStatus] = useState(statusInicial);
  const [novaOpen, setNovaOpen] = useState(false);

  const [visao, setVisao] = useState<"condominio" | "atendente">("atendente");

  const propostaSelecionadaId = (() => {
    const raw = searchParams?.get("proposta")?.trim();
    return raw ? parsePropostaNegociacaoId(raw) : null;
  })();
  const negociacoesNoContexto =
    modulosCarregados.has("negociacoes") && !moduloCarregando("negociacoes");
  /** Lista sempre via API (escopo do usuário); o contexto carrega parcelas/pagamentos para métricas. */
  const carregando = carregandoApi;

  const carregar = useCallback(async () => {
    if (!podeLer) {
      setPropostas([]);
      setCarregandoApi(false);
      return;
    }
    setCarregandoApi(true);
    setErro("");
    try {
      const params = new URLSearchParams();
      if (status !== "pendentes" && status !== "quitadas") {
        params.set("status", status);
      } else if (status === "quitadas") params.set("status", "Aceita");
      const qs = params.toString();
      const response = await fetch(qs ? `/api/propostas?${qs}` : "/api/propostas", { credentials: "same-origin" });
      const payload = (await response.json()) as { error?: string; propostas?: PropostaNegociacao[] };
      if (!response.ok) {
        setPropostas([]);
        setErro(payload.error ?? "Não foi possível carregar as propostas.");
        return;
      }
      setPropostas(payload.propostas ?? []);
    } finally {
      setCarregandoApi(false);
    }
  }, [podeLer, status]);

  const recarregarPropostas = useCallback(() => {
    void sincronizarAposNegociacao();
    void carregar();
  }, [carregar, sincronizarAposNegociacao]);

  const selecionarProposta = useCallback(
    (id: number | null) => {
      const params = new URLSearchParams(searchParams?.toString() ?? "");
      if (id) params.set("proposta", String(id));
      else params.delete("proposta");
      const qs = params.toString();
      router.replace(qs ? `/negociacoes?${qs}` : "/negociacoes", { scroll: false });
    },
    [router, searchParams],
  );

  useEffect(() => {
    if (!podeLer) {
      setPropostas([]);
      setCarregandoApi(false);
      return;
    }
    void carregar();
  }, [carregar, podeLer]);

  useEffect(() => {
    if (!podeLer || negociacoesNoContexto) return;
    void ensureModulo("negociacoes");
  }, [ensureModulo, negociacoesNoContexto, podeLer]);

  useEffect(() => {
    if (searchParams?.get("novo") === "1" && podeCriar) {
      setNovaOpen(true);
      const params = new URLSearchParams(searchParams?.toString() ?? "");
      params.delete("novo");
      const qs = params.toString();
      router.replace(qs ? `/negociacoes?${qs}` : "/negociacoes");
    }
  }, [podeCriar, router, searchParams]);

  const resumoPorProposta = useMemo(() => {
    const mapa = new Map<number, ReturnType<typeof calcularResumoAcordo>>();
    for (const proposta of propostas) {
      if (proposta.status !== "Aceita") continue;
      const parcelas = cadastros.parcelasAcordo.filter((item) => item.propostaId === proposta.id);
      const pagamentos = cadastros.pagamentosAcordo.filter((item) => item.propostaId === proposta.id);
      mapa.set(proposta.id, calcularResumoAcordo(proposta, parcelas, pagamentos));
    }
    return mapa;
  }, [propostas, cadastros.parcelasAcordo, cadastros.pagamentosAcordo]);

  const acordoQuitado = useCallback(
    (proposta: PropostaNegociacao) => propostaAcordoQuitado(proposta, resumoPorProposta.get(proposta.id)),
    [resumoPorProposta],
  );

  /** Escopo (condomínio do advogado, carteira, autor etc.) já aplicado em `GET /api/propostas`. */
  const filtradasEscopo = propostas;

  const propostasVisiveis = useMemo(() => {
    if (status === "quitadas") {
      return filtradasEscopo.filter(acordoQuitado);
    }
    return filtradasEscopo.filter((item) => !acordoQuitado(item));
  }, [acordoQuitado, filtradasEscopo, status]);

  const gruposCondominio = useMemo(
    () => agruparPropostasPorCondominio(propostasVisiveis, cadastros),
    [cadastros, propostasVisiveis],
  );

  const gruposAtendente = useMemo(
    () => agruparPropostasPorAtendente(propostasVisiveis, cadastros),
    [cadastros, propostasVisiveis],
  );

  const metricas = useMemo(() => {
    const ativas = filtradasEscopo.filter((item) => !acordoQuitado(item));
    const emAnalise = ativas.filter((item) => item.status === "Em análise").length;
    const aceitas = ativas.filter((item) => item.status === "Aceita");
    let parcelasVencidas = 0;
    let acordosComDescumprimento = 0;
    for (const proposta of aceitas) {
      const resumo = resumoPorProposta.get(proposta.id);
      if (!resumo) continue;
      parcelasVencidas += resumo.parcelasVencidas;
      if (resumo.potencialDescumprimento) acordosComDescumprimento += 1;
    }
    const etapasPendentes = filtradasEscopo.filter(
      (item) => pendingAgreementPipelineStep(item) != null,
    ).length;
    return {
      total: ativas.length,
      emAnalise,
      aceitas: aceitas.length,
      parcelasVencidas,
      acordosComDescumprimento,
      etapasPendentes,
    };
  }, [acordoQuitado, filtradasEscopo, resumoPorProposta]);

  if (permissoesCarregando) {
    return (
      <WorkspaceShell>
        <PageHeader
          icon={Handshake}
          title="Negociações"
          description={descricaoPaginaNegociacoes(false)}
          className={negociacoesPageHeaderClassName}
        />
        <PageContent>
          <SkeletonListPage />
        </PageContent>
      </WorkspaceShell>
    );
  }

  if (!podeLer) {
    return (
      <WorkspaceShell>
        <PageHeader
          icon={Handshake}
          title="Negociações"
          description={descricaoPaginaNegociacoes(false)}
          className={negociacoesPageHeaderClassName}
        />
        <PageContent>
          <EmptyState title="Sem permissão" description="Você não pode consultar negociações." />
        </PageContent>
      </WorkspaceShell>
    );
  }

  return (
    <WorkspaceShell>
      {propostaSelecionadaId ? (
        <PropostaNegociacaoExclusiva
          propostaId={propostaSelecionadaId}
          cadastros={cadastros}
          onVoltar={() => selecionarProposta(null)}
          onRecarregar={recarregarPropostas}
        />
      ) : (
        <>
          <PageHeader
            icon={Handshake}
            title="Negociações"
            description={descricaoPaginaNegociacoes(perfil === "advogado")}
            className={negociacoesPageHeaderClassName}
          />
          <PageContent>
            {carregando ? (
              <SkeletonListPage />
            ) : (
              <NegociacoesPainel
                cadastros={cadastros}
                metricas={metricas}
                resumoPorProposta={resumoPorProposta}
                selecionadaId={propostaSelecionadaId}
                onSelecionar={selecionarProposta}
                onRecarregar={recarregarPropostas}
                erro={erro}
                status={status}
                onStatusChange={setStatus}
                visao={visao}
                onVisaoChange={setVisao}
                gruposCondominio={gruposCondominio}
                gruposAtendente={gruposAtendente}
              />
            )}
          </PageContent>
        </>
      )}

      <NegociacaoNovaPropostaSheet
        open={novaOpen}
        onOpenChange={setNovaOpen}
        onSalvo={recarregarPropostas}
      />
    </WorkspaceShell>
  );
}

export default function NegociacoesPage() {
  return (
    <Suspense fallback={<SkeletonListPage label="Carregando negociações" />}>
      <NegociacoesPageContent />
    </Suspense>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ExternalLink, FileText, Pencil, RefreshCw, Settings2, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { PageContent, PageHeader } from "@/components/layout/page-header";
import { SkeletonListPage } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { useAuth } from "@/context/auth-context";
import { usePermissao } from "@/hooks/use-permissao";
import { MinutaEditarSheet } from "@/components/minutas/minuta-editar-sheet";
import { ClicksignIntegracaoSheet } from "@/components/minutas/clicksign-integracao-sheet";
import { MinutasGuiaInterativo } from "@/components/minutas/minutas-guia-interativo";
import { useClicksignIntegracao } from "@/components/minutas/use-clicksign-integracao";
import { TIPOS_MINUTA_UI } from "@/shared/constants/minuta-marcadores";

export type MinutaListItem = {
  id: string | null;
  titulo: string;
  tipo: string;
  googleDocumentId: string;
  urlGoogleDocs: string;
  padrao: boolean;
  condominioIds: number[];
  vinculada: boolean;
  atualizadoEmDrive?: string | null;
};

export type MinutasListagemInicial =
  | { status: "ok"; minutas: MinutaListItem[] }
  | { status: "erro"; mensagem: string };

type MinutasListPageProps = {
  inicial?: MinutasListagemInicial;
};

function rotuloTipo(tipo: string) {
  return TIPOS_MINUTA_UI.find((item) => item.id === tipo)?.label ?? tipo;
}

type MinutasHeaderActionsProps = {
  exibirConfigurarAssinatura: boolean;
  clicksignCarregando: boolean;
  onConfigurarAssinatura: () => void;
  loading: boolean;
  onAtualizar: () => void;
};

/** Uma única ação no toolbar: no mobile o botão principal ocupa a linha; o refresh fica só no ícone. */
function MinutasHeaderActions({
  exibirConfigurarAssinatura,
  clicksignCarregando,
  onConfigurarAssinatura,
  loading,
  onAtualizar,
}: MinutasHeaderActionsProps) {
  return (
    <div
      className={`flex w-full items-stretch gap-sm min-[768px]:w-auto min-[768px]:items-center ${exibirConfigurarAssinatura ? "" : "justify-end"}`}
    >
      {exibirConfigurarAssinatura ?
        <Button
          type="button"
          variant="outline"
          size="md"
          className="min-w-0 flex-1 !w-auto min-[768px]:flex-none"
          disabled={clicksignCarregando}
          onClick={onConfigurarAssinatura}
        >
          <Icon icon={Settings2} size="sm" />
          Configurar assinatura
        </Button>
      : null}
      <Button
        type="button"
        variant="ghost"
        size="md"
        className="shrink-0 !w-auto !px-sm"
        aria-label="Atualizar lista de documentos"
        title="Atualizar lista de documentos"
        disabled={loading}
        onClick={onAtualizar}
      >
        <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} aria-hidden />
      </Button>
    </div>
  );
}

export function MinutasListPage({ inicial }: MinutasListPageProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const { loading: sessaoCarregando } = useAuth();
  const { pode } = usePermissao();
  const podeLer = pode("minutas", "ler");
  const podeEditar = pode("minutas", "editar");
  const podeExcluir = pode("minutas", "excluir");
  const listagemServidorPronta = inicial?.status === "ok" || inicial?.status === "erro";
  const [minutas, setMinutas] = useState<MinutaListItem[]>(inicial?.status === "ok" ? inicial.minutas : []);
  const [loading, setLoading] = useState(!listagemServidorPronta);
  const [erroListagem, setErroListagem] = useState(inicial?.status === "erro" ? inicial.mensagem : "");
  const [excluirId, setExcluirId] = useState<string | null>(null);
  const [excluirGoogleDocumentId, setExcluirGoogleDocumentId] = useState<string | null>(null);
  const [sheetEditarOpen, setSheetEditarOpen] = useState(false);
  const [editarPadrao, setEditarPadrao] = useState(false);
  const [editarMinutaId, setEditarMinutaId] = useState<string | undefined>();
  const [editarGoogleDocumentId, setEditarGoogleDocumentId] = useState<string | undefined>();
  const [editarTituloDrive, setEditarTituloDrive] = useState("");
  const [editarVinculada, setEditarVinculada] = useState(false);
  const processouEditarQuery = useRef(false);
  const clicksign = useClicksignIntegracao({
    podeLer,
    sessaoPronta: !sessaoCarregando,
  });

  const carregar = useCallback(async () => {
    setLoading(true);
    setErroListagem("");
    try {
      const res = await fetch("/api/minutas", { credentials: "same-origin" });
      const data = (await res.json()) as { error?: string; minutas?: MinutaListItem[] };
      if (!res.ok) throw new Error(data.error ?? "Erro ao listar.");
      setMinutas(data.minutas ?? []);
    } catch (error) {
      const mensagem = error instanceof Error ? error.message : "Falha ao carregar.";
      setErroListagem(mensagem);
      setMinutas([]);
      toastRef.current({
        variant: "error",
        title: "Minutas",
        description: mensagem,
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const editar = searchParams?.get("editar");
    if (!editar) {
      processouEditarQuery.current = false;
      return;
    }
    if (processouEditarQuery.current) return;
    processouEditarQuery.current = true;
    if (editar === "padrao") {
      setEditarPadrao(true);
      setEditarMinutaId(undefined);
    } else {
      setEditarPadrao(false);
      setEditarMinutaId(editar);
    }
    setSheetEditarOpen(true);
    const params = new URLSearchParams(searchParams?.toString() ?? "");
    params.delete("editar");
    const query = params.toString();
    router.replace(query ? `/minutas?${query}` : "/minutas", { scroll: false });
  }, [router, searchParams]);

  function abrirEditar(item: MinutaListItem) {
    setEditarGoogleDocumentId(item.googleDocumentId);
    setEditarTituloDrive(item.titulo);
    setEditarVinculada(item.vinculada);
    if (item.padrao && item.id) {
      setEditarPadrao(true);
      setEditarMinutaId(item.id);
    } else {
      setEditarPadrao(false);
      setEditarMinutaId(item.id ?? undefined);
    }
    setSheetEditarOpen(true);
  }

  useEffect(() => {
    if (listagemServidorPronta) return;
    if (sessaoCarregando) return;
    if (!podeLer) {
      setErroListagem("Sem permissão para consultar minutas.");
      setMinutas([]);
      setLoading(false);
      return;
    }
    void carregar();
  }, [carregar, listagemServidorPronta, podeLer, sessaoCarregando]);

  const exibirSkeleton = !listagemServidorPronta && (sessaoCarregando || loading);

  async function confirmarExclusao() {
    if (!podeExcluir) return;
    const res =
      excluirGoogleDocumentId ?
        await fetch(
          `/api/minutas/vincular?googleDocumentId=${encodeURIComponent(excluirGoogleDocumentId)}`,
          { method: "DELETE" },
        )
      : excluirId ?
        await fetch(`/api/minutas/${excluirId}`, { method: "DELETE" })
      : null;
    if (!res) return;
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      toast({ variant: "error", title: "Exclusão", description: data.error });
      return;
    }
    setExcluirId(null);
    setExcluirGoogleDocumentId(null);
    await carregar();
  }

  return (
    <WorkspaceShell>
      <PageHeader
        icon={FileText}
        title="Minutas"
        description="Termos no Google Docs do escritório para as negociações."
        actions={
          <MinutasHeaderActions
            exibirConfigurarAssinatura={podeEditar && podeLer}
            clicksignCarregando={clicksign.carregando}
            onConfigurarAssinatura={() => clicksign.setSheetAberto(true)}
            loading={loading}
            onAtualizar={() => void carregar()}
          />
        }
      />
      <PageContent className="relative flex min-h-[calc(100dvh-12.5rem)] flex-col gap-md">
        <MinutasGuiaInterativo />
        <div className="flex flex-col gap-md">
          {exibirSkeleton ?
            <SkeletonListPage rows={3} showMetrics={false} showFilters={false} label="Carregando minutas" />
          : erroListagem ?
            <div className="flex min-h-[12rem] w-full flex-col items-center justify-center min-[900px]:min-h-[220px]">
              <EmptyState
                icon={<Icon icon={FileText} size="lg" />}
                title="Não foi possível carregar"
                description={
                  erroListagem.includes("permissão") ?
                    "Peça ao administrador do escritório para liberar o módulo Minutas no seu cargo."
                  : erroListagem
                }
                className="py-md"
              />
            </div>
          : minutas.length === 0 ?
            <EmptyState
              icon={<Icon icon={FileText} size="lg" />}
              title="Nenhum documento encontrado"
              description="Crie Docs do Google com o nome começando por minuta (ex.: minuta-oficial). Eles aparecem nesta lista quando estiverem na conta do escritório."
            />
          : <ul
              className="grid list-none gap-md p-0 grid-cols-1 min-[640px]:grid-cols-2 min-[1024px]:grid-cols-4"
              aria-label="Docs do Google"
            >
              {minutas.map((item) => (
                <li key={item.googleDocumentId}>
                  <article className="flex h-full min-h-[12.5rem] flex-col rounded-xl border border-border-subtle bg-surface-card p-md shadow-card">
                    <div className="flex items-start gap-sm">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-fixed/40 text-primary-container">
                        <Icon icon={FileText} size="sm" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <h2 className="text-label-lg font-semibold leading-snug text-on-surface">{item.titulo}</h2>
                        <p className="mt-xs text-body-sm text-on-surface-variant">{rotuloTipo(item.tipo)}</p>
                      </div>
                    </div>
                    <div className="mt-md flex flex-wrap gap-xs">
                      {item.padrao ?
                        <Badge variant="secondary">Padrão</Badge>
                      : <Badge variant="neutral">Específica</Badge>}
                      <Badge variant="neutral">
                        {item.padrao ?
                          "Todos os condomínios"
                        : item.condominioIds.length === 0 ?
                          "Sem condomínio vinculado"
                        : `${item.condominioIds.length} condomínio${item.condominioIds.length === 1 ? "" : "s"}`}
                      </Badge>
                    </div>
                    <p className="mt-md line-clamp-2 flex-1 text-body-sm leading-relaxed text-on-surface-variant">
                      {item.vinculada ?
                        "Usada nas negociações conforme tipo, padrão e condomínios configurados."
                      : "Configure para usar este documento nas negociações. O texto é editado nos Docs do Google."}
                    </p>
                    <div className="mt-md grid grid-cols-2 gap-sm border-t border-border-subtle/40 pt-md">
                      {item.urlGoogleDocs ?
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="min-w-0 w-full"
                          onClick={() => window.open(item.urlGoogleDocs!, "_blank", "noopener,noreferrer")}
                        >
                          <Icon icon={ExternalLink} size="sm" />
                          Abrir documento
                        </Button>
                      : null}
                      {podeEditar ?
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          className="min-w-0 w-full"
                          onClick={() => abrirEditar(item)}
                        >
                          <Icon icon={Pencil} size="sm" />
                          Configurar
                        </Button>
                      : null}
                      {podeExcluir && item.vinculada && !item.padrao ?
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="col-span-2 min-w-0 w-full min-[480px]:col-span-1"
                          onClick={() => {
                            setExcluirId(item.id);
                            setExcluirGoogleDocumentId(item.googleDocumentId);
                          }}
                        >
                          <Icon icon={Trash2} size="sm" />
                          Desvincular
                        </Button>
                      : null}
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          }
        </div>
      </PageContent>

      <ConfirmDialog
        open={excluirId != null || excluirGoogleDocumentId != null}
        onOpenChange={(open) => {
          if (!open) {
            setExcluirId(null);
            setExcluirGoogleDocumentId(null);
          }
        }}
        title="Desvincular documento"
        description="Remove a configuração no sistema. O arquivo continua nos Docs do Google."
        confirmLabel="Desvincular"
        onConfirm={() => void confirmarExclusao()}
      />

      {podeEditar && podeLer ?
        <ClicksignIntegracaoSheet
          open={clicksign.sheetAberto}
          onOpenChange={clicksign.setSheetAberto}
          statusInicial={clicksign.status}
          podeEditar={podeEditar}
          onStatusAlterado={clicksign.setStatus}
        />
      : null}

      {podeEditar ?
        <MinutaEditarSheet
          open={sheetEditarOpen}
          onOpenChange={setSheetEditarOpen}
          padraoFabrica={editarPadrao}
          minutaId={editarMinutaId}
          googleDocumentId={editarGoogleDocumentId}
          tituloDrive={editarTituloDrive}
          vinculada={editarVinculada}
          onSaved={() => void carregar()}
        />
      : null}
    </WorkspaceShell>
  );
}
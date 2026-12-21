"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ExternalLink, FileText, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { PageContent, PageHeader } from "@/components/layout/page-header";
import { SkeletonListPage } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { useAuth } from "@/context/auth-context";
import { usePermissao } from "@/hooks/use-permissao";
import { MinutaEditarSheet } from "@/components/minutas/minuta-editar-sheet";
import { ClicksignIntegracaoCard } from "@/components/minutas/clicksign-integracao-card";
import { MinutaNovoSheet } from "@/components/minutas/minuta-novo-sheet";
import { TIPOS_MINUTA_UI } from "@/shared/constants/minuta-marcadores";

export type MinutaListItem = {
  id: string;
  titulo: string;
  tipo: string;
  googleDocumentId: string | null;
  urlGoogleDocs: string | null;
  padrao: boolean;
  condominioIds: number[];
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

export function MinutasListPage({ inicial }: MinutasListPageProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const { loading: sessaoCarregando } = useAuth();
  const { pode } = usePermissao();
  const podeLer = pode("minutas", "ler");
  const podeCriar = pode("minutas", "criar");
  const podeEditar = pode("minutas", "editar");
  const podeExcluir = pode("minutas", "excluir");

  const listagemServidorPronta = inicial?.status === "ok" || inicial?.status === "erro";
  const [minutas, setMinutas] = useState<MinutaListItem[]>(inicial?.status === "ok" ? inicial.minutas : []);
  const [loading, setLoading] = useState(!listagemServidorPronta);
  const [erroListagem, setErroListagem] = useState(inicial?.status === "erro" ? inicial.mensagem : "");
  const [excluirId, setExcluirId] = useState<string | null>(null);
  const [sheetNovoOpen, setSheetNovoOpen] = useState(false);
  const [sheetEditarOpen, setSheetEditarOpen] = useState(false);
  const [editarPadrao, setEditarPadrao] = useState(false);
  const [editarMinutaId, setEditarMinutaId] = useState<string | undefined>();
  const processouEditarQuery = useRef(false);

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
    if (item.padrao) {
      setEditarPadrao(true);
      setEditarMinutaId(undefined);
    } else {
      setEditarPadrao(false);
      setEditarMinutaId(item.id);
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
    if (!excluirId || !podeExcluir) return;
    const res = await fetch(`/api/minutas/${excluirId}`, { method: "DELETE" });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      toast({ variant: "error", title: "Exclusão", description: data.error });
      return;
    }
    setExcluirId(null);
    await carregar();
  }

  return (
    <WorkspaceShell>
      <PageHeader
        icon={FileText}
        title="Minutas"
        description="Modelos de termo no Google Docs — o link fica aqui; a edição é feita no documento."
        actions={
          podeCriar ?
            <Button type="button" size="md" onClick={() => setSheetNovoOpen(true)}>
              <Icon icon={Plus} size="sm" />
              Novo modelo
            </Button>
          : null
        }
      />
      <PageContent className="relative min-h-[calc(100dvh-12.5rem)]">
        <ClicksignIntegracaoCard
          podeLer={podeLer}
          podeEditar={podeEditar}
          sessaoPronta={!sessaoCarregando}
        />
        {exibirSkeleton ?
          <SkeletonListPage rows={3} showMetrics={false} showFilters={false} label="Carregando minutas" />
        : erroListagem ?
          <div className="flex min-h-[calc(100dvh-12.5rem)] w-full flex-col items-center justify-center">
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
            title="Nenhum modelo cadastrado"
            description="Cadastre o link do Google Docs do termo de acordo para usar nas negociações."
            action={
              podeCriar ?
                <Button type="button" size="sm" onClick={() => setSheetNovoOpen(true)}>
                  <Icon icon={Plus} size="sm" />
                  Novo modelo
                </Button>
              : undefined
            }
          />
        : <ul
            className="grid list-none gap-md p-0 min-[640px]:grid-cols-2 min-[1200px]:grid-cols-3"
            aria-label="Minutas cadastradas"
          >
            {minutas.map((item) => (
              <li key={item.id}>
                <article className="flex h-full min-h-[220px] flex-col rounded-xl border border-border-subtle bg-surface-card p-md shadow-card min-[768px]:p-lg">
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
                    <Badge variant="neutral">{item.googleDocumentId ? "Google Docs" : "Sem link"}</Badge>
                    <Badge variant="neutral">
                      {item.padrao ?
                        "Todos os condomínios"
                      : item.condominioIds.length === 0 ?
                        "Sem condomínio vinculado"
                      : `${item.condominioIds.length} condomínio${item.condominioIds.length === 1 ? "" : "s"}`}
                    </Badge>
                  </div>
                  <p className="mt-md line-clamp-2 flex-1 text-body-sm leading-relaxed text-on-surface-variant">
                    Edite o termo diretamente no Google Docs vinculado a este modelo.
                  </p>
                  <div className="mt-md flex flex-wrap gap-sm border-t border-border-subtle/40 pt-md">
                    {item.urlGoogleDocs ?
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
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
                        onClick={() => abrirEditar(item)}
                      >
                        <Icon icon={Pencil} size="sm" />
                        {item.padrao ? "Configurar padrão" : "Editar cadastro"}
                      </Button>
                    : null}
                    {podeExcluir && !item.padrao ?
                      <Button type="button" size="sm" variant="ghost" onClick={() => setExcluirId(item.id)}>
                        <Icon icon={Trash2} size="sm" />
                        Excluir
                      </Button>
                    : null}
                  </div>
                </article>
              </li>
            ))}
          </ul>
        }
      </PageContent>

      <ConfirmDialog
        open={excluirId != null}
        onOpenChange={(open) => !open && setExcluirId(null)}
        title="Excluir minuta"
        description="Esta ação não pode ser desfeita."
        confirmLabel="Excluir"
        onConfirm={() => void confirmarExclusao()}
      />

      {podeCriar ?
        <MinutaNovoSheet
          open={sheetNovoOpen}
          onOpenChange={setSheetNovoOpen}
          onSaved={() => void carregar()}
        />
      : null}

      {podeEditar ?
        <MinutaEditarSheet
          open={sheetEditarOpen}
          onOpenChange={setSheetEditarOpen}
          padraoFabrica={editarPadrao}
          minutaId={editarMinutaId}
          onSaved={() => void carregar()}
        />
      : null}
    </WorkspaceShell>
  );
}
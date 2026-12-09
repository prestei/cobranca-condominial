"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { PageContent, PageHeader } from "@/components/layout/page-header";
import { SkeletonListPage } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { usePermissao } from "@/hooks/use-permissao";
import { TIPOS_MINUTA_UI } from "@/shared/constants/minuta-marcadores";

type Minuta = {
  id: string;
  titulo: string;
  tipo: string;
  conteudoHtml: string;
  padrao: boolean;
  condominioIds: number[];
};

function rotuloTipo(tipo: string) {
  return TIPOS_MINUTA_UI.find((item) => item.id === tipo)?.label ?? tipo;
}

function resumoConteudoMinuta(tipo: string): string {
  if (tipo === "termo_acordo_extrajudicial") {
    return "PDF — termo padrão do escritório (logo, composição do débito e cláusulas).";
  }
  return "Modelo de acordo";
}

export default function MinutasPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { pode } = usePermissao();
  const podeLer = pode("minutas", "ler");
  const podeCriar = pode("minutas", "criar");
  const podeEditar = pode("minutas", "editar");
  const podeExcluir = pode("minutas", "excluir");
  const [minutas, setMinutas] = useState<Minuta[]>([]);
  const [loading, setLoading] = useState(true);
  const [erroListagem, setErroListagem] = useState("");
  const [excluirId, setExcluirId] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    if (!podeLer) {
      setErroListagem("Sem permissão para consultar minutas.");
      setMinutas([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setErroListagem("");
    try {
      const res = await fetch("/api/minutas", { credentials: "same-origin" });
      const data = (await res.json()) as { error?: string; minutas?: Minuta[] };
      if (!res.ok) throw new Error(data.error ?? "Erro ao listar.");
      setMinutas(data.minutas ?? []);
    } catch (error) {
      const mensagem = error instanceof Error ? error.message : "Falha ao carregar.";
      setErroListagem(mensagem);
      setMinutas([]);
      toast({
        variant: "error",
        title: "Minutas",
        description: mensagem,
      });
    } finally {
      setLoading(false);
    }
  }, [podeLer, toast]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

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
        description="Termo de acordo em PDF (padrão do escritório), por condomínio ou para toda a carteira."
        actions={
          podeCriar ? (
            <Button type="button" size="md" onClick={() => router.push("/minutas/nova")}>
              <Icon icon={Plus} size="sm" />
              Nova minuta
            </Button>
          ) : null
        }
      />
      <PageContent>
        {loading ? (
          <SkeletonListPage rows={5} label="Carregando minutas" />
        ) : erroListagem ? (
          <div className="flex min-h-[calc(100dvh-12.5rem)] w-full flex-col items-center justify-center">
            <EmptyState
              icon={<Icon icon={FileText} size="lg" />}
              title="Não foi possível carregar"
              description={
                erroListagem.includes("permissão")
                  ? "Peça ao administrador do escritório para liberar o módulo Minutas no seu cargo."
                  : erroListagem
              }
              className="py-md"
            />
          </div>
        ) : minutas.length === 0 ? (
          <EmptyState
            icon={<Icon icon={FileText} size="lg" />}
            title="Nenhuma minuta cadastrada"
            description="Cadastre um modelo para gerar termos nas negociações."
            action={
              podeCriar || podeImportar ? (
                <div className="flex flex-wrap justify-center gap-sm">
                  {podeImportar ? (
                    <Button type="button" size="sm" variant="secondary" disabled={importando} onClick={abrirSeletorImportacao}>
                      <Icon icon={Upload} size="sm" />
                      Importar
                    </Button>
                  ) : null}
                  {podeCriar ? (
                    <Button type="button" size="sm" onClick={() => router.push("/minutas/nova")}>
                      <Icon icon={Plus} size="sm" />
                      Nova minuta
                    </Button>
                  ) : null}
                </div>
              ) : undefined
            }
          />
        ) : (
          <ul className="grid list-none gap-md p-0 min-[640px]:grid-cols-2 min-[1200px]:grid-cols-3" aria-label="Minutas cadastradas">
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
                    {item.padrao ? <Badge variant="secondary">Padrão</Badge> : <Badge variant="neutral">Específica</Badge>}
                    <Badge variant="neutral">
                      {item.padrao
                        ? "Todos os condomínios"
                        : item.condominioIds.length === 0
                          ? "Sem condomínio vinculado"
                          : `${item.condominioIds.length} condomínio${item.condominioIds.length === 1 ? "" : "s"}`}
                    </Badge>
                  </div>
                  <p className="mt-md line-clamp-3 flex-1 text-body-sm leading-relaxed text-on-surface-variant">
                    {resumoConteudoMinuta(item.tipo)}
                  </p>
                  <div className="mt-md flex flex-wrap gap-sm border-t border-border-subtle/40 pt-md">
                    {podeEditar ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => router.push(`/minutas/${item.id}/editar`)}
                      >
                        <Icon icon={Pencil} size="sm" />
                        Editar
                      </Button>
                    ) : null}
                    {podeExcluir ? (
                      <Button type="button" size="sm" variant="ghost" onClick={() => setExcluirId(item.id)}>
                        <Icon icon={Trash2} size="sm" />
                        Excluir
                      </Button>
                    ) : null}
                  </div>
                </article>
              </li>
            ))}
          </ul>
        )}
      </PageContent>

      <ConfirmDialog
        open={excluirId != null}
        onOpenChange={(open) => !open && setExcluirId(null)}
        title="Excluir minuta"
        description="Esta ação não pode ser desfeita."
        confirmLabel="Excluir"
        onConfirm={() => void confirmarExclusao()}
      />
    </WorkspaceShell>
  );
}
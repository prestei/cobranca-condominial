"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Pencil, Trash2, Upload } from "lucide-react";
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
  temPdf: boolean;
  padrao: boolean;
  condominioIds: number[];
};

function rotuloTipo(tipo: string) {
  return TIPOS_MINUTA_UI.find((item) => item.id === tipo)?.label ?? tipo;
}

export default function MinutasPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { pode } = usePermissao();
  const podeLer = pode("minutas", "ler");
  const podeCriar = pode("minutas", "criar");
  const podeEditar = pode("minutas", "editar");
  const podeExcluir = pode("minutas", "excluir");
  const podeImportar = podeCriar || podeEditar;
  const inputImportRef = useRef<HTMLInputElement>(null);
  const [importando, setImportando] = useState(false);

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

  async function importarPdf(file: File | null) {
    if (!file || !podeImportar) return;
    if (!/\.pdf$/i.test(file.name)) {
      toast({ variant: "error", title: "Importar", description: "Use um arquivo .pdf." });
      return;
    }
    setImportando(true);
    try {
      const fd = new FormData();
      fd.append("arquivo", file);
      fd.append("atualizarPadrao", "1");
      const res = await fetch("/api/minutas/importar", { method: "POST", body: fd, credentials: "same-origin" });
      const data = (await res.json()) as { error?: string; minuta?: Minuta };
      if (!res.ok) throw new Error(data.error ?? "Não foi possível importar.");
      const id = data.minuta?.id;
      toast({ title: "PDF atualizado", description: "O modelo padrão foi salvo com o arquivo importado." });
      await carregar();
      if (data.minuta?.padrao) {
        router.push("/minutas/padrao/editar");
      } else if (id) {
        router.push(`/minutas/${id}/editar`);
      }
    } catch (error) {
      toast({
        variant: "error",
        title: "Importar",
        description: error instanceof Error ? error.message : "Falha ao importar.",
      });
    } finally {
      setImportando(false);
      if (inputImportRef.current) inputImportRef.current.value = "";
    }
  }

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
      <input
        ref={inputImportRef}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        onChange={(e) => void importarPdf(e.target.files?.[0] ?? null)}
      />
      <PageHeader
        icon={FileText}
        title="Minutas"
        description="Modelos de termo em PDF — importe o arquivo do escritório e use nas negociações."
        actions={
          podeImportar ? (
            <Button type="button" size="md" disabled={importando} onClick={() => inputImportRef.current?.click()}>
              <Icon icon={Upload} size="sm" />
              {importando ? "Importando…" : "Importar PDF"}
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
            title="Nenhum modelo importado"
            description="Importe o PDF do termo de acordo para usar nas negociações."
            action={
              podeImportar ? (
                <Button type="button" size="sm" disabled={importando} onClick={() => inputImportRef.current?.click()}>
                  <Icon icon={Upload} size="sm" />
                  Importar PDF
                </Button>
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
                    <Badge variant="neutral">{item.temPdf ? "PDF" : "Sem arquivo"}</Badge>
                    <Badge variant="neutral">
                      {item.padrao
                        ? "Todos os condomínios"
                        : item.condominioIds.length === 0
                          ? "Sem condomínio vinculado"
                          : `${item.condominioIds.length} condomínio${item.condominioIds.length === 1 ? "" : "s"}`}
                    </Badge>
                  </div>
                  <p className="mt-md line-clamp-3 flex-1 text-body-sm leading-relaxed text-on-surface-variant">
                    Arquivo PDF importado — edite substituindo o arquivo na tela de edição.
                  </p>
                  <div className="mt-md flex flex-wrap gap-sm border-t border-border-subtle/40 pt-md">
                    {podeEditar ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          router.push(item.padrao ? "/minutas/padrao/editar" : `/minutas/${item.id}/editar`)
                        }
                      >
                        <Icon icon={Pencil} size="sm" />
                        {item.padrao ? "Abrir padrão" : "Editar PDF"}
                      </Button>
                    ) : null}
                    {podeExcluir && !item.padrao ? (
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
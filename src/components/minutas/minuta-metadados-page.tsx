"use client";

import { useCallback, useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ExternalLink, FileText, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { PageContent, PageHeader } from "@/components/layout/page-header";
import { FormField, Input, Switch } from "@/components/ui/input";
import { SkeletonListPage } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { useCadastros } from "@/context/cadastros-context";
import { usePermissao } from "@/hooks/use-permissao";
import { TIPOS_MINUTA_UI } from "@/shared/constants/minuta-marcadores";
import { condominioAtivo } from "@/data/catalogo";

type Minuta = {
  id: string;
  titulo: string;
  tipo: string;
  googleDocumentId: string | null;
  urlGoogleDocs: string | null;
  padrao: boolean;
  condominioIds: number[];
};

type Props = {
  minutaId?: string;
  padraoFabrica?: boolean;
  modoCriar?: boolean;
};

export function MinutaMetadadosPage({ minutaId, padraoFabrica = false, modoCriar = false }: Props) {
  const formId = useId();
  const router = useRouter();
  const { toast } = useToast();
  const cadastros = useCadastros();
  const { pode, carregando: permissoesCarregando } = usePermissao();
  const podeEditar = pode("minutas", modoCriar ? "criar" : "editar");
  const podeLer = pode("minutas", "ler");

  const [carregando, setCarregando] = useState(!modoCriar);
  const [salvando, setSalvando] = useState(false);
  const [existePadrao, setExistePadrao] = useState(false);

  const [idAtual, setIdAtual] = useState(minutaId ?? "");
  const [titulo, setTitulo] = useState("");
  const [tipo, setTipo] = useState(TIPOS_MINUTA_UI[0]?.id ?? "termo_acordo_extrajudicial");
  const [linkGoogleDocs, setLinkGoogleDocs] = useState("");
  const [padrao, setPadrao] = useState(padraoFabrica);
  const [condominioIds, setCondominioIds] = useState<number[]>([]);

  const condominiosAtivos = useMemo(
    () => [...cadastros.condominios].filter(condominioAtivo).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    [cadastros.condominios],
  );

  const carregarMinuta = useCallback(async () => {
    if (modoCriar) {
      setCarregando(false);
      return;
    }
    setCarregando(true);
    try {
      const url = padraoFabrica ? "/api/minutas/padrao" : `/api/minutas/${minutaId}`;
      const res = await fetch(url, { credentials: "same-origin" });
      const data = (await res.json()) as { error?: string; minuta?: Minuta };
      if (!res.ok) throw new Error(data.error ?? "Não foi possível carregar.");
      const item = data.minuta;
      if (!item) throw new Error("Minuta não encontrada.");
      setIdAtual(item.id);
      setTitulo(item.titulo);
      setTipo(item.tipo);
      setLinkGoogleDocs(item.urlGoogleDocs ?? item.googleDocumentId ?? "");
      setPadrao(item.padrao);
      setCondominioIds(item.condominioIds);
    } catch (error) {
      toast({
        variant: "error",
        title: "Minutas",
        description: error instanceof Error ? error.message : "Falha ao carregar.",
      });
      router.push("/minutas");
    } finally {
      setCarregando(false);
    }
  }, [minutaId, modoCriar, padraoFabrica, router, toast]);

  useEffect(() => {
    if (permissoesCarregando) return;
    if (!podeLer && !modoCriar) {
      router.replace("/minutas");
      return;
    }
    if (!podeEditar) {
      router.replace("/minutas");
      return;
    }
    void carregarMinuta();
  }, [carregarMinuta, modoCriar, permissoesCarregando, podeEditar, podeLer, router]);

  useEffect(() => {
    if (modoCriar || padraoFabrica || !minutaId) return;
    void fetch("/api/minutas", { credentials: "same-origin" })
      .then((res) => res.json())
      .then((data: { minutas?: Minuta[] }) => {
        if (data.minutas) {
          setExistePadrao(data.minutas.some((m) => m.padrao && m.id !== minutaId));
        }
      })
      .catch(() => undefined);
  }, [minutaId, modoCriar, padraoFabrica]);

  function toggleCondominio(id: number) {
    setCondominioIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  async function salvar(event: FormEvent) {
    event.preventDefault();
    if (!podeEditar) return;
    setSalvando(true);
    try {
      const payload = { titulo, tipo, linkGoogleDocs, padrao, condominioIds };
      const urlSalvar = modoCriar
        ? "/api/minutas"
        : padraoFabrica
          ? "/api/minutas/padrao"
          : `/api/minutas/${idAtual}`;
      const res = await fetch(urlSalvar, {
        method: modoCriar ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        credentials: "same-origin",
      });
      const data = (await res.json()) as { error?: string; minuta?: Minuta };
      if (!res.ok) throw new Error(data.error ?? "Não foi possível salvar.");
      toast({
        title: modoCriar ? "Modelo cadastrado" : "Modelo salvo",
        description: "O termo é editado diretamente no Google Docs.",
      });
      if (modoCriar && data.minuta?.id) {
        router.push(`/minutas/${data.minuta.id}/editar`);
        return;
      }
    } catch (error) {
      toast({
        variant: "error",
        title: "Minutas",
        description: error instanceof Error ? error.message : "Falha ao salvar.",
      });
    } finally {
      setSalvando(false);
    }
  }

  if (permissoesCarregando) {
    return (
      <WorkspaceShell>
        <SkeletonListPage rows={4} label="Carregando minuta" />
      </WorkspaceShell>
    );
  }

  if (!podeEditar) return null;

  const urlAbrir =
    linkGoogleDocs.trim().startsWith("http") ?
      linkGoogleDocs.trim()
    : linkGoogleDocs.trim() ?
      `https://docs.google.com/document/d/${linkGoogleDocs.trim()}/edit`
    : null;

  return (
    <WorkspaceShell>
      <form id={formId} onSubmit={salvar}>
        <PageHeader
          icon={FileText}
          title={
            modoCriar ? "Novo modelo"
            : padraoFabrica ?
              "Minuta padrão"
            : "Editar modelo"
          }
          description="Cadastre o link do Google Docs. O texto do termo é mantido e editado somente no documento."
          actions={
            <>
              <Button type="button" variant="surface" size="sm" onClick={() => router.push("/minutas")}>
                <Icon icon={ArrowLeft} size="sm" aria-hidden />
                Voltar
              </Button>
              {urlAbrir ?
                <Button type="button" variant="outline" size="sm" onClick={() => window.open(urlAbrir, "_blank", "noopener,noreferrer")}>
                  <Icon icon={ExternalLink} size="sm" />
                  Abrir no Google Docs
                </Button>
              : null}
              <Button type="submit" size="sm" disabled={salvando}>
                <Icon icon={Save} size="sm" />
                {salvando ? "Salvando…" : "Salvar"}
              </Button>
            </>
          }
        />
        <PageContent className="max-w-2xl">
          {carregando ?
            <SkeletonListPage rows={3} label="Carregando minuta" />
          : <div className="flex flex-col gap-md rounded-xl border border-border-subtle bg-surface-card p-md min-[768px]:p-lg">
              <FormField label="Título" htmlFor={`${formId}-titulo`}>
                <Input
                  id={`${formId}-titulo`}
                  value={titulo}
                  onChange={(event) => setTitulo(event.target.value)}
                  required
                />
              </FormField>
              <FormField label="Tipo" htmlFor={`${formId}-tipo`}>
                <select
                  id={`${formId}-tipo`}
                  className="h-10 w-full rounded-md border border-border bg-background px-3 text-body-sm"
                  value={tipo}
                  onChange={(event) => setTipo(event.target.value)}
                >
                  {TIPOS_MINUTA_UI.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Link ou ID do Google Docs" htmlFor={`${formId}-google`}>
                <Input
                  id={`${formId}-google`}
                  value={linkGoogleDocs}
                  onChange={(event) => setLinkGoogleDocs(event.target.value)}
                  placeholder="https://docs.google.com/document/d/…/edit"
                  required
                />
                <p className="mt-xs text-body-sm text-on-surface-variant">
                  Cole o link de compartilhamento do documento do escritório.
                </p>
              </FormField>
              {!padraoFabrica && !modoCriar ?
                <FormField label="Minuta padrão da carteira">
                  <Switch
                    checked={padrao}
                    onChange={(event) => setPadrao(event.target.checked)}
                    disabled={existePadrao && !padrao}
                    aria-label="Definir como minuta padrão"
                  />
                  {existePadrao && !padrao ?
                    <p className="mt-xs text-body-sm text-on-surface-variant">Já existe outra minuta padrão.</p>
                  : null}
                </FormField>
              : null}
              {!padrao && !padraoFabrica ?
                <fieldset className="space-y-sm">
                  <legend className="text-label-md font-medium text-on-surface">Condomínios</legend>
                  <p className="text-body-sm text-on-surface-variant">
                    Deixe vazio para não vincular, ou marque os condomínios que usam este modelo.
                  </p>
                  <ul className="max-h-48 list-none space-y-1 overflow-y-auto p-0">
                    {condominiosAtivos.map((cond) => {
                      const marcado = condominioIds.includes(cond.id);
                      return (
                        <li key={cond.id}>
                          <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-body-sm hover:bg-surface-subtle">
                            <input
                              type="checkbox"
                              checked={marcado}
                              onChange={() => toggleCondominio(cond.id)}
                              className="size-4 rounded border-border"
                            />
                            <span>{cond.nome}</span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </fieldset>
              : null}
            </div>
          }
        </PageContent>
      </form>
    </WorkspaceShell>
  );
}
"use client";

import { useCallback, useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, FileText, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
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
  conteudoHtml: string;
  padrao: boolean;
  condominioIds: number[];
};

type Props = {
  minutaId?: string;
};

export function MinutaEditorPage({ minutaId }: Props) {
  const editando = Boolean(minutaId);
  const formId = useId();
  const router = useRouter();
  const { toast } = useToast();
  const cadastros = useCadastros();
  const { pode } = usePermissao();
  const podeCriar = pode("minutas", "criar");
  const podeEditar = pode("minutas", "editar");
  const podeSalvar = editando ? podeEditar : podeCriar;

  const [carregando, setCarregando] = useState(editando);
  const [salvando, setSalvando] = useState(false);
  const [existePadrao, setExistePadrao] = useState(false);

  const [titulo, setTitulo] = useState("Termo de acordo extrajudicial e confissão de dívida");
  const [tipo, setTipo] = useState(TIPOS_MINUTA_UI[0]?.id ?? "termo_acordo_extrajudicial");
  const [padrao, setPadrao] = useState(false);
  const [condominioIds, setCondominioIds] = useState<number[]>([]);

  const condominiosAtivos = useMemo(
    () => [...cadastros.condominios].filter(condominioAtivo).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    [cadastros.condominios],
  );

  const carregarMinuta = useCallback(async () => {
    if (!minutaId) return;
    setCarregando(true);
    try {
      const res = await fetch(`/api/minutas/${minutaId}`, { credentials: "same-origin" });
      const data = (await res.json()) as { error?: string; minuta?: Minuta };
      if (!res.ok) throw new Error(data.error ?? "Não foi possível abrir a minuta.");
      const item = data.minuta;
      if (!item) throw new Error("Minuta não encontrada.");
      setTitulo(item.titulo);
      setTipo(item.tipo);
      setPadrao(item.padrao);
      setCondominioIds(item.condominioIds);
    } catch (error) {
      toast({
        variant: "error",
        title: "Minutas",
        description: error instanceof Error ? error.message : "Falha ao carregar.",
      });
      router.replace("/minutas");
    } finally {
      setCarregando(false);
    }
  }, [minutaId, router, toast]);

  const carregarContextoLista = useCallback(async () => {
    try {
      const res = await fetch("/api/minutas", { credentials: "same-origin" });
      const data = (await res.json()) as { minutas?: Minuta[] };
      if (res.ok && data.minutas) {
        const temPadrao = data.minutas.some((item) => item.padrao && item.id !== minutaId);
        setExistePadrao(temPadrao);
        if (!editando) setPadrao(!temPadrao);
      }
    } catch {
      /* ignora */
    }
  }, [editando, minutaId]);

  useEffect(() => {
    if (editando && !podeEditar) {
      router.replace("/minutas");
      return;
    }
    if (!editando && !podeCriar) {
      router.replace("/minutas");
      return;
    }
    void carregarContextoLista();
    if (editando) void carregarMinuta();
  }, [carregarContextoLista, carregarMinuta, editando, podeCriar, podeEditar, router]);

  function toggleCondominio(id: number) {
    setCondominioIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  async function salvar(event: FormEvent) {
    event.preventDefault();
    if (!podeSalvar) return;
    setSalvando(true);
    try {
      const payload = {
        titulo,
        tipo,
        conteudoHtml: "<!-- pdf -->",
        padrao,
        condominioIds,
      };
      const res = await fetch(editando ? `/api/minutas/${minutaId}` : "/api/minutas", {
        method: editando ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        credentials: "same-origin",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Não foi possível salvar.");
      toast({
        title: editando ? "Minuta atualizada" : "Minuta criada",
        description: "O termo é gerado em PDF nas negociações.",
      });
      router.push("/minutas");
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

  if ((editando && !podeEditar) || (!editando && !podeCriar)) {
    return null;
  }

  return (
    <WorkspaceShell>
      <form id={formId} onSubmit={salvar} className="mx-auto flex max-w-3xl flex-col gap-lg p-md min-[768px]:p-xl">
        <div className="flex flex-wrap items-center gap-sm">
          <Button type="button" variant="ghost" size="sm" onClick={() => router.push("/minutas")}>
            <Icon icon={ArrowLeft} size="sm" />
            Voltar
          </Button>
          <span className="inline-flex size-9 items-center justify-center rounded-lg bg-primary-fixed/40 text-primary-container">
            <Icon icon={FileText} size="sm" />
          </span>
          <h1 className="text-headline-sm font-semibold">{editando ? "Editar minuta" : "Nova minuta"}</h1>
        </div>

        {carregando ? (
          <SkeletonListPage rows={3} label="Carregando minuta" />
        ) : (
          <>
            <p className="text-body-sm text-on-surface-variant">
              O layout do termo segue o PDF padrão do escritório (logo, tabela de composição, cláusulas e rodapés). O documento
              é montado automaticamente nas negociações com os dados da proposta.
            </p>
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
            <div className="flex items-center justify-between gap-sm rounded-md border border-border-subtle bg-surface-subtle/60 px-md py-sm">
              <div>
                <p className="text-body-sm font-medium">Minuta padrão</p>
                <p className="text-body-sm text-on-surface-variant">
                  {existePadrao && !padrao
                    ? "Há outra minuta padrão na carteira."
                    : "Vale para condomínios sem modelo específico."}
                </p>
              </div>
              <Switch
                id={`${formId}-padrao`}
                checked={padrao}
                onChange={(event) => setPadrao(event.target.checked)}
                aria-label="Minuta padrão"
              />
            </div>
            {!padrao ? (
              <FormField label="Condomínios">
                <div className="max-h-40 overflow-y-auto rounded-md border border-border bg-background p-2">
                  {condominiosAtivos.map((c) => (
                    <label key={c.id} className="flex items-center gap-2 text-body-sm">
                      <input
                        type="checkbox"
                        checked={condominioIds.includes(c.id)}
                        onChange={() => toggleCondominio(c.id)}
                      />
                      {c.nome}
                    </label>
                  ))}
                </div>
              </FormField>
            ) : null}
            <div className="flex justify-end gap-sm">
              <Button type="button" variant="ghost" onClick={() => router.push("/minutas")}>
                Cancelar
              </Button>
              <Button type="submit" disabled={salvando || !podeSalvar}>
                <Icon icon={Save} size="sm" />
                {salvando ? "Salvando…" : "Salvar"}
              </Button>
            </div>
          </>
        )}
      </form>
    </WorkspaceShell>
  );
}
"use client";

import { type FormEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { FileText, LayoutGrid, Link2 } from "lucide-react";
import { FormField, Input, Select, Switch } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooterForm,
  SheetForm,
  SheetHeader,
  SheetHeaderIcon,
  SheetHeaderLead,
  SheetHeaderText,
  SheetHelpText,
  SheetTitle,
} from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { useCadastros } from "@/context/cadastros-context";
import { useGarantirDadosOperacionais } from "@/hooks/use-garantir-dados-operacionais";
import { condominioAtivo } from "@/data/catalogo";
import { TIPOS_MINUTA_UI } from "@/shared/constants/minuta-marcadores";

type Minuta = {
  id: string;
  titulo: string;
  tipo: string;
  googleDocumentId: string | null;
  urlGoogleDocs: string | null;
  padrao: boolean;
  condominioIds: number[];
};

type MinutaEditarSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  padraoFabrica?: boolean;
  minutaId?: string;
  onSaved?: () => void;
};

export function MinutaEditarSheet({
  open,
  onOpenChange,
  padraoFabrica = false,
  minutaId,
  onSaved,
}: MinutaEditarSheetProps) {
  useGarantirDadosOperacionais("debitos", "negociacoes");
  const formId = useId();
  const titleId = `${formId}-title`;
  const descId = `${formId}-desc`;
  const { toast } = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const cadastros = useCadastros();

  const [carregando, setCarregando] = useState(false);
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

  const tituloSheet =
    padraoFabrica ? "Minuta padrão"
    : "Editar cadastro";

  useEffect(() => {
    if (!open) return;

    let cancelado = false;

    async function carregar() {
      setCarregando(true);
      setSalvando(false);
      setExistePadrao(false);
      try {
        const url = padraoFabrica ? "/api/minutas/padrao" : `/api/minutas/${minutaId}`;
        const res = await fetch(url, { credentials: "same-origin" });
        const data = (await res.json()) as { error?: string; minuta?: Minuta };
        if (!res.ok) throw new Error(data.error ?? "Não foi possível carregar.");
        const item = data.minuta;
        if (!item) throw new Error("Minuta não encontrada.");
        if (cancelado) return;
        setIdAtual(item.id);
        setTitulo(item.titulo);
        setTipo(item.tipo);
        setLinkGoogleDocs(item.urlGoogleDocs ?? item.googleDocumentId ?? "");
        setPadrao(item.padrao);
        setCondominioIds(item.condominioIds);

        if (!padraoFabrica && minutaId) {
          const listRes = await fetch("/api/minutas", { credentials: "same-origin" });
          const listData = (await listRes.json()) as { minutas?: Minuta[] };
          if (!cancelado && listData.minutas) {
            setExistePadrao(listData.minutas.some((m) => m.padrao && m.id !== minutaId));
          }
        }
      } catch (error) {
        if (cancelado) return;
        toastRef.current({
          variant: "error",
          title: "Minutas",
          description: error instanceof Error ? error.message : "Falha ao carregar.",
        });
        onOpenChange(false);
      } finally {
        if (!cancelado) setCarregando(false);
      }
    }

    void carregar();

    return () => {
      cancelado = true;
    };
  }, [open, minutaId, onOpenChange, padraoFabrica]);

  function toggleCondominio(id: number) {
    setCondominioIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  async function salvar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSalvando(true);
    try {
      const payload = { titulo, tipo, linkGoogleDocs, padrao, condominioIds };
      const urlSalvar = padraoFabrica ? "/api/minutas/padrao" : `/api/minutas/${idAtual}`;
      const res = await fetch(urlSalvar, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        credentials: "same-origin",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Não foi possível salvar.");
      toast({
        title: "Modelo salvo",
        description: "O termo é editado diretamente no Google Docs.",
      });
      onOpenChange(false);
      onSaved?.();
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

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent aria-labelledby={titleId} aria-describedby={descId}>
        <SheetForm onSubmit={salvar}>
          <SheetHeader>
            <SheetHeaderLead>
              <SheetHeaderIcon>
                <Icon icon={FileText} size="md" />
              </SheetHeaderIcon>
              <SheetHeaderText>
                <SheetTitle id={titleId}>{tituloSheet}</SheetTitle>
                <SheetDescription
                  id={descId}
                  title="Cadastre o link do Google Docs. O texto do termo é mantido e editado somente no documento."
                >
                  Cadastre o link do Google Docs. O texto do termo é mantido e editado somente no documento.
                </SheetDescription>
              </SheetHeaderText>
            </SheetHeaderLead>
            <SheetClose />
          </SheetHeader>
          <SheetBody>
            {carregando ?
              <p className="text-body-sm text-on-surface-variant">Carregando…</p>
            : <>
                <FormField label="Título" htmlFor={`${formId}-titulo`} required>
                  <Input
                    id={`${formId}-titulo`}
                    icon={FileText}
                    value={titulo}
                    onChange={(event) => setTitulo(event.target.value)}
                    required
                  />
                </FormField>
                <FormField label="Tipo" htmlFor={`${formId}-tipo`} required>
                  <Select
                    id={`${formId}-tipo`}
                    icon={LayoutGrid}
                    value={tipo}
                    onChange={(event) => setTipo(event.target.value)}
                    required
                  >
                    {TIPOS_MINUTA_UI.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </Select>
                </FormField>
                <FormField label="Link ou ID do Google Docs" htmlFor={`${formId}-google`} required>
                  <Input
                    id={`${formId}-google`}
                    icon={Link2}
                    value={linkGoogleDocs}
                    onChange={(event) => setLinkGoogleDocs(event.target.value)}
                    placeholder="https://docs.google.com/document/d/…/edit"
                    required
                  />
                </FormField>
                <SheetHelpText>Cole o link de compartilhamento do documento do escritório.</SheetHelpText>
                {!padraoFabrica ?
                  <>
                    <FormField label="Minuta padrão da carteira">
                      <Switch
                        checked={padrao}
                        onChange={(event) => setPadrao(event.target.checked)}
                        disabled={existePadrao && !padrao}
                        aria-label="Definir como minuta padrão"
                      />
                      {existePadrao && !padrao ?
                        <SheetHelpText>Já existe outra minuta padrão.</SheetHelpText>
                      : null}
                    </FormField>
                    {!padrao ?
                      <>
                        <FormField label="Condomínios">
                          <div className="flex max-h-48 flex-col gap-sm overflow-y-auto rounded-md border border-border-subtle p-md">
                            {condominiosAtivos.length === 0 ?
                              <p className="text-body-sm text-on-surface-variant">Nenhum condomínio ativo na carteira.</p>
                            : condominiosAtivos.map((cond) => (
                                <label key={cond.id} className="flex cursor-pointer items-center gap-sm text-body-sm">
                                  <input
                                    type="checkbox"
                                    checked={condominioIds.includes(cond.id)}
                                    onChange={() => toggleCondominio(cond.id)}
                                    className="size-4 rounded border-border"
                                  />
                                  {cond.nome}
                                </label>
                              ))}
                          </div>
                        </FormField>
                        <SheetHelpText>
                          Deixe vazio para não vincular, ou marque os condomínios que usam este modelo.
                        </SheetHelpText>
                      </>
                    : null}
                  </>
                : null}
              </>
            }
          </SheetBody>
          <SheetFooterForm
            onClose={() => onOpenChange(false)}
            saveLabel={salvando ? "Salvando…" : "Salvar"}
            saveDisabled={salvando || carregando}
          />
        </SheetForm>
      </SheetContent>
    </Sheet>
  );
}
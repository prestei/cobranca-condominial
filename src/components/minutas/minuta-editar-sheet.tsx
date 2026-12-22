"use client";

import { type FormEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { Building2, FileText, Star } from "lucide-react";
import { FormField } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";
import { IconChoiceGroup, type IconChoiceOption } from "@/components/ui/icon-choice-group";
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

const OPCOES_USO_MINUTA: IconChoiceOption[] = [
  {
    value: "padrao",
    label: "Minuta padrão — vale para todos os condomínios",
    shortLabel: "Padrão",
    icon: Star,
  },
  {
    value: "especifica",
    label: "Minuta específica — escolha os condomínios",
    shortLabel: "Específica",
    icon: Building2,
  },
];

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
  googleDocumentId?: string;
  tituloDrive?: string;
  vinculada?: boolean;
  onSaved?: () => void;
};

export function MinutaEditarSheet({
  open,
  onOpenChange,
  padraoFabrica = false,
  minutaId,
  googleDocumentId,
  tituloDrive = "",
  vinculada = false,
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
  const [docId, setDocId] = useState(googleDocumentId ?? "");
  const [urlDocs, setUrlDocs] = useState("");

  const [titulo, setTitulo] = useState(tituloDrive);
  const [padrao, setPadrao] = useState(padraoFabrica);
  const tipoMinuta = TIPOS_MINUTA_UI[0]?.id ?? "termo_acordo_extrajudicial";
  const [condominioIds, setCondominioIds] = useState<number[]>([]);

  const condominiosAtivos = useMemo(
    () => [...cadastros.condominios].filter(condominioAtivo).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    [cadastros.condominios],
  );

  const tituloSheet =
    padraoFabrica ? "Minuta padrão"
    : vinculada ? "Editar configuração"
    : "Configurar uso no sistema";

  const descricaoSheet =
    padraoFabrica ? "Termo padrão do escritório nas negociações."
    : vinculada ? "Defina se é padrão ou quais condomínios usam este documento."
    : "Defina se é minuta padrão ou selecione os condomínios.";

  useEffect(() => {
    if (!open) return;

    let cancelado = false;

    async function carregar() {
      setCarregando(true);
      setSalvando(false);
      setExistePadrao(false);
      setDocId(googleDocumentId ?? "");
      setTitulo(tituloDrive);
      setUrlDocs(
        googleDocumentId ? `https://docs.google.com/document/d/${googleDocumentId}/edit` : "",
      );

      try {
        if (padraoFabrica) {
          const res = await fetch("/api/minutas/padrao", { credentials: "same-origin" });
          const data = (await res.json()) as { error?: string; minuta?: Minuta };
          if (!res.ok) throw new Error(data.error ?? "Não foi possível carregar.");
          const item = data.minuta;
          if (!item) throw new Error("Minuta não encontrada.");
          if (cancelado) return;
          setIdAtual(item.id);
          setTitulo(item.titulo);
          setDocId(item.googleDocumentId ?? googleDocumentId ?? "");
          setUrlDocs(item.urlGoogleDocs ?? "");
          setPadrao(true);
          setCondominioIds([]);
        } else if (minutaId) {
          const res = await fetch(`/api/minutas/${minutaId}`, { credentials: "same-origin" });
          const data = (await res.json()) as { error?: string; minuta?: Minuta };
          if (!res.ok) throw new Error(data.error ?? "Não foi possível carregar.");
          const item = data.minuta;
          if (!item) throw new Error("Minuta não encontrada.");
          if (cancelado) return;
          setIdAtual(item.id);
          setTitulo(tituloDrive || item.titulo);
          setDocId(item.googleDocumentId ?? googleDocumentId ?? "");
          setUrlDocs(item.urlGoogleDocs ?? "");
          setPadrao(item.padrao);
          setCondominioIds(item.condominioIds);
        } else {
          setIdAtual("");
          setPadrao(false);
          setCondominioIds([]);
        }

        if (!padraoFabrica && (minutaId || googleDocumentId)) {
          const listRes = await fetch("/api/minutas", { credentials: "same-origin" });
          const listData = (await listRes.json()) as { minutas?: Array<{ id: string | null; padrao: boolean }> };
          if (!cancelado && listData.minutas) {
            setExistePadrao(
              listData.minutas.some((m) => m.padrao && m.id != null && m.id !== minutaId),
            );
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
  }, [open, minutaId, googleDocumentId, tituloDrive, onOpenChange, padraoFabrica, vinculada]);

  function toggleCondominio(id: number) {
    setCondominioIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  async function salvar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSalvando(true);
    try {
      const payload = {
        titulo: titulo.trim() || tituloDrive,
        tipo: tipoMinuta,
        padrao,
        condominioIds,
        googleDocumentId: docId,
        linkGoogleDocs: urlDocs || docId,
      };
      const urlSalvar =
        padraoFabrica ? "/api/minutas/padrao"
        : docId ? "/api/minutas/vincular"
        : `/api/minutas/${idAtual}`;
      const method = padraoFabrica || !docId ? "PATCH" : "POST";
      const res = await fetch(urlSalvar, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        credentials: "same-origin",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Não foi possível salvar.");
      toast({
        title: vinculada ? "Configuração salva" : "Documento configurado",
        description: "O texto do termo é editado nos Docs do Google.",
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
                <SheetDescription id={descId} title={descricaoSheet}>
                  {descricaoSheet}
                </SheetDescription>
              </SheetHeaderText>
            </SheetHeaderLead>
            <SheetClose />
          </SheetHeader>
          <SheetBody>
            {carregando ?
              <p className="text-body-sm text-on-surface-variant">Carregando…</p>
            : <>
                <FormField label="Uso na carteira" htmlFor={`${formId}-uso-minuta`}>
                  <IconChoiceGroup
                    id={`${formId}-uso-minuta`}
                    name={`${formId}-uso-minuta`}
                    layout="segmented"
                    size="lg"
                    value={padrao ? "padrao" : "especifica"}
                    options={OPCOES_USO_MINUTA}
                    ariaLabel="Uso da minuta na carteira"
                    className={padraoFabrica ? "pointer-events-none" : ""}
                    onChange={(valor) => {
                      if (padraoFabrica || typeof valor !== "string") return;
                      if (valor === "padrao") {
                        if (existePadrao && !padrao) return;
                        setPadrao(true);
                        setCondominioIds([]);
                        return;
                      }
                      setPadrao(false);
                    }}
                  />
                  {padraoFabrica ?
                    <SheetHelpText>
                      Esta é a minuta padrão do escritório e vale para todos os condomínios, salvo minuta específica.
                    </SheetHelpText>
                  : existePadrao && !padrao ?
                    <SheetHelpText>Já existe outra minuta padrão. Use minuta específica neste documento.</SheetHelpText>
                  : padrao ?
                    <SheetHelpText>Usada em todos os condomínios quando não houver minuta específica vinculada.</SheetHelpText>
                  : (
                    <SheetHelpText>Marque os condomínios abaixo que devem usar este termo.</SheetHelpText>
                  )}
                </FormField>
                {!padrao && !padraoFabrica ?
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
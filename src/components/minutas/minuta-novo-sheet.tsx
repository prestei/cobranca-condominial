"use client";

import { type FormEvent, useEffect, useId, useMemo, useState } from "react";
import { FileText } from "lucide-react";
import { MinutaGoogleDocsField } from "@/components/minutas/minuta-google-docs-field";
import { FormField, Input } from "@/components/ui/input";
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

type MinutaNovoSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
};

export function MinutaNovoSheet({ open, onOpenChange, onSaved }: MinutaNovoSheetProps) {
  useGarantirDadosOperacionais("debitos", "negociacoes");
  const formId = useId();
  const titleId = `${formId}-title`;
  const descId = `${formId}-desc`;
  const { toast } = useToast();
  const cadastros = useCadastros();

  const [titulo, setTitulo] = useState("");
  const tipoMinuta = TIPOS_MINUTA_UI[0]?.id ?? "termo_acordo_extrajudicial";
  const [linkGoogleDocs, setLinkGoogleDocs] = useState("");
  const [condominioIds, setCondominioIds] = useState<number[]>([]);
  const [salvando, setSalvando] = useState(false);

  const condominiosAtivos = useMemo(
    () => [...cadastros.condominios].filter(condominioAtivo).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    [cadastros.condominios],
  );

  useEffect(() => {
    if (!open) return;
    setTitulo("");
    setLinkGoogleDocs("");
    setCondominioIds([]);
    setSalvando(false);
  }, [open]);

  function toggleCondominio(id: number) {
    setCondominioIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  async function salvar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSalvando(true);
    try {
      const res = await fetch("/api/minutas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ titulo, tipo: tipoMinuta, linkGoogleDocs, padrao: false, condominioIds }),
        credentials: "same-origin",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Não foi possível salvar.");
      toast({
        title: "Modelo cadastrado",
        description: "O termo é editado diretamente nos Docs do Google.",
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
                <SheetTitle id={titleId}>Novo modelo</SheetTitle>
                <SheetDescription
                  id={descId}
                  title="Escolha o documento nos Docs do Google da conta do escritório. O texto do termo é editado somente no próprio documento."
                >
                  Escolha o documento nos Docs do Google da conta do escritório. O texto do termo é editado somente no
                  próprio documento.
                </SheetDescription>
              </SheetHeaderText>
            </SheetHeaderLead>
            <SheetClose />
          </SheetHeader>
          <SheetBody>
            <FormField label="Título" htmlFor={`${formId}-titulo`} required>
              <Input
                id={`${formId}-titulo`}
                icon={FileText}
                value={titulo}
                onChange={(event) => setTitulo(event.target.value)}
                required
              />
            </FormField>
            <MinutaGoogleDocsField
              idPrefix={formId}
              value={linkGoogleDocs}
              onChange={setLinkGoogleDocs}
              ativo={open}
            />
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
          </SheetBody>
          <SheetFooterForm
            onClose={() => onOpenChange(false)}
            saveLabel={salvando ? "Salvando…" : "Cadastrar"}
            saveDisabled={salvando}
          />
        </SheetForm>
      </SheetContent>
    </Sheet>
  );
}
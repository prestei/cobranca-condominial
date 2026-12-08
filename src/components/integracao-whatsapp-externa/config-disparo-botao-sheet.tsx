"use client";

import { useEffect, useMemo, useState } from "react";
import { Building2, Settings } from "lucide-react";
import { useCadastros } from "@/context/cadastros-context";
import { condominioAtivo } from "@/data/catalogo";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { FormField, Switch, Textarea } from "@/components/ui/input";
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
  SheetPanel,
  SheetTitle,
  SheetToggleRow,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export type ConfigDisparoWhatsappForm = {
  mensagem: string;
  condominiosAtivos: number[];
};

type ConfigSalva = (ConfigDisparoWhatsappForm & { templateName?: string }) | null;

type Props = {
  podeEditar: boolean;
  config: ConfigSalva;
  salvando?: boolean;
  onSalvar: (config: ConfigDisparoWhatsappForm) => void | Promise<void>;
};

function conjuntosCondominiosIguais(a: number[], b: number[]) {
  if (a.length !== b.length) return false;
  const ordenadoA = [...a].sort((x, y) => x - y);
  const ordenadoB = [...b].sort((x, y) => x - y);
  return ordenadoA.every((id, indice) => id === ordenadoB[indice]);
}

export function ConfigDisparoWhatsappBotaoSheet({
  podeEditar,
  config,
  salvando = false,
  onSalvar,
}: Props) {
  const cadastros = useCadastros();
  const [sheetAberto, setSheetAberto] = useState(false);
  const [aba, setAba] = useState("mensagens");
  const [form, setForm] = useState<ConfigDisparoWhatsappForm>({
    mensagem: "",
    condominiosAtivos: [],
  });

  const condominiosListagem = useMemo(
    () =>
      cadastros.condominios
        .filter((item) => condominioAtivo(item))
        .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    [cadastros.condominios],
  );

  useEffect(() => {
    if (!sheetAberto || !config) return;
    setAba("mensagens");
    const condominiosAtivos = [...config.condominiosAtivos];
    if (config.mensagem.trim()) {
      setForm({ mensagem: config.mensagem, condominiosAtivos });
      return;
    }
    setForm({ mensagem: "", condominiosAtivos });
    if (!config.templateName) return;
    void fetch("/api/integracao-whatsapp/templates", { credentials: "same-origin" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { templates?: Array<{ name: string; body: string }> } | null) => {
        const corpo = data?.templates?.find((item) => item.name === config.templateName)?.body;
        if (!corpo?.trim()) return;
        setForm({ mensagem: corpo, condominiosAtivos });
      })
      .catch(() => undefined);
  }, [sheetAberto, config]);

  const temAlteracao =
    config !== null &&
    (form.mensagem !== config.mensagem ||
      !conjuntosCondominiosIguais(form.condominiosAtivos, config.condominiosAtivos));

  function alternarCondominio(condominioId: number, marcado: boolean) {
    setForm((prev) => {
      const ids = new Set(prev.condominiosAtivos);
      if (marcado) ids.add(condominioId);
      else ids.delete(condominioId);
      return { ...prev, condominiosAtivos: [...ids] };
    });
  }

  return (
    <>
      <Button type="button" variant="outline" size="md" onClick={() => setSheetAberto(true)}>
        <Settings className="size-4" />
        Configuração
      </Button>

      <Sheet open={sheetAberto} onOpenChange={setSheetAberto}>
        <SheetContent aria-labelledby="config-disparo-whatsapp-titulo">
          <SheetForm
            onSubmit={(event) => {
              event.preventDefault();
              void onSalvar(form)
                .then(() => setSheetAberto(false))
                .catch(() => undefined);
            }}
          >
            <SheetHeader>
              <SheetHeaderLead>
                <SheetHeaderIcon>
                  <Icon icon={Settings} size="md" />
                </SheetHeaderIcon>
                <SheetHeaderText>
                  <SheetTitle id="config-disparo-whatsapp-titulo">Configuração de disparos</SheetTitle>
                  <SheetDescription>Mensagem padrão e condomínios com disparo automático ativo.</SheetDescription>
                </SheetHeaderText>
              </SheetHeaderLead>
              <SheetClose />
            </SheetHeader>
            <SheetBody className="flex min-h-0 flex-1 flex-col gap-md">
              <Tabs value={aba} onValueChange={setAba} className="flex min-h-0 flex-1 flex-col gap-md">
                <TabsList className="shrink-0">
                  <TabsTrigger value="mensagens">Mensagens</TabsTrigger>
                  <TabsTrigger value="condominios">Condomínio ativo</TabsTrigger>
                </TabsList>
                <TabsContent value="mensagens" className="flex flex-col gap-md !bg-transparent !p-0">
                  <FormField label="Mensagem" htmlFor="disparo-whatsapp-mensagem">
                    <Textarea
                      id="disparo-whatsapp-mensagem"
                      value={form.mensagem}
                      disabled={!podeEditar}
                      rows={8}
                      className="min-h-[10rem] resize-y"
                      placeholder="Cole aqui o texto do template aprovado na Meta…"
                      onChange={(event) => setForm((prev) => ({ ...prev, mensagem: event.target.value }))}
                    />
                  </FormField>
                </TabsContent>
                <TabsContent
                  value="condominios"
                  className="flex min-h-0 flex-1 flex-col gap-sm !bg-transparent !p-0"
                >
                  <p className="text-body-sm text-on-surface-variant">
                    Ative os condomínios que devem entrar na fila de cobrança automática por WhatsApp.
                  </p>
                  {condominiosListagem.length === 0 ? (
                    <p className="text-body-sm text-on-surface-variant">Nenhum condomínio ativo no cadastro.</p>
                  ) : (
                    <SheetPanel className="flex max-h-[min(24rem,50vh)] flex-col gap-md overflow-y-auto">
                      {condominiosListagem.map((condominio) => {
                        const inputId = `disparo-cond-${condominio.id}`;
                        const marcado = form.condominiosAtivos.includes(condominio.id);
                        return (
                          <SheetToggleRow key={condominio.id} htmlFor={inputId} label={condominio.nome}>
                            <Switch
                              id={inputId}
                              checked={marcado}
                              disabled={!podeEditar}
                              onChange={(event) => alternarCondominio(condominio.id, event.target.checked)}
                            />
                          </SheetToggleRow>
                        );
                      })}
                    </SheetPanel>
                  )}
                  <p className="flex items-center gap-xs text-body-sm text-on-surface-variant">
                    <Building2 className="size-3.5 shrink-0" aria-hidden />
                    {form.condominiosAtivos.length} de {condominiosListagem.length} selecionado(s)
                  </p>
                </TabsContent>
              </Tabs>
            </SheetBody>
            <SheetFooterForm
              onClose={() => setSheetAberto(false)}
              saveLabel={salvando ? "Salvando…" : "Salvar"}
              saveDisabled={!podeEditar || salvando || !temAlteracao}
            />
          </SheetForm>
        </SheetContent>
      </Sheet>
    </>
  );
}
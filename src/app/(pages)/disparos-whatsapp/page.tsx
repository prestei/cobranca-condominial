"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { MessageCircle, RefreshCw, Send } from "lucide-react";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { PageContent, PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FormField, Input, Select, Checkbox } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { usePermissao } from "@/hooks/use-permissao";
import { formatarTelefone } from "@/lib/telefone";
import { SkeletonListPage } from "@/components/ui/skeleton";
import { ConexaoWhatsappPanel } from "@/components/integracao-whatsapp/conexao-whatsapp-panel";

type ItemDisparo = {
  id: number;
  unidadeId: number;
  incluido: boolean;
  status: string;
  telefone: string;
  nomeTitular: string;
  nomeCondominio: string;
  rotuloUnidade: string;
  diasAtraso: number;
  referenciaDebito: string;
  erro: string | null;
};

type PainelDisparo = {
  config: {
    ativo: boolean;
    templateName: string;
    languageCode: string;
    variaveisOrdem: string[];
  };
  integracaoConfigurada: boolean;
  lote: {
    id: number;
    status: string;
    geradoEm: string;
    itens: ItemDisparo[];
  } | null;
};

type TemplateMeta = {
  name: string;
  language: string;
  body: string;
};

export default function DisparosWhatsappPage() {
  const { toast } = useToast();
  const { pode } = usePermissao();
  const podeEditar = pode("disparos_whatsapp", "editar");

  const [carregando, setCarregando] = useState(true);
  const [painel, setPainel] = useState<PainelDisparo | null>(null);
  const [templates, setTemplates] = useState<TemplateMeta[]>([]);
  const [configForm, setConfigForm] = useState({
    ativo: false,
    templateName: "",
    languageCode: "pt_BR",
  });
  const [confirmarEnvio, setConfirmarEnvio] = useState(false);
  const [acao, setAcao] = useState<string | null>(null);

  const itens = painel?.lote?.itens.filter((item) => item.status === "pendente_revisao") ?? [];
  const selecionados = itens.filter((item) => item.incluido).length;

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const [resDisparos, resTemplates] = await Promise.all([
        fetch("/api/integracao-whatsapp/disparos", { credentials: "same-origin" }),
        fetch("/api/integracao-whatsapp/templates", { credentials: "same-origin" }),
      ]);
      if (resDisparos.ok) {
        const data = (await resDisparos.json()) as PainelDisparo;
        setPainel(data);
        setConfigForm({
          ativo: data.config.ativo,
          templateName: data.config.templateName,
          languageCode: data.config.languageCode,
        });
      }
      if (resTemplates.ok) {
        const data = (await resTemplates.json()) as { templates?: TemplateMeta[] };
        setTemplates(data.templates ?? []);
      }
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function salvarConfig() {
    setAcao("config");
    try {
      const response = await fetch("/api/integracao-whatsapp/disparos/config", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(configForm),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Falha ao salvar");
      toast({ variant: "success", title: "Configuração salva" });
      await carregar();
    } catch (error) {
      toast({
        variant: "error",
        title: "Configuração",
        description: error instanceof Error ? error.message : "Não foi possível salvar.",
      });
    } finally {
      setAcao(null);
    }
  }

  async function sincronizar() {
    setAcao("sync");
    try {
      const response = await fetch("/api/integracao-whatsapp/disparos/sincronizar", {
        method: "POST",
        credentials: "same-origin",
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error ?? "Falha ao atualizar");
      }
      toast({ variant: "success", title: "Candidatos atualizados" });
      await carregar();
    } catch (error) {
      toast({
        variant: "error",
        title: "Atualização",
        description: error instanceof Error ? error.message : "Não foi possível atualizar.",
      });
    } finally {
      setAcao(null);
    }
  }

  async function patchItens(updates: Array<{ id: number; incluido?: boolean; telefone?: string }>) {
    const response = await fetch("/api/integracao-whatsapp/disparos/itens", {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itens: updates }),
    });
    if (!response.ok) {
      const data = await response.json();
      throw new Error(data.error ?? "Falha ao atualizar item");
    }
    const data = (await response.json()) as PainelDisparo;
    setPainel(data);
  }

  async function enviarSelecionados() {
    setConfirmarEnvio(false);
    setAcao("enviar");
    try {
      const response = await fetch("/api/integracao-whatsapp/disparos/aprovar", {
        method: "POST",
        credentials: "same-origin",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Falha no envio");
      toast({
        variant: "success",
        title: "Envio concluído",
        description: `${data.enviados ?? 0} enviada(s), ${data.falhas ?? 0} falha(s).`,
      });
      await carregar();
    } catch (error) {
      toast({
        variant: "error",
        title: "Envio",
        description: error instanceof Error ? error.message : "Não foi possível enviar.",
      });
    } finally {
      setAcao(null);
    }
  }

  const opcoesTemplate = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of templates) {
      map.set(t.name, `${t.name} (${t.language})`);
    }
    if (configForm.templateName && !map.has(configForm.templateName)) {
      map.set(configForm.templateName, configForm.templateName);
    }
    return [...map.entries()].map(([value, label]) => ({ value, label }));
  }, [templates, configForm.templateName]);

  if (carregando && !painel) {
    return (
      <WorkspaceShell>
        <SkeletonListPage />
      </WorkspaceShell>
    );
  }

  return (
    <WorkspaceShell>
      <PageHeader
        title="Disparos WhatsApp"
        description="Revise os destinos elegíveis (prazo de inadimplência do condomínio) antes do envio pelo template Meta."
        icon={MessageCircle}
      />
      <PageContent className="flex flex-col gap-lg">
        <ConexaoWhatsappPanel
          podeEditar={podeEditar}
          onConexaoAlterada={() => {
            void carregar();
          }}
        />

        <section className="rounded-xl border border-border-subtle bg-surface-card p-md shadow-card md:p-lg">
          <h2 className="text-title-sm font-semibold text-on-surface">Configuração</h2>
          <div className="mt-md grid gap-md md:grid-cols-2 lg:grid-cols-4">
            <FormField label="Disparo automático ativo">
              <Select
                value={configForm.ativo ? "sim" : "nao"}
                disabled={!podeEditar}
                onChange={(event) =>
                  setConfigForm((prev) => ({ ...prev, ativo: event.target.value === "sim" }))
                }
              >
                <option value="nao">Não</option>
                <option value="sim">Sim</option>
              </Select>
            </FormField>
            <FormField label="Template Meta">
              <Select
                value={configForm.templateName}
                disabled={!podeEditar}
                onChange={(event) => setConfigForm((prev) => ({ ...prev, templateName: event.target.value }))}
              >
                <option value="">Selecione…</option>
                {opcoesTemplate.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Idioma">
              <Input
                value={configForm.languageCode}
                disabled={!podeEditar}
                onChange={(event) => setConfigForm((prev) => ({ ...prev, languageCode: event.target.value }))}
              />
            </FormField>
            <div className="flex items-end">
              {podeEditar ? (
                <Button type="button" variant="secondary" onClick={() => void salvarConfig()} disabled={acao === "config"}>
                  Salvar configuração
                </Button>
              ) : null}
            </div>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-md">
          <div className="flex flex-wrap items-center gap-sm">
            <Badge variant="secondary">{selecionados} selecionado(s)</Badge>
            {painel?.lote ? (
              <span className="text-body-sm text-on-surface-variant">
                Lote #{painel.lote.id} · {painel.lote.status}
              </span>
            ) : (
              <span className="text-body-sm text-on-surface-variant">Nenhum lote em revisão</span>
            )}
          </div>
          {podeEditar ? (
            <div className="flex flex-wrap gap-sm">
              <Button
                type="button"
                variant="outline"
                onClick={() => void sincronizar()}
                disabled={acao === "sync"}
              >
                <RefreshCw className="size-4" />
                Atualizar candidatos
              </Button>
              <Button
                type="button"
                onClick={() => setConfirmarEnvio(true)}
                disabled={selecionados === 0 || acao === "enviar"}
              >
                <Send className="size-4" />
                Enviar selecionados
              </Button>
            </div>
          ) : null}
        </div>

        <Table aria-label="Fila de disparos WhatsApp">
          <TableHeader>
            <TableRow>
              <TableHead>Incluir</TableHead>
              <TableHead>Condomínio</TableHead>
              <TableHead>Unidade</TableHead>
              <TableHead>Titular</TableHead>
              <TableHead>WhatsApp</TableHead>
              <TableHead>Atraso</TableHead>
              <TableHead>Débito</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {itens.length === 0 ? (
              <TableEmpty colSpan={8}>
                Nenhum candidato na fila. Ative o disparo e atualize os candidatos.
              </TableEmpty>
            ) : (
              itens.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <Checkbox
                      checked={item.incluido}
                      disabled={!podeEditar}
                      onChange={(event) => {
                        void patchItens([{ id: item.id, incluido: event.target.checked }]).catch((error) => {
                          toast({
                            variant: "error",
                            title: "Item",
                            description: error instanceof Error ? error.message : "Erro ao atualizar.",
                          });
                        });
                      }}
                      aria-label={`Incluir ${item.rotuloUnidade}`}
                    />
                  </TableCell>
                  <TableCell>{item.nomeCondominio}</TableCell>
                  <TableCell>{item.rotuloUnidade}</TableCell>
                  <TableCell>{item.nomeTitular || "—"}</TableCell>
                  <TableCell>
                    <Input
                      key={`tel-${item.id}-${item.telefone}`}
                      className="min-w-[10rem]"
                      defaultValue={formatarTelefone(item.telefone)}
                      disabled={!podeEditar}
                      onBlur={(event) => {
                        const valor = event.target.value;
                        void patchItens([{ id: item.id, telefone: valor }]).catch((error) => {
                          toast({
                            variant: "error",
                            title: "Telefone",
                            description: error instanceof Error ? error.message : "Erro ao atualizar.",
                          });
                        });
                      }}
                    />
                  </TableCell>
                  <TableCell>{item.diasAtraso}d</TableCell>
                  <TableCell>{item.referenciaDebito || "—"}</TableCell>
                  <TableCell>
                    {item.status}
                    {item.erro ? ` (${item.erro})` : ""}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>

        <ConfirmDialog
          open={confirmarEnvio}
          onOpenChange={setConfirmarEnvio}
          title="Confirmar envio"
          description={`Serão enviadas ${selecionados} mensagem(ns) via API oficial. Esta ação não registra palitagem automaticamente.`}
          confirmLabel="Enviar"
          onConfirm={() => void enviarSelecionados()}
        />
      </PageContent>
    </WorkspaceShell>
  );
}
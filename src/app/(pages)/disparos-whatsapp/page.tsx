"use client";

import { useCallback, useEffect, useState } from "react";
import { MessageCircle, RefreshCw, Send } from "lucide-react";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { PageContent, PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Checkbox } from "@/components/ui/input";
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
import {
  ConfigDisparoWhatsappBotaoSheet,
  type ConfigDisparoWhatsappForm,
  type MensagemDisparoSalva,
} from "@/components/integracao-whatsapp-externa/config-disparo-botao-sheet";
import {
  CATALOGO_PROCESSOS_DISPARO_WHATSAPP,
  PROCESSO_DISPARO_USADO_NA_FILA,
  type MensagemStatusDisparoWhatsapp,
} from "@/shared/constants/disparo-whatsapp-mensagem";
import { ConexaoWhatsappExternaBotaoSheet } from "@/components/integracao-whatsapp-externa/conexao-botao-sheet";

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
    mensagem: string;
    languageCode: string;
    variaveisOrdem: string[];
    condominiosAtivos: number[];
    processoMensagemAtivo?: string;
    mensagemStatus?: "aprovada" | "em_aprovacao" | "rascunho";
    mensagensPorProcesso?: Record<
      string,
      { mensagem: string; templateName: string; mensagemStatus: string }
    >;
  };
  integracaoConfigurada: boolean;
  lote: {
    id: number;
    status: string;
    geradoEm: string;
    itens: ItemDisparo[];
  } | null;
};

function normalizarMensagensConfigPainel(config: PainelDisparo["config"]): Record<string, MensagemDisparoSalva> {
  const mapa: Record<string, MensagemDisparoSalva> = {};
  for (const item of CATALOGO_PROCESSOS_DISPARO_WHATSAPP) {
    const row = config.mensagensPorProcesso?.[item.id];
    let mensagemStatus: MensagemStatusDisparoWhatsapp = "rascunho";
    if (row?.mensagemStatus === "aprovada" || row?.mensagemStatus === "em_aprovacao") {
      mensagemStatus = row.mensagemStatus;
    } else if (item.id === PROCESSO_DISPARO_USADO_NA_FILA && config.templateName?.trim()) {
      mensagemStatus = "aprovada";
    }
    mapa[item.id] = {
      mensagem:
        row?.mensagem ??
        (item.id === PROCESSO_DISPARO_USADO_NA_FILA ? (config.mensagem ?? "") : ""),
      templateName:
        row?.templateName ??
        (item.id === PROCESSO_DISPARO_USADO_NA_FILA ? (config.templateName ?? "") : ""),
      mensagemStatus,
    };
  }
  return mapa;
}

export default function DisparosWhatsappPage() {
  const { toast } = useToast();
  const { pode } = usePermissao();
  const podeEditar = pode("disparos_whatsapp", "editar");

  const [carregando, setCarregando] = useState(true);
  const [painel, setPainel] = useState<PainelDisparo | null>(null);
  const [confirmarEnvio, setConfirmarEnvio] = useState(false);
  const [acao, setAcao] = useState<string | null>(null);

  const itens = painel?.lote?.itens.filter((item) => item.status === "pendente_revisao") ?? [];
  const selecionados = itens.filter((item) => item.incluido).length;

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const resDisparos = await fetch("/api/integracao-whatsapp/disparos", { credentials: "same-origin" });
      const data = (await resDisparos.json()) as PainelDisparo & { error?: string };
      if (!resDisparos.ok) {
        throw new Error(data.error ?? "Não foi possível carregar os disparos.");
      }
      setPainel(data);
    } catch (error) {
      toast({
        variant: "error",
        title: "Disparo de cobrança",
        description: error instanceof Error ? error.message : "Falha ao carregar a tela.",
      });
    } finally {
      setCarregando(false);
    }
  }, [toast]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function salvarConfig(form: ConfigDisparoWhatsappForm) {
    setAcao("config");
    try {
      const response = await fetch("/api/integracao-whatsapp/disparos/config", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Falha ao salvar");
      const processo =
        (typeof form.processoEdicaoMensagem === "string" && form.processoEdicaoMensagem.trim()) ||
        PROCESSO_DISPARO_USADO_NA_FILA;
      const statusSalvo = data.config?.mensagensPorProcesso?.[processo]?.mensagemStatus;
      toast({
        variant: "success",
        title: statusSalvo === "em_aprovacao" ? "Enviado para aprovação na Meta" : "Configuração salva",
        description:
          statusSalvo === "em_aprovacao"
            ? "A mensagem ficará bloqueada para edição até a Meta aprovar."
            : undefined,
      });
      await carregar();
    } catch (error) {
      toast({
        variant: "error",
        title: "Configuração",
        description: error instanceof Error ? error.message : "Não foi possível salvar.",
      });
      throw error;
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
        title="Disparo de cobrança"
        description="Revise os destinos elegíveis (prazo de inadimplência do condomínio) antes do envio pelo template Meta."
        icon={MessageCircle}
        actions={
          <div className="flex flex-wrap items-center gap-sm">
            <ConfigDisparoWhatsappBotaoSheet
              podeEditar={podeEditar}
              config={
                painel
                  ? {
                      condominiosAtivos: painel.config.condominiosAtivos ?? [],
                      mensagensPorProcesso: normalizarMensagensConfigPainel(painel.config),
                    }
                  : null
              }
              salvando={acao === "config"}
              onSalvar={salvarConfig}
            />
            <ConexaoWhatsappExternaBotaoSheet
              podeEditar={podeEditar}
              onConexaoAlterada={() => {
                void carregar();
              }}
            />
          </div>
        }
      />
      <PageContent className="flex flex-col gap-lg">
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
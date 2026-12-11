"use client";

import { useCallback, useEffect, useState } from "react";
import { Info, MessageCircle, RefreshCw, Send } from "lucide-react";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { PageContent, PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { Input, Switch } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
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
import { digitosTelefone, formatarTelefone } from "@/lib/telefone";
import { Skeleton, SkeletonDisparoWhatsapp } from "@/components/ui/skeleton";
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

function rotuloStatusItemDisparoWhatsapp(status: string): string {
  switch (status) {
    case "pendente_revisao":
      return "Aguardando envio";
    case "enviado":
      return "Enviado";
    case "falha":
      return "Falha no envio";
    case "excluido":
      return "Fora da fila";
    default:
      return "—";
  }
}

function rotuloStatusLoteDisparoWhatsapp(status: string): string {
  switch (status) {
    case "em_revisao":
      return "Em revisão";
    case "enviando":
      return "Enviando";
    case "concluido":
      return "Concluído";
    case "cancelado":
      return "Cancelado";
    default:
      return "—";
  }
}

function variantBadgeStatusLoteDisparoWhatsapp(
  status: string,
): "primary" | "secondary" | "neutral" | "success" | "error" {
  switch (status) {
    case "em_revisao":
      return "primary";
    case "enviando":
      return "secondary";
    case "concluido":
      return "success";
    case "cancelado":
      return "neutral";
    default:
      return "neutral";
  }
}

function variantBadgeStatusItemDisparoWhatsapp(
  status: string,
): "primary" | "secondary" | "neutral" | "success" | "error" {
  switch (status) {
    case "pendente_revisao":
      return "secondary";
    case "enviado":
      return "success";
    case "falha":
      return "error";
    case "excluido":
      return "neutral";
    default:
      return "neutral";
  }
}

type PainelDisparo = {
  config: {
    ativo: boolean;
    templateName: string;
    mensagem: string;
    languageCode: string;
    variaveisOrdem: string[];
    condominiosAtivos: number[];
    conexoesPorCondominio?: Record<string, string>;
    processoMensagemAtivo?: string;
    mensagemStatus?: "aprovada" | "em_aprovacao" | "rascunho" | "recusada";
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
    if (
      row?.mensagemStatus === "aprovada" ||
      row?.mensagemStatus === "em_aprovacao" ||
      row?.mensagemStatus === "recusada"
    ) {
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

  const envioEmAndamento = painel?.lote?.status === "enviando";
  const itens = painel?.lote?.itens.filter((item) => item.status === "pendente_revisao") ?? [];
  const selecionados = itens.filter((item) => item.incluido).length;
  const primeiroPacote = Math.min(selecionados, 25);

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
      const tituloToast =
        statusSalvo === "em_aprovacao"
          ? "Enviado para aprovação na Meta"
          : statusSalvo === "aprovada"
            ? "Mensagem aprovada"
            : statusSalvo === "recusada"
              ? "Modelo recusado pela Meta"
              : "Configuração salva";
      toast({
        variant: statusSalvo === "recusada" ? "error" : "success",
        title: tituloToast,
        description:
          statusSalvo === "em_aprovacao"
            ? "A mensagem ficará bloqueada para edição até a Meta aprovar."
            : statusSalvo === "aprovada"
              ? "O texto já pode ser usado nos disparos da fila."
              : statusSalvo === "recusada"
                ? "Ajuste o texto em Configuração e envie novamente para aprovação."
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
      const restantes = Number(data.restantes ?? 0);
      toast({
        variant: "success",
        title: restantes > 0 ? "Envio iniciado" : "Envio concluído",
        description:
          restantes > 0
            ? `${data.enviados ?? 0} mensagem(ns) no primeiro grupo. Atualize o painel após 5 minutos para o próximo grupo de até 25 (${restantes} ainda na fila).`
            : `${data.enviados ?? 0} enviada(s), ${data.falhas ?? 0} falha(s).`,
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
        <PageHeader
          title="Disparo de cobrança"
          description="Revise os destinos elegíveis (prazo de inadimplência do condomínio) antes do envio pelo template Meta."
          icon={MessageCircle}
          actions={
            <div className="flex flex-wrap items-center gap-sm" aria-hidden="true">
              <Skeleton className="size-10 rounded-md" />
              <Skeleton className="h-10 w-36 rounded-md" />
            </div>
          }
        />
        <PageContent className="flex flex-col gap-lg">
          <SkeletonDisparoWhatsapp label="Carregando disparos" />
        </PageContent>
      </WorkspaceShell>
    );
  }

  const emptyState = (
    <EmptyState
      icon={<Icon icon={MessageCircle} size="lg" />}
      title={painel?.config.ativo ? "Nenhum destino elegível" : "Nenhum candidato na fila"}
      description={
        painel?.config.ativo
          ? "Confira se há débitos vencidos após o prazo do condomínio e unidades em cobrança ativa."
          : "Ative condomínios em Configuração."
      }
    />
  );

  return (
    <WorkspaceShell>
      <PageHeader
        title="Disparo de cobrança"
        description="Revise os destinos elegíveis (prazo de inadimplência do condomínio) antes do envio pelo template Meta."
        icon={MessageCircle}
        actions={
          <div className="flex flex-wrap items-center gap-sm">
            {podeEditar ? (
              <Button
                type="button"
                variant="ghost"
                size="md"
                className="!px-sm"
                aria-label="Atualizar candidatos"
                title="Atualizar candidatos"
                onClick={() => void sincronizar()}
                disabled={acao === "sync"}
              >
                <RefreshCw className="size-4" aria-hidden />
              </Button>
            ) : null}
            <ConfigDisparoWhatsappBotaoSheet
              podeEditar={podeEditar}
              config={
                painel
                  ? {
                      condominiosAtivos: painel.config.condominiosAtivos ?? [],
                      conexoesPorCondominio: painel.config.conexoesPorCondominio ?? {},
                      mensagensPorProcesso: normalizarMensagensConfigPainel(painel.config),
                    }
                  : null
              }
              salvando={acao === "config"}
              onSalvar={salvarConfig}
              onConexaoAlterada={() => {
                void carregar();
              }}
            />
          </div>
        }
      />
      <PageContent className="flex flex-col gap-lg">
        <div className="flex flex-wrap items-center justify-between gap-md rounded-xl border border-border-subtle bg-surface-subtle px-md py-sm">
          <div className="flex flex-wrap items-center gap-sm">
            <Badge variant="secondary">{selecionados} selecionado(s)</Badge>
            {painel?.lote ? (
              <Badge
                variant={variantBadgeStatusLoteDisparoWhatsapp(painel.lote.status)}
                className="gap-1"
              >
                {painel.lote.status === "em_revisao" ? <Icon icon={Info} size="sm" /> : null}
                {rotuloStatusLoteDisparoWhatsapp(painel.lote.status)}
              </Badge>
            ) : null}
          </div>
          {podeEditar ? (
            <Button
              type="button"
              onClick={() => setConfirmarEnvio(true)}
              disabled={selecionados === 0 || acao === "enviar" || envioEmAndamento}
            >
              <Send className="size-4" />
              Enviar selecionados
            </Button>
          ) : null}
        </div>

        <Table aria-label="Fila de disparos WhatsApp">
          <TableHeader>
            <TableRow>
              <TableHead align="center">Incluir</TableHead>
              <TableHead>Condomínio</TableHead>
              <TableHead>Titular</TableHead>
              <TableHead>WhatsApp</TableHead>
              <TableHead>Atraso</TableHead>
              <TableHead>Débito</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {itens.length === 0 ? (
              <TableEmpty colSpan={7}>{emptyState}</TableEmpty>
            ) : (
              itens.map((item) => (
                <TableRow key={item.id}>
                  <TableCell align="center">
                    <div className="flex justify-center">
                      <Switch
                        id={`incluir-disparo-${item.id}`}
                        checked={item.incluido}
                        disabled={!podeEditar || envioEmAndamento}
                        onChange={(event) => {
                          const incluir = event.target.checked;
                          if (incluir && digitosTelefone(item.telefone).length < 10) {
                            toast({
                              variant: "error",
                              title: "WhatsApp",
                              description: "Informe o número do WhatsApp antes de incluir este condômino.",
                            });
                            return;
                          }
                          void patchItens([{ id: item.id, incluido: incluir }]).catch((error) => {
                            toast({
                              variant: "error",
                              title: "Item",
                              description: error instanceof Error ? error.message : "Erro ao atualizar.",
                            });
                          });
                        }}
                        aria-label={`Incluir ${item.rotuloUnidade}`}
                      />
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className="flex flex-col gap-xs">
                      <span className="font-medium text-on-surface">{item.nomeCondominio}</span>
                      <span className="text-body-sm text-on-surface-variant">
                        {item.rotuloUnidade.includes(" · ")
                          ? item.rotuloUnidade.slice(item.rotuloUnidade.indexOf(" · ") + 3)
                          : item.rotuloUnidade}
                      </span>
                    </span>
                  </TableCell>
                  <TableCell>{item.nomeTitular || "—"}</TableCell>
                  <TableCell>
                    <Input
                      key={`tel-${item.id}-${item.telefone}`}
                      className="min-w-[10rem]"
                      defaultValue={formatarTelefone(item.telefone)}
                      disabled={!podeEditar || envioEmAndamento}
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
                    <Badge variant={variantBadgeStatusItemDisparoWhatsapp(item.status)}>
                      {rotuloStatusItemDisparoWhatsapp(item.status)}
                    </Badge>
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
          description={
            selecionados <= 25
              ? `Serão enviadas ${selecionados} mensagem(ns). Esta ação não registra palitagem automaticamente.`
              : `O envio usa grupos de até 25 mensagens, com 5 minutos entre grupos. Agora sai o primeiro grupo (${primeiroPacote}). As demais continuam sozinhas. Esta ação não registra palitagem automaticamente.`
          }
          confirmLabel="Enviar"
          onConfirm={() => void enviarSelecionados()}
        />
      </PageContent>
    </WorkspaceShell>
  );
}
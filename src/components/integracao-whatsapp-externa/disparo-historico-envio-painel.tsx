"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Building2,
  ChevronDown,
  DoorOpen,
  Eye,
  History,
  RefreshCw,
  RotateCcw,
  Undo2,
} from "lucide-react";
import { DisparoHistoricoDetalheTecnicoSheet } from "@/components/integracao-whatsapp-externa/disparo-historico-detalhe-tecnico-sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { EmptyState } from "@/components/ui/empty-state";
import { SkeletonDisparoWhatsapp } from "@/components/ui/skeleton";
import {
  Table,
  TableActionsCell,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  type TableAction,
} from "@/components/ui/table";
import {
  listGroupAccordionChevronClassName,
  listGroupAccordionChevronDesktopClassName,
  listGroupAccordionCondominiumIconClassName,
  listGroupAccordionDesktopHeaderGridClassName,
  listGroupAccordionDesktopToggleSubgridClassName,
  listGroupAccordionActionColumn12,
  listGroupAccordionPanelClassName,
  listGroupAccordionToggleClassName,
  listGroupEmbeddedTableContainerClassName,
  listGroupEmbeddedTableHeaderClassName,
  inadimplenciaDebitoRowClassName,
  inadimplenciaRelatorioUnitIconClassName,
} from "@/components/ui/list-group-accordion";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { formatarTelefone } from "@/lib/telefone";
import {
  dataHoraPartesOperacional,
  instanteDeIsoOperacional,
} from "@/shared/lib/fuso-operacional";

type ItemHistoricoDisparo = {
  id: number;
  itemId: number | null;
  envioManual?: boolean;
  podeReverter?: boolean;
  podeDevolverParaFila?: boolean;
  nomeTitular: string;
  nomeCondominio: string;
  rotuloUnidade: string;
  telefone: string;
  diasAtraso: number;
  referenciaDebito: string;
  status: string;
  erro: string | null;
  enviadoEm: string | null;
};

type GrupoHistoricoCondominio = {
  chave: string;
  nome: string;
  itens: ItemHistoricoDisparo[];
};

function identificacaoUnidadeHistorico(item: ItemHistoricoDisparo) {
  if (item.rotuloUnidade.includes(" · ")) {
    return item.rotuloUnidade.slice(item.rotuloUnidade.indexOf(" · ") + 3);
  }
  return item.rotuloUnidade.trim() || "—";
}

function instanteEnviadoEmHistorico(iso: string | null | undefined): number {
  if (!iso?.trim()) return 0;
  const instant = instanteDeIsoOperacional(iso);
  return Number.isNaN(instant) ? 0 : instant;
}

function formatarEnviadoEmHistorico(iso: string | null | undefined): string {
  if (!iso?.trim()) return "";
  const partes = dataHoraPartesOperacional(iso);
  if (!partes) return "";
  const [year, month, day] = partes.data.split("-");
  if (!year || !month || !day) return "";
  return `${day}/${month}/${year} · ${partes.hora}`;
}

function compararHistoricoMaisRecentePrimeiro(a: ItemHistoricoDisparo, b: ItemHistoricoDisparo) {
  const ta = instanteEnviadoEmHistorico(a.enviadoEm);
  const tb = instanteEnviadoEmHistorico(b.enviadoEm);
  if (ta === 0 && tb === 0) return b.id - a.id;
  if (ta === 0) return 1;
  if (tb === 0) return -1;
  if (tb !== ta) return tb - ta;
  return b.id - a.id;
}

function ordenarHistoricoMaisRecentePrimeiro(itens: ItemHistoricoDisparo[]): ItemHistoricoDisparo[] {
  return [...itens].sort(compararHistoricoMaisRecentePrimeiro);
}

function agruparHistoricoPorCondominio(itens: ItemHistoricoDisparo[]): GrupoHistoricoCondominio[] {
  const mapa = new Map<string, ItemHistoricoDisparo[]>();
  for (const item of itens) {
    const nome = item.nomeCondominio.trim() || "Sem condomínio";
    const lista = mapa.get(nome) ?? [];
    lista.push(item);
    mapa.set(nome, lista);
  }

  return [...mapa.entries()]
    .map(([nome, lista]) => ({
      chave: nome,
      nome,
      itens: [...lista].sort(compararHistoricoMaisRecentePrimeiro),
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

function rotuloStatusHistorico(status: string): string {
  switch (status) {
    case "enfileirado":
      return "Envio iniciado";
    case "aguardando_pacote":
      return "Aguardando pacote";
    case "enviado":
      return "Enviado";
    case "falha":
      return "Falha no envio";
    default:
      return "—";
  }
}

function variantBadgeStatusHistorico(
  status: string,
): "primary" | "secondary" | "neutral" | "success" | "error" {
  switch (status) {
    case "enfileirado":
    case "aguardando_pacote":
      return "secondary";
    case "enviado":
      return "success";
    case "falha":
      return "error";
    default:
      return "neutral";
  }
}

function rotuloErroHistorico(erro: string | null) {
  if (!erro?.trim()) return "—";
  const texto = erro.trim();
  if (texto === "missing_connection") return "Sem conexão WhatsApp no condomínio";
  if (texto === "send_failed") return "Falha no assistente";
  if (texto === "assistente_timeout") {
    return "Tempo esgotado com o assistente (confira se chegou no WhatsApp e tente de novo)";
  }
  if (texto === "whatsapp_official_disconnected") return "WhatsApp oficial desconectado";
  if (/operation was aborted/i.test(texto)) {
    return "Tempo esgotado com o assistente (confira se chegou no WhatsApp e tente de novo)";
  }
  return texto.length > 48 ? `${texto.slice(0, 45)}…` : texto;
}

type Props = {
  ativo: boolean;
  /** Incrementar após um envio na aba Fila para recarregar o histórico. */
  atualizarVersao?: number;
  podeEditar?: boolean;
  /** Chamado após reverter um envio manual para atualizar a aba Fila. */
  onReversaoEnvioManual?: () => void;
};

export function DisparoHistoricoEnvioPainel({
  ativo,
  atualizarVersao = 0,
  podeEditar = false,
  onReversaoEnvioManual,
}: Props) {
  const { toast } = useToast();
  const reversaoEmAndamentoRef = useRef<Set<number>>(new Set());
  const devolverFilaEmAndamentoRef = useRef<Set<number>>(new Set());
  const [confirmarReversao, setConfirmarReversao] = useState<ItemHistoricoDisparo | null>(null);
  const [confirmarDevolverFila, setConfirmarDevolverFila] = useState<ItemHistoricoDisparo | null>(
    null,
  );
  const [detalheTecnico, setDetalheTecnico] = useState<ItemHistoricoDisparo | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [itens, setItens] = useState<ItemHistoricoDisparo[]>([]);
  const [carregouUmaVez, setCarregouUmaVez] = useState(false);
  const [erroCarregar, setErroCarregar] = useState<string | null>(null);
  const [condominiosAbertos, setCondominiosAbertos] = useState<Set<string>>(() => new Set());

  const grupos = useMemo(() => agruparHistoricoPorCondominio(itens), [itens]);
  const chavesCondominios = useMemo(
    () => grupos.map((grupo) => grupo.chave).join("\u0000"),
    [grupos],
  );

  useEffect(() => {
    if (!chavesCondominios) {
      setCondominiosAbertos((atual) => (atual.size === 0 ? atual : new Set()));
      return;
    }
    const chaves = chavesCondominios.split("\u0000");
    setCondominiosAbertos((atual) => {
      if (atual.size === chaves.length && chaves.every((chave) => atual.has(chave))) {
        return atual;
      }
      return new Set(chaves);
    });
  }, [chavesCondominios]);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErroCarregar(null);
    try {
      const response = await fetch("/api/integracao-whatsapp/disparos/historico", {
        credentials: "same-origin",
        cache: "no-store",
      });
      const data = (await response.json()) as { itens?: ItemHistoricoDisparo[]; error?: string };
      if (!response.ok) {
        throw new Error(data.error ?? "Não foi possível carregar o histórico.");
      }
      setItens(ordenarHistoricoMaisRecentePrimeiro(data.itens ?? []));
      setCarregouUmaVez(true);
    } catch (error) {
      const mensagem = error instanceof Error ? error.message : "Falha ao carregar.";
      setErroCarregar(mensagem);
      setCarregouUmaVez(true);
      toast({
        variant: "error",
        title: "Histórico de envios",
        description: mensagem,
      });
    } finally {
      setCarregando(false);
    }
  }, [toast]);

  useEffect(() => {
    if (!ativo) return;
    void carregar();
  }, [ativo, atualizarVersao, carregar]);

  async function devolverParaFila(item: ItemHistoricoDisparo) {
    const itemId = item.itemId;
    if (!podeEditar || itemId == null || itemId <= 0) return;
    if (devolverFilaEmAndamentoRef.current.has(itemId)) return;
    devolverFilaEmAndamentoRef.current.add(itemId);
    try {
      const response = await fetch("/api/integracao-whatsapp/disparos/devolver-fila", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: itemId }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(data.error ?? "Não foi possível devolver à fila.");
      }
      toast({
        variant: "success",
        title: "Devolvido à fila",
        description: `A unidade ${identificacaoUnidadeHistorico(item)} voltou para a lista de espera.`,
      });
      onReversaoEnvioManual?.();
      await carregar();
    } catch (error) {
      toast({
        variant: "error",
        title: "Voltar para fila",
        description: error instanceof Error ? error.message : "Falha ao devolver à fila.",
      });
    } finally {
      devolverFilaEmAndamentoRef.current.delete(itemId);
      setConfirmarDevolverFila(null);
    }
  }

  async function reverterEnvioManual(item: ItemHistoricoDisparo) {
    const itemId = item.itemId;
    if (!podeEditar || itemId == null || itemId <= 0) return;
    if (reversaoEmAndamentoRef.current.has(itemId)) return;
    reversaoEmAndamentoRef.current.add(itemId);
    try {
      const response = await fetch("/api/integracao-whatsapp/disparos/envio-manual/reverter", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: itemId }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(data.error ?? "Não foi possível reverter o registro.");
      }
      toast({
        variant: "success",
        title: "Registro desfeito",
        description: `A unidade ${identificacaoUnidadeHistorico(item)} voltou para a fila de disparo e o atendimento foi ajustado.`,
      });
      onReversaoEnvioManual?.();
      await carregar();
    } catch (error) {
      toast({
        variant: "error",
        title: "Reverter envio manual",
        description: error instanceof Error ? error.message : "Falha ao reverter.",
      });
    } finally {
      reversaoEmAndamentoRef.current.delete(itemId);
      setConfirmarReversao(null);
    }
  }

  function acoesHistoricoDisparo(item: ItemHistoricoDisparo): TableAction[] {
    const lista: TableAction[] = [
      {
        label: "Ver detalhes técnicos",
        icon: Eye,
        onSelect: () => setDetalheTecnico(item),
      },
    ];
    if (!podeEditar) return lista;
    if (item.podeReverter) {
      lista.push({
        label: "Desfazer registro manual",
        icon: Undo2,
        destructive: true,
        onSelect: () => setConfirmarReversao(item),
      });
    } else if (item.podeDevolverParaFila) {
      lista.push({
        label: "Voltar para fila",
        icon: RotateCcw,
        destructive: true,
        onSelect: () => setConfirmarDevolverFila(item),
      });
    }
    return lista;
  }

  function alternarCondominio(chave: string) {
    setCondominiosAbertos((atual) => {
      const proximo = new Set(atual);
      if (proximo.has(chave)) proximo.delete(chave);
      else proximo.add(chave);
      return proximo;
    });
  }

  if (carregando && !carregouUmaVez) {
    return <SkeletonDisparoWhatsapp label="Carregando histórico de envios" />;
  }

  if (itens.length === 0) {
    return (
      <div className="flex flex-col gap-md">
        <div className="flex justify-end">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void carregar()}
            disabled={carregando}
          >
            <RefreshCw className={`size-4 ${carregando ? "animate-spin" : ""}`} aria-hidden />
            Atualizar
          </Button>
        </div>
        <EmptyState
          icon={<Icon icon={History} size="lg" />}
          title={erroCarregar ? "Histórico indisponível" : "Nenhum envio registrado"}
          description={
            erroCarregar ??
            "Quando mensagens forem disparadas pela fila, elas aparecerão aqui com data, status e eventual erro."
          }
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-lg">
      <div className="flex flex-wrap items-center justify-between gap-sm">
        <p className="text-body-sm text-on-surface-variant">
          Últimos {itens.length} registro{itens.length === 1 ? "" : "s"} (envio iniciado, aguardando
          pacote, enviado ou falha).
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => void carregar()}
          disabled={carregando}
        >
          <RefreshCw className={`size-4 ${carregando ? "animate-spin" : ""}`} aria-hidden />
          Atualizar
        </Button>
      </div>

      <div className="flex flex-col gap-lg" aria-label="Histórico de envios por condomínio">
        {grupos.map((grupo) => {
          const aberto = condominiosAbertos.has(grupo.chave);
          const painelId = `historico-disparo-condo-${grupo.chave.replace(/\s+/g, "-").toLowerCase()}`;
          const qtdUnidades = grupo.itens.length;

          return (
            <section
              key={grupo.chave}
              className="overflow-hidden rounded-lg border border-border-subtle bg-surface-card shadow-card"
            >
              <h3 className="text-label-lg text-on-surface">
                <div className="hidden md:block">
                  <div
                    className={listGroupAccordionDesktopHeaderGridClassName(
                      listGroupAccordionActionColumn12,
                    )}
                  >
                    <button
                      type="button"
                      className={listGroupAccordionDesktopToggleSubgridClassName}
                      aria-expanded={aberto}
                      aria-controls={painelId}
                      onClick={() => alternarCondominio(grupo.chave)}
                    >
                      <span className="flex min-w-0 items-center gap-sm">
                        <span className={listGroupAccordionCondominiumIconClassName} aria-hidden>
                          <Icon icon={Building2} size="sm" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-semibold text-on-surface">
                            {grupo.nome}
                          </span>
                          <span className="mt-xs block text-body-sm font-normal text-on-surface-variant">
                            {qtdUnidades} envio{qtdUnidades === 1 ? "" : "s"}
                          </span>
                        </span>
                      </span>
                      <span
                        className={`${listGroupAccordionChevronClassName} ${listGroupAccordionChevronDesktopClassName}`}
                        aria-hidden
                      >
                        <Icon
                          icon={ChevronDown}
                          size="sm"
                          className={`transition-transform duration-200 ${aberto ? "rotate-180" : ""}`}
                        />
                      </span>
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  className={`${listGroupAccordionToggleClassName} md:hidden`}
                  aria-expanded={aberto}
                  aria-controls={painelId}
                  onClick={() => alternarCondominio(grupo.chave)}
                >
                  <span className="flex min-w-0 items-center gap-sm">
                    <span className={listGroupAccordionCondominiumIconClassName} aria-hidden>
                      <Icon icon={Building2} size="sm" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-on-surface">{grupo.nome}</span>
                      <span className="mt-xs block text-body-sm font-normal text-on-surface-variant">
                        {qtdUnidades} envio{qtdUnidades === 1 ? "" : "s"}
                      </span>
                    </span>
                  </span>
                  <span className={listGroupAccordionChevronClassName} aria-hidden>
                    <Icon
                      icon={ChevronDown}
                      size="sm"
                      className={`transition-transform duration-200 ${aberto ? "rotate-180" : ""}`}
                    />
                  </span>
                </button>
              </h3>

              {aberto ? (
                <div
                  id={painelId}
                  role="region"
                  aria-label={`Histórico de ${grupo.nome}`}
                  className={listGroupAccordionPanelClassName}
                >
                  <Table
                    aria-label={`Envios de ${grupo.nome}`}
                    showExport={false}
                    containerClassName={listGroupEmbeddedTableContainerClassName}
                  >
                    <TableHeader className={listGroupEmbeddedTableHeaderClassName}>
                      <TableRow className="border-border-subtle/50 hover:bg-transparent">
                        <TableHead>Unidade</TableHead>
                        <TableHead>Destinatário</TableHead>
                        <TableHead>WhatsApp</TableHead>
                        <TableHead>Atraso</TableHead>
                        <TableHead>Débito</TableHead>
                        <TableHead>Enviado em</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Detalhe</TableHead>
                        <TableHead actions />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {grupo.itens.map((item) => {
                        const unidade = identificacaoUnidadeHistorico(item);
                        const telefone =
                          formatarTelefone(item.telefone) || item.telefone.trim() || "—";
                        const enviadoEm = formatarEnviadoEmHistorico(item.enviadoEm) || "—";
                        const acoesHistorico = acoesHistoricoDisparo(item);
                        return (
                          <TableRow key={item.id} className={inadimplenciaDebitoRowClassName}>
                            <TableCell className="align-middle font-medium whitespace-nowrap">
                              <div className="flex items-center gap-sm">
                                <span
                                  className={inadimplenciaRelatorioUnitIconClassName}
                                  aria-hidden
                                >
                                  <Icon icon={DoorOpen} size="sm" />
                                </span>
                                <span>{unidade}</span>
                              </div>
                            </TableCell>
                            <TableCell>{item.nomeTitular.trim() || "—"}</TableCell>
                            <TableCell>{telefone}</TableCell>
                            <TableCell>{item.diasAtraso}d</TableCell>
                            <TableCell>{item.referenciaDebito || "—"}</TableCell>
                            <TableCell className="whitespace-nowrap">{enviadoEm}</TableCell>
                            <TableCell>
                              <Badge variant={variantBadgeStatusHistorico(item.status)}>
                                {rotuloStatusHistorico(item.status)}
                              </Badge>
                            </TableCell>
                            <TableCell className="max-w-[14rem] text-body-sm text-on-surface-variant">
                              {item.status === "falha" ? (
                                <span className="block truncate" title={item.erro?.trim() || undefined}>
                                  {rotuloErroHistorico(item.erro)}
                                </span>
                              ) : item.envioManual && item.status === "enviado" ? (
                                "Envio manual"
                              ) : (
                                "—"
                              )}
                            </TableCell>
                            <TableActionsCell
                              label={`Ações do envio — ${unidade}`}
                              actions={acoesHistorico}
                            />
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              ) : null}
            </section>
          );
        })}
      </div>

      <DisparoHistoricoDetalheTecnicoSheet
        open={detalheTecnico !== null}
        onOpenChange={(open) => {
          if (!open) setDetalheTecnico(null);
        }}
        alvo={
          detalheTecnico
            ? {
                historicoId: detalheTecnico.id,
                itemId: detalheTecnico.itemId,
                rotuloUnidade: identificacaoUnidadeHistorico(detalheTecnico),
              }
            : null
        }
      />

      <ConfirmDialog
        open={confirmarReversao !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmarReversao(null);
        }}
        title="Desfazer registro de envio?"
        description={
          confirmarReversao
            ? `A mensagem para a unidade ${identificacaoUnidadeHistorico(confirmarReversao)} não foi enviada? O registro sairá do histórico, a tentativa será removida do atendimento e a unidade voltará à fila de disparo.`
            : undefined
        }
        confirmLabel="Sim, desfazer"
        confirmVariant="critical"
        onConfirm={() => {
          if (confirmarReversao) void reverterEnvioManual(confirmarReversao);
        }}
      />

      <ConfirmDialog
        open={confirmarDevolverFila !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmarDevolverFila(null);
        }}
        title="Voltar para a fila de espera?"
        description={
          confirmarDevolverFila
            ? `O envio da unidade ${identificacaoUnidadeHistorico(confirmarDevolverFila)} sairá desta lista e voltará à fila para revisão e nova tentativa.`
            : undefined
        }
        confirmLabel="Sim, voltar para fila"
        confirmVariant="critical"
        onConfirm={() => {
          if (confirmarDevolverFila) void devolverParaFila(confirmarDevolverFila);
        }}
      />
    </div>
  );
}
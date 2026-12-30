"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { resolverPerfilOperacional } from "@/lib/perfil-operacional";
import { ehAdministradora } from "@/lib/permissions/check";
import { Building2, Clock, FileText, FolderOpen, Pencil, Scale, Trash2, User } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PageMetric, PageMetrics } from "@/components/ui/page-metrics";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar } from "@/components/ui/filter-bar";
import { FiltrosSection } from "@/components/ui/filtros-section";
import { Icon } from "@/components/ui/icon";
import { PAGE_SIZE, Pagination } from "@/components/ui/pagination";
import { PageContent, PageHeader } from "@/components/layout/page-header";
import { SkeletonListPage } from "@/components/ui/skeleton";
import {
  ResponsiveTable,
  Table,
  TableActionsButton,
  TableActionsCell,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableMobileEmpty,
  TableMobileList,
  TableRow,
  type TableSortDirection,
} from "@/components/ui/table";
import { TableMobileCompactCard } from "@/components/ui/table-mobile-compact-card";
import { useToast } from "@/components/ui/toast";
import { JuridicoVisaoListagemTabs } from "@/components/juridico/juridico-visao-listagem-tabs";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { inadimplenciaDebitoRowClassName } from "@/components/ui/list-group-accordion";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { EncaminhamentoJuridicoSheet } from "@/components/juridico/encaminhamento-juridico-sheet";
import {
  agruparEncaminhamentosPorAdvogado,
  JuridicoPorGruposLista,
  type JuridicoLinhaAcao,
} from "@/components/juridico/juridico-por-grupos-lista";
import { JuridicoAdvogadoHero } from "@/components/juridico/juridico-advogado-hero";
import { JuridicoAdvogadoPainel } from "@/components/juridico/juridico-advogado-painel";
import {
  colunaKanbanDoStatus,
  STATUS_ENCERRADOS_JURIDICO,
} from "@/lib/juridico/kanban-colunas";
import {
  escopoCondominios,
  formatarData,
  nomeCondominio,
  nomeUnidade,
  opcoesAdvogadosResponsaveis,
  statusEncaminhamentoJuridico,
  type Cadastros,
} from "@/data/catalogo";
import { useAuth } from "@/context/auth-context";
import { useCadastros } from "@/context/cadastros-context";
import { usePermissao } from "@/hooks/use-permissao";
import type { EncaminhamentoJuridicoDetalhe } from "@/shared/types/juridico";

const badgeStatus: Record<string, "success" | "secondary" | "error" | "neutral"> = {
  "Aguardando aprovação": "neutral",
  Encaminhado: "secondary",
  Rejeitado: "error",
  "Em análise": "secondary",
  "Documentação pendente": "neutral",
  "Aguardando decisão": "secondary",
  "Pronto para ajuizamento": "success",
  "Retornado à cobrança amigável": "neutral",
  Arquivado: "neutral",
};

type SortKey = "encaminhado" | "condominio" | "unidade" | "advogado" | "status" | "documentos";
type VisaoListagem = "geral" | "advogado";

type DetalheAberto = {
  encaminhamentoId: string;
  unidadeId: number;
  condominioId: number;
  unidade: string;
  condominio: string;
};

function metricValor(valor: number) {
  return String(valor).padStart(2, "0");
}

function tituloEncaminhamentoMobile(item: EncaminhamentoJuridicoDetalhe, cadastros: Cadastros) {
  return `${nomeCondominio(item.condominioId, cadastros)} - ${nomeUnidade(item.unidadeId, cadastros)}`;
}


export default function JuridicoPage() {
  const { user: sessao } = useAuth();
  const cadastros = useCadastros();
  const { pode, permissoes } = usePermissao();
  const { toast } = useToast();
  const podeEditarJuridico = pode("juridico", "editar");
  const perfil = useMemo(() => resolverPerfilOperacional(permissoes), [permissoes]);
  const visaoAdvogado = perfil === "advogado";
  const nomeAdvogadoLogado = useMemo(() => {
    if (!sessao?.userId) return "";
    const usuario = cadastros.usuarios.find((item) => item.id === sessao.userId);
    return usuario?.nome?.trim() ?? "";
  }, [cadastros.usuarios, sessao?.userId]);

  const [encaminhamentos, setEncaminhamentos] = useState<EncaminhamentoJuridicoDetalhe[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erroCarregamento, setErroCarregamento] = useState("");

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("todos");
  const [condominio, setCondominio] = useState("todos");
  const [advogado, setAdvogado] = useState("todos");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [appliedStatus, setAppliedStatus] = useState("todos");
  const [appliedCondominio, setAppliedCondominio] = useState("todos");
  const [appliedAdvogado, setAppliedAdvogado] = useState("todos");

  const [visao, setVisao] = useState<VisaoListagem>("geral");
  const [sortKey, setSortKey] = useState<SortKey>("encaminhado");
  const [sortDirection, setSortDirection] = useState<Exclude<TableSortDirection, "none">>("desc");
  const [page, setPage] = useState(1);
  const [detalhe, setDetalhe] = useState<DetalheAberto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EncaminhamentoJuridicoDetalhe | null>(null);
  const [selecionadoAdvogadoId, setSelecionadoAdvogadoId] = useState<string | null>(null);

  const condominiosEscopo = useMemo(
    () => escopoCondominios(cadastros, sessao?.userId),
    [cadastros, sessao?.userId],
  );

  const advogadosFiltro = useMemo(() => opcoesAdvogadosResponsaveis(cadastros), [cadastros]);

  const carregar = useCallback(async () => {
    if (!sessao) {
      setCarregando(false);
      return;
    }
    setCarregando(true);
    setErroCarregamento("");
    try {
      const params = new URLSearchParams();
      if (appliedStatus !== "todos") params.set("status", appliedStatus);
      if (appliedCondominio !== "todos") params.set("condominioId", appliedCondominio);
      if (appliedAdvogado !== "todos") params.set("advogado", appliedAdvogado);
      const queryString = params.toString();
      const response = await fetch(
        `/api/juridico/encaminhamentos${queryString ? `?${queryString}` : ""}`,
        { credentials: "same-origin" },
      );
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        setErroCarregamento(body?.error ?? "Não foi possível carregar os encaminhamentos.");
        setEncaminhamentos([]);
        return;
      }
      const payload = (await response.json()) as { encaminhamentos?: EncaminhamentoJuridicoDetalhe[] };
      setEncaminhamentos(payload.encaminhamentos ?? []);
    } catch {
      setErroCarregamento("Não foi possível carregar os encaminhamentos.");
      setEncaminhamentos([]);
    } finally {
      setCarregando(false);
    }
  }, [appliedAdvogado, appliedCondominio, appliedStatus, sessao]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  useEffect(() => {
    if (!visaoAdvogado || !nomeAdvogadoLogado) return;
    setAdvogado(nomeAdvogadoLogado);
    setAppliedAdvogado(nomeAdvogadoLogado);
    setVisao("geral");
  }, [visaoAdvogado, nomeAdvogadoLogado]);

  const query = appliedSearch.trim().toLocaleLowerCase("pt-BR");
  const visible = encaminhamentos
    .filter((item) => {
      if (!query) return true;
      const unidade = nomeUnidade(item.unidadeId, cadastros).toLocaleLowerCase("pt-BR");
      const condominioNome = nomeCondominio(item.condominioId, cadastros).toLocaleLowerCase("pt-BR");
      const haystack = `${unidade} ${condominioNome} ${item.advogadoResponsavel} ${item.status}`.toLocaleLowerCase(
        "pt-BR",
      );
      return haystack.includes(query);
    })
    .sort((a, b) => {
      if (visao === "advogado") {
        const adv = a.advogadoResponsavel.localeCompare(b.advogadoResponsavel, "pt-BR");
        if (adv !== 0) return adv;
        const condo = nomeCondominio(a.condominioId, cadastros).localeCompare(
          nomeCondominio(b.condominioId, cadastros),
          "pt-BR",
        );
        if (condo !== 0) return condo;
        return b.encaminhadoEm.localeCompare(a.encaminhadoEm);
      }
      const factor = sortDirection === "asc" ? 1 : -1;
      const left =
        sortKey === "condominio"
          ? nomeCondominio(a.condominioId, cadastros)
          : sortKey === "unidade"
            ? nomeUnidade(a.unidadeId, cadastros)
            : sortKey === "advogado"
              ? a.advogadoResponsavel
              : sortKey === "status"
                ? a.status
                : sortKey === "documentos"
                  ? String(a.documentos?.length ?? 0).padStart(5, "0")
                  : a.encaminhadoEm;
      const right =
        sortKey === "condominio"
          ? nomeCondominio(b.condominioId, cadastros)
          : sortKey === "unidade"
            ? nomeUnidade(b.unidadeId, cadastros)
            : sortKey === "advogado"
              ? b.advogadoResponsavel
              : sortKey === "status"
                ? b.status
                : sortKey === "documentos"
                  ? String(b.documentos?.length ?? 0).padStart(5, "0")
                  : b.encaminhadoEm;
      return left.localeCompare(right, "pt-BR") * factor;
    });

  const gruposAdvogado = useMemo(
    () => agruparEncaminhamentosPorAdvogado(visible, cadastros),
    [visible, cadastros],
  );
  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageRows = visible.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const emAnalise = visible.filter((item) => item.status === "Em análise").length;
  const comDocumentos = visible.filter((item) => (item.documentos?.length ?? 0) > 0).length;

  const metricasAdvogado = useMemo(() => {
    const emAnaliseKanban = visible.filter((item) => {
      const col = colunaKanbanDoStatus(item.status);
      return col === "para_analise" || col === "em_andamento";
    }).length;
    const comAcaoDefinida = visible.filter(
      (item) => colunaKanbanDoStatus(item.status) === "acao_definida",
    ).length;
    const finalizados = visible.filter((item) =>
      (STATUS_ENCERRADOS_JURIDICO as readonly string[]).includes(item.status),
    ).length;
    return {
      total: visible.length,
      emAnalise: emAnaliseKanban,
      comAcaoDefinida,
      finalizados,
    };
  }, [visible]);

  function directionFor(key: SortKey): TableSortDirection {
    return sortKey === key ? sortDirection : "none";
  }

  function handleSort(key: SortKey) {
    if (sortKey !== key) {
      setSortKey(key);
      setSortDirection(key === "encaminhado" ? "desc" : "asc");
      return;
    }
    if (sortDirection === "asc") {
      setSortDirection("desc");
      return;
    }
    setSortKey("encaminhado");
    setSortDirection("desc");
  }

  function handleApply() {
    setAppliedSearch(search);
    setAppliedStatus(status);
    setAppliedCondominio(condominio);
    setAppliedAdvogado(advogado);
    setPage(1);
  }

  function handleClear() {
    setSearch("");
    setStatus("todos");
    setCondominio("todos");
    const advogadoLimpo = visaoAdvogado && nomeAdvogadoLogado ? nomeAdvogadoLogado : "todos";
    setAdvogado(advogadoLimpo);
    setAppliedSearch("");
    setAppliedStatus("todos");
    setAppliedCondominio("todos");
    setAppliedAdvogado(advogadoLimpo);
    setPage(1);
  }

  function abrirDetalhe(item: EncaminhamentoJuridicoDetalhe) {
    setDetalhe({
      encaminhamentoId: item.id,
      unidadeId: item.unidadeId,
      condominioId: item.condominioId,
      unidade: nomeUnidade(item.unidadeId, cadastros),
      condominio: nomeCondominio(item.condominioId, cadastros),
    });
  }

  function solicitarExclusao(item: EncaminhamentoJuridicoDetalhe) {
    setDeleteTarget(item);
  }

  function acoesEncaminhamento(item: EncaminhamentoJuridicoDetalhe): JuridicoLinhaAcao[] {
    const lista: JuridicoLinhaAcao[] = [];
    if (pode("juridico", "ler")) {
      lista.push({ label: "Ver detalhes", icon: Scale, onSelect: () => abrirDetalhe(item) });
    }
    if (podeEditarJuridico) {
      lista.push({ label: "Editar", icon: Pencil, onSelect: () => abrirDetalhe(item) });
      if (ehAdministradora(permissoes)) {
        lista.push({
          label: "Excluir",
          icon: Trash2,
          destructive: true,
          onSelect: () => solicitarExclusao(item),
        });
      }
    }
    return lista;
  }

  async function confirmarExclusao() {
    if (!deleteTarget || !podeEditarJuridico) return;
    try {
      const response = await fetch(`/api/juridico/encaminhamentos/${deleteTarget.id}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        toast({ variant: "error", title: body?.error ?? "Não foi possível excluir o encaminhamento." });
        return;
      }
      if (detalhe?.encaminhamentoId === deleteTarget.id) {
        setDetalhe(null);
      }
      setDeleteTarget(null);
      toast({ variant: "success", title: "Encaminhamento excluído." });
      await carregar();
    } catch {
      toast({ variant: "error", title: "Não foi possível excluir o encaminhamento." });
    }
  }

  const emptyState = (
    <EmptyState
      icon={<Icon icon={Scale} size="lg" className="text-on-surface-variant" />}
      title={
        encaminhamentos.length === 0 && !carregando
          ? "Nenhum encaminhamento"
          : "Nenhum encaminhamento encontrado"
      }
      description={
        encaminhamentos.length === 0 && !carregando
          ? pode("juridico", "criar")
            ? "Encaminhe casos a partir da fila de cobranças ou do histórico da unidade."
            : "Não há casos no seu escopo no momento."
          : "Ajuste a busca ou os filtros de status, condomínio e advogado."
      }
    />
  );

  const desktopTableGeral = (
    <Table aria-label="Encaminhamentos jurídicos" showExport={false} fitContainer>
      <TableHeader>
        <TableRow className="border-border-subtle/50 hover:bg-transparent">
          <TableHead
            sortable
            sortDirection={directionFor("encaminhado")}
            onSort={() => handleSort("encaminhado")}
          >
            Encaminhado
          </TableHead>
          <TableHead
            sortable
            sortDirection={directionFor("condominio")}
            onSort={() => handleSort("condominio")}
          >
            Condomínio
          </TableHead>
          <TableHead sortable sortDirection={directionFor("unidade")} onSort={() => handleSort("unidade")}>
            Unidade
          </TableHead>
          <TableHead sortable sortDirection={directionFor("advogado")} onSort={() => handleSort("advogado")}>
            Advogado
          </TableHead>
          <TableHead sortable sortDirection={directionFor("status")} onSort={() => handleSort("status")}>
            Status
          </TableHead>
          <TableHead
            align="right"
            sortable
            sortDirection={directionFor("documentos")}
            onSort={() => handleSort("documentos")}
          >
            Documentos
          </TableHead>
          <TableHead actions />
        </TableRow>
      </TableHeader>
      <TableBody>
        {visible.length === 0 ? (
          <TableEmpty colSpan={7}>{emptyState}</TableEmpty>
        ) : (
          pageRows.map((item) => {
            const identificacaoUnidade =
              cadastros.unidades.find((unidade) => unidade.id === item.unidadeId)?.identificacao?.trim() ||
              nomeUnidade(item.unidadeId, cadastros);
            const rotuloAcoes = `${nomeCondominio(item.condominioId, cadastros)} · ${identificacaoUnidade}`;
            return (
            <TableRow key={item.id} className={inadimplenciaDebitoRowClassName}>
              <TableCell className="font-medium">{formatarData(item.encaminhadoEm)}</TableCell>
              <TableCell>{nomeCondominio(item.condominioId, cadastros)}</TableCell>
              <TableCell>{identificacaoUnidade}</TableCell>
              <TableCell>{item.advogadoResponsavel}</TableCell>
              <TableCell>
                <div className="flex justify-start">
                  <Badge variant={badgeStatus[item.status] ?? "secondary"}>{item.status}</Badge>
                </div>
              </TableCell>
              <TableCell align="right" className="tabular-nums">
                {item.documentos?.length ?? 0}
              </TableCell>
              <TableActionsCell
                label={`Ações do encaminhamento — ${rotuloAcoes}`}
                actions={acoesEncaminhamento(item)}
              />
            </TableRow>
            );
          })
        )}
      </TableBody>
    </Table>
  );

  const mobileTableGeral =
    visible.length === 0 ? (
      <TableMobileEmpty>{emptyState}</TableMobileEmpty>
    ) : (
      <TableMobileList aria-label="Encaminhamentos jurídicos">
        {pageRows.map((item, index) => (
          <TableMobileCompactCard
            key={item.id}
            leadIcon={Scale}
            title={tituloEncaminhamentoMobile(item, cadastros)}
            subtitle={`Encaminhado em ${formatarData(item.encaminhadoEm)}`}
            position={{ index: index + 1 + (currentPage - 1) * PAGE_SIZE, total: visible.length }}
            trailing={
              <TableActionsButton
                label={`Ações do encaminhamento — ${tituloEncaminhamentoMobile(item, cadastros)}`}
                actions={acoesEncaminhamento(item)}
              />
            }
            spotlight={{ icon: User, label: "Advogado", children: item.advogadoResponsavel }}
            metrics={[
              {
                icon: FileText,
                label: "Situação",
                children: (
                  <Badge variant={badgeStatus[item.status] ?? "secondary"} className="w-fit font-normal">
                    {item.status}
                  </Badge>
                ),
              },
              {
                icon: FolderOpen,
                label: "Documentos",
                children: <span className="tabular-nums">{item.documentos?.length ?? 0}</span>,
              },
              {
                icon: Building2,
                label: "Condomínio",
                children: <span className="line-clamp-2">{nomeCondominio(item.condominioId, cadastros)}</span>,
              },
              { icon: Clock, label: "Data", children: formatarData(item.encaminhadoEm) },
            ]}
          />
        ))}
      </TableMobileList>
    );

  const desktopTableAdvogado = (
    <JuridicoPorGruposLista
      grupos={gruposAdvogado}
      modo="advogado"
      cadastros={cadastros}
      emptyState={emptyState}
      acoesLinha={acoesEncaminhamento}
      variante="desktop"
    />
  );

  const mobileTableAdvogado = (
    <JuridicoPorGruposLista
      grupos={gruposAdvogado}
      modo="advogado"
      cadastros={cadastros}
      emptyState={emptyState}
      acoesLinha={acoesEncaminhamento}
      variante="mobile"
    />
  );

  return (
    <WorkspaceShell>
      <PageHeader
        icon={Scale}
        title="Jurídico"
        description={
          visaoAdvogado
            ? "Acompanhe, analise e defina as ações jurídicas dos casos encaminhados."
            : "Encaminhamentos jurídicos e acompanhamento pelos advogados."
        }
        className="max-md:py-sm max-md:[&_h1]:leading-tight max-md:[&_p]:leading-snug"
      />
      <PageContent className="max-md:gap-md max-md:py-md">
        {erroCarregamento ? (
          <p className="text-body-sm text-error" role="alert">
            {erroCarregamento}
          </p>
        ) : null}
        {carregando && encaminhamentos.length === 0 ? (
          <SkeletonListPage metrics={3} rows={8} cols={6} label="Carregando encaminhamentos" />
        ) : visaoAdvogado ? (
          <>
            <JuridicoAdvogadoHero metricas={metricasAdvogado} />

            <FiltrosSection>
              <FilterBar
                searchValue={search}
                onSearchChange={setSearch}
                searchPlaceholder="Buscar unidade ou condomínio…"
                onApply={handleApply}
                onClear={handleClear}
                fields={[
                  {
                    id: "status",
                    label: "Status",
                    value: status,
                    onChange: setStatus,
                    options: [
                      { value: "todos", label: "Todos" },
                      ...statusEncaminhamentoJuridico
                        .filter((item) => item !== "Aguardando aprovação" && item !== "Rejeitado")
                        .map((item) => ({ value: item, label: item })),
                    ],
                  },
                  {
                    id: "condominio",
                    label: "Condomínio",
                    value: condominio,
                    onChange: setCondominio,
                    options: [
                      { value: "todos", label: "Todos" },
                      ...condominiosEscopo.map((item) => ({ value: String(item.id), label: item.nome })),
                    ],
                  },
                ]}
              />
            </FiltrosSection>

            <JuridicoAdvogadoPainel
              itens={visible}
              cadastros={cadastros}
              selecionadoId={selecionadoAdvogadoId}
              onSelecionar={setSelecionadoAdvogadoId}
              podeEditar={podeEditarJuridico}
              onSalvo={() => void carregar()}
              vazioPorFiltro={encaminhamentos.length > 0 && visible.length === 0}
            />
          </>
        ) : (
          <>
        <section aria-label="Resumo jurídico">
          <PageMetrics aria-label="Resumo jurídico" desktopCols={3}>
            <PageMetric
              accent="primary"
              rotulo="Encaminhamentos"
              valor={metricValor(visible.length)}
              detalhe="Com os filtros aplicados"
              icon={Scale}
            />
            <PageMetric
              accent="tertiary"
              rotulo="Em análise"
              valor={metricValor(emAnalise)}
              detalhe="Aguardando análise"
              icon={Clock}
            />
            <PageMetric
              accent="brass"
              rotulo="Com documentos"
              valor={metricValor(comDocumentos)}
              detalhe="Com arquivo anexado"
              icon={FileText}
            />
          </PageMetrics>
        </section>

        <FiltrosSection>
          <FilterBar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Buscar unidade, condomínio ou advogado…"
            onApply={handleApply}
            onClear={handleClear}
            fields={[
              {
                id: "status",
                label: "Status",
                value: status,
                onChange: setStatus,
                options: [
                  { value: "todos", label: "Todos" },
                  ...statusEncaminhamentoJuridico.map((item) => ({ value: item, label: item })),
                ],
              },
              {
                id: "condominio",
                label: "Condomínio",
                value: condominio,
                onChange: setCondominio,
                options: [
                  { value: "todos", label: "Todos" },
                  ...condominiosEscopo.map((item) => ({ value: String(item.id), label: item.nome })),
                ],
              },
              {
                id: "advogado",
                label: "Advogado",
                value: advogado,
                onChange: setAdvogado,
                options: [
                  { value: "todos", label: "Todos" },
                  ...advogadosFiltro.map((item) => ({ value: item, label: item })),
                ],
              },
            ]}
          />
        </FiltrosSection>

        <Tabs
          value={visao}
          onValueChange={(value) => {
            setVisao(value as VisaoListagem);
            setPage(1);
          }}
          defaultValue="advogado"
          className="flex flex-col gap-md"
        >
          <div className="border-b border-border-subtle">
            <JuridicoVisaoListagemTabs
              className="min-w-0 w-full"
              value={visao}
              onValueChange={(next) => {
                setVisao(next);
                setPage(1);
              }}
            />
          </div>
          <TabsContent value="advogado" className="flex flex-col gap-md !bg-transparent !p-0">
            <ResponsiveTable
              desktop={desktopTableAdvogado}
              mobile={mobileTableAdvogado}
              showExport={false}
            />
          </TabsContent>
          <TabsContent value="geral" className="flex flex-col gap-md !bg-transparent !p-0">
            <ResponsiveTable desktop={desktopTableGeral} mobile={mobileTableGeral} showExport={false} />
            {visible.length > 0 ? (
              <Pagination page={currentPage} total={visible.length} onPageChange={setPage} />
            ) : null}
          </TabsContent>
        </Tabs>
          </>
        )}
      </PageContent>

      <EncaminhamentoJuridicoSheet
        encaminhamentoId={detalhe?.encaminhamentoId ?? null}
        unidadeId={detalhe?.unidadeId ?? null}
        condominioId={detalhe?.condominioId ?? null}
        tituloUnidade={detalhe?.unidade}
        tituloCondominio={detalhe?.condominio}
        onClose={() => setDetalhe(null)}
        onSalvo={() => void carregar()}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Excluir encaminhamento?"
        description={
          deleteTarget
            ? `O encaminhamento de ${nomeUnidade(deleteTarget.unidadeId, cadastros)} (${nomeCondominio(deleteTarget.condominioId, cadastros)}) será removido permanentemente.`
            : undefined
        }
        confirmLabel="Excluir"
        confirmVariant="critical"
        onConfirm={() => void confirmarExclusao()}
      />
    </WorkspaceShell>
  );
}

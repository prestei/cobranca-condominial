"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { FormEvent } from "react";
import {
  ImportacaoWizardSheet,
  type ImportacaoWizardHandle,
} from "@/components/importacao-wizard/importacao-wizard-sheet";
import type { AlteracaoInlineRelatorioDebito } from "@/components/debitos/inadimplencia-relatorio-edicao-inline";
import {
  agruparDebitosPorCondominio,
  InadimplenciaPorCondominioLista,
} from "@/components/debitos/inadimplencia-relatorio-table";
import {
  Building2,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Flag,
  ClipboardList,
  Clock,
  DoorOpen,
  FileText,
  Hash,
  Layers,
  Link2,
  Pencil,
  Percent,
  Plus,
  Receipt,
  Scale,
  Trash2,
  Wallet,
} from "lucide-react";
import { useAgendarAtendimento } from "@/context/agendar-atendimento-context";
import {
  InadimplenciaPainelGraficos,
} from "@/components/debitos/inadimplencia-painel-graficos";
import { InadimplenciaHistoricoPainel } from "@/components/debitos/inadimplencia-historico-painel";
import { InadimplenciaRecorteListagem } from "@/components/debitos/inadimplencia-recorte-listagem";
import { InadimplenciaRecortePorCondominioLista } from "@/components/debitos/inadimplencia-recorte-por-condominio-lista";
import { InadimplenciaRecorteSituacaoTabs } from "@/components/debitos/inadimplencia-recorte-situacao-tabs";
import { HistoricoUnidadeSheet } from "@/components/unidades/historico-unidade-sheet";
import { Button } from "@/components/ui/button";
import { CardMetric } from "@/components/ui/card-metric";
import { KpiMobileCard } from "@/components/ui/kpi-mobile-card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ValorEmitidoCampo } from "@/components/debitos/valor-emitido-campo";
import { FilterBar } from "@/components/ui/filter-bar";
import { FiltrosSection } from "@/components/ui/filtros-section";
import { FormSteps } from "@/components/ui/form-steps";
import { Icon } from "@/components/ui/icon";
import { DateInput } from "@/components/ui/date-input";
import { FormField, Input, Select, Textarea } from "@/components/ui/input";
import { PAGE_SIZE, Pagination } from "@/components/ui/pagination";
import { PageContent, PageHeader } from "@/components/layout/page-header";
import { resolverPeriodo, type PeriodValue } from "@/components/ui/period-input";
import { SkeletonListPage, SkeletonTable } from "@/components/ui/skeleton";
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
  SheetTitle,
} from "@/components/ui/sheet";
import { ResponsiveTable, TableDataBar, type TableAction, type TableExportFormat } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import {
  vencimentoParaFaixaDashboard,
  type FaixaAtrasoDashboardId,
} from "@/lib/dashboard/labels";
import {
  correspondeBuscaTexto,
  dataCorteLimite,
  debitoAbertoNaData,
  debitoEmAberto,
  diasDeAtraso,
  formatarData,
  formatarMoeda,
  hojeIso,
  escopoCondominios,
  escopoUnidades,
  nomeCondominio,
  nomeUnidade,
  origensDebito,
  debitoPrescrito,
  situacaoCobrancaUnidade,
  situacaoInadimplenciaDebito,
  situacoesInadimplencia,
  situacoesUnidade,
  SITUACAO_INADIMPLENCIA_ATIVA,
  SITUACAO_INADIMPLENCIA_PRESCRITA,
  statusDebito,
  type Debito,
  type Unidade,
} from "@/data/catalogo";
import { rotuloIdentificacaoUnidade } from "@/shared/lib/fila-helpers";
import type { DebitoNegociacaoFinanceira } from "@/lib/debitos/negotiation-financial-sync";
import { DelinquencyTrackingBadge } from "@/components/debitos/delinquency-tracking-badge";
import {
  computeDelinquencyTrackingForDebt,
  delinquencyTrackingDaysCaptionForCondominiumId,
  resolveDelinquencyTrackingDays,
} from "@/lib/inadimplencia/delinquency-tracking";
import { useAuth } from "@/context/auth-context";
import { useCadastros, useCadastrosStatus } from "@/context/cadastros-context";
import { usePermissao } from "@/hooks/use-permissao";
import { calcularIndicadoresInadimplencia } from "@/lib/debitos/indicadores";
import { yearMonthFromIso } from "@/lib/condominios/issued-amounts";
import {
  colunasExportacaoRecorte,
  contextoCobrancaUnidade,
  formatoLinhaExportacaoRecorte,
} from "@/lib/debitos/recorte-listagem-operacional";
import {
  filtrarDebitosPorRecorteListagem,
  ROTULOS_RECORTE_LISTAGEM,
  type RecorteListagemInadimplenciaId,
} from "@/lib/debitos/painel-situacao";
import {
  assinaturaResumoPainelUnidade,
  montarResumoPainelUnidade,
} from "@/lib/debitos/painel-unidade";
import { exportarCsv, exportarExcel, exportarPdf } from "@/lib/exportar";
import {
  COLUNAS_ANEXO_COMPOSICAO_DEBITOS,
  codigoComposicaoDebito,
  competenciaComposicaoDebito,
  componentesComposicaoDebito,
  vencimentoComposicaoDebito,
} from "@/lib/minutas/composicao-anexo-debitos";
import { corpoAtualizacaoDebito } from "@/lib/debitos/corpo-atualizacao-debito";
import { aplicarMascaraMoedaPtBr } from "@/lib/moeda-input";

const etapas = ["Identificação", "Valores e acréscimos", "Pagamento"] as const;
const gradeFormularioDupla = "grid grid-cols-1 gap-md min-[480px]:grid-cols-2";
type ErroCampo =
  | "condominioId"
  | "unidadeId"
  | "referencia"
  | "dataVencimento"
  | "status"
  | "valor"
  | "valorOriginal"
  | "multa"
  | "juros"
  | "correcao"
  | "honorarios"
  | "valorAtualizado"
  | "dataPagamento"
  | "valorPago"
  | "situacaoInadimplencia"
  | "justificativaPrescricao";
function moeda(valor: number) {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function mascaraMoedaParaApi(valor: string): string {
  const limpo = valor.trim().replace(/\s/g, "").replace(/\./g, "").replace(",", ".");
  const numero = Number(limpo);
  if (!Number.isFinite(numero) || numero < 0) return "";
  return numero.toFixed(2);
}

function decimalApiParaMascaraMoeda(valor: string | undefined): string {
  const bruto = (valor ?? "").trim();
  if (!bruto) return "";
  const numero = Number(bruto.replace(",", "."));
  if (!Number.isFinite(numero)) return bruto;
  return aplicarMascaraMoedaPtBr(String(Math.round(numero * 100)));
}

function aplicarMascaraReferenciaMesAno(valor: string): string {
  const digitos = valor.replace(/\D/g, "").slice(0, 6);
  if (digitos.length <= 2) return digitos;
  return `${digitos.slice(0, 2)}/${digitos.slice(2)}`;
}

function percentual(valor: number) {
  return `${valor.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

function debitoParaFormulario(item: Debito) {
  return {
    condominioId: String(item.condominioId),
    unidadeId: String(item.unidadeId),
    referencia: item.referencia ?? "",
    descricao: item.descricao ?? "",
    dataVencimento: item.dataVencimento ?? "",
    valor: decimalApiParaMascaraMoeda(item.valor),
    valorOriginal: decimalApiParaMascaraMoeda(item.valorOriginal),
    multa: decimalApiParaMascaraMoeda(item.multa),
    juros: decimalApiParaMascaraMoeda(item.juros),
    correcao: decimalApiParaMascaraMoeda(item.correcao),
    honorarios: decimalApiParaMascaraMoeda(item.honorarios),
    valorAtualizado: decimalApiParaMascaraMoeda(item.valorAtualizado),
    status: item.status ?? "",
    dataPagamento: item.dataPagamento ?? "",
    valorPago: decimalApiParaMascaraMoeda(item.valorPago),
    origem: item.origem ?? "",
    identificadorExterno: item.identificadorExterno ?? "",
    situacaoInadimplencia: situacaoInadimplenciaDebito(item),
    justificativaPrescricao: item.justificativaPrescricao ?? "",
  };
}

function rotuloUnidadeForm(item: Unidade) {
  return rotuloIdentificacaoUnidade(item.identificacao, item.bloco);
}

type FormDebitoState = typeof formularioVazioBase;

const formularioVazioBase = {
  condominioId: "",
  unidadeId: "",
  referencia: "",
  descricao: "",
  dataVencimento: "",
  valor: "",
  valorOriginal: "",
  multa: "",
  juros: "",
  correcao: "",
  honorarios: "",
  valorAtualizado: "",
  status: "",
  dataPagamento: "",
  valorPago: "",
  origem: "",
  identificadorExterno: "",
  situacaoInadimplencia: SITUACAO_INADIMPLENCIA_ATIVA as string,
  justificativaPrescricao: "",
};

const formularioVazio: FormDebitoState = formularioVazioBase;

const periodoTodos: PeriodValue = { preset: "todos", de: "", ate: "" };

function DebitosPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { user: sessao, loading: authLoading } = useAuth();
  const { pode } = usePermissao();
  const { abrir: abrirAgendar } = useAgendarAtendimento();
  const podeImportar = pode("importacoes", "criar");
  const podeEditarDebitos = pode("debitos", "editar");
  const podeExcluirDebitos = pode("debitos", "excluir");
  const formId = useId();
  const importacaoWizardRef = useRef<ImportacaoWizardHandle>(null);
  const cadastros = useCadastros();
  const {
    refetch,
    refetchReferencias,
    loading: referenciasCarregando,
    debitosCondominioCarregado,
    enfileirarDebitosCondominios,
    refetchDebitosCondominio,
  } = useCadastrosStatus();
  const debitos = cadastros.debitos;
  const [painelPronto, setPainelPronto] = useState(false);
  const paginaCarregando = authLoading || referenciasCarregando || !painelPronto;
  const [search, setSearch] = useState("");
  const [periodo, setPeriodo] = useState(periodoTodos);
  const [dataBase, setDataBase] = useState(hojeIso);
  const [condominioId, setCondominioId] = useState("todos");
  const [cidade, setCidade] = useState("todas");
  const [status, setStatus] = useState("todos");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [appliedPeriodo, setAppliedPeriodo] = useState(periodoTodos);
  const [appliedDataBase, setAppliedDataBase] = useState(hojeIso);
  const [appliedCondominioId, setAppliedCondominioId] = useState("todos");
  const [appliedCidade, setAppliedCidade] = useState("todas");
  const [appliedStatus, setAppliedStatus] = useState("todos");
  const [origem, setOrigem] = useState("todas");
  const [appliedOrigem, setAppliedOrigem] = useState("todas");
  const [unidadeId, setUnidadeId] = useState("todas");
  const [appliedUnidadeId, setAppliedUnidadeId] = useState("todas");
  const [situacaoCobranca, setSituacaoCobranca] = useState("todas");
  const [appliedSituacaoCobranca, setAppliedSituacaoCobranca] = useState("todas");
  const [situacaoInadimplencia, setSituacaoInadimplencia] = useState("todas");
  const [appliedSituacaoInadimplencia, setAppliedSituacaoInadimplencia] = useState("todas");
  const [recorteSituacao, setRecorteSituacao] = useState<RecorteListagemInadimplenciaId>("em_aberto");
  const [page, setPage] = useState(1);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [reopenSheetAfterLeaveDismiss, setReopenSheetAfterLeaveDismiss] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Debito | null>(null);
  const [step, setStep] = useState(0);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<FormDebitoState>(formularioVazio);
  const [baseline, setBaseline] = useState<FormDebitoState>(formularioVazio);
  const [errors, setErrors] = useState<Partial<Record<ErroCampo, string>>>({});
  const [carregandoEdicao, setCarregandoEdicao] = useState(false);
  const [prescricaoTarget, setPrescricaoTarget] = useState<Debito | null>(null);
  const [prescricaoJustificativa, setPrescricaoJustificativa] = useState("");
  const [prescricaoErro, setPrescricaoErro] = useState("");
  const [prescricaoSalvando, setPrescricaoSalvando] = useState(false);
  const [removerPrescricaoTarget, setRemoverPrescricaoTarget] = useState<Debito | null>(null);
  const [negociacaoPorDebito, setNegociacaoPorDebito] = useState<Map<number, DebitoNegociacaoFinanceira>>(
    () => new Map(),
  );
  const [codigoRe, setCodigoRe] = useState("todos");
  const [appliedCodigoRe, setAppliedCodigoRe] = useState("todos");
  const [historicoUnidadeId, setHistoricoUnidadeId] = useState<number | null>(null);

  const condominiosVisiveis = escopoCondominios(cadastros, sessao?.userId);
  const unidadesVisiveis = escopoUnidades(cadastros, sessao?.userId);

  async function sincronizarCadastrosRelacionados(opcoes?: { atualizarCatalogo?: boolean }) {
    const atualizarCatalogo = opcoes?.atualizarCatalogo ?? true;
    if (!atualizarCatalogo) return;
    await refetchReferencias();
  }

  async function recarregarDebitosDoServidor(condominioId?: number) {
    const ids =
      condominioId != null && condominioId > 0
        ? [condominioId]
        : condominiosVisiveis.map((item) => item.id);
    if (ids.length === 0) return;
    if (ids.length === 1) {
      await refetchDebitosCondominio(ids[0]!);
      return;
    }
    for (const id of ids) {
      await refetchDebitosCondominio(id);
    }
  }

  type DebitoComNegociacaoApi = Debito & { negociacaoFinanceira?: DebitoNegociacaoFinanceira };

  function extrairMapaNegociacao(debitosLista: Debito[]): Map<number, DebitoNegociacaoFinanceira> {
    const mapa = new Map<number, DebitoNegociacaoFinanceira>();
    for (const item of debitosLista) {
      const negociacao = (item as DebitoComNegociacaoApi).negociacaoFinanceira;
      if (negociacao) mapa.set(item.id, negociacao);
    }
    return mapa;
  }

  function negociacaoFinanceiraDoDebito(item: Debito): DebitoNegociacaoFinanceira | undefined {
    return negociacaoPorDebito.get(item.id);
  }

  useEffect(() => {
    setNegociacaoPorDebito(extrairMapaNegociacao(debitos));
  }, [debitos]);

  useEffect(() => {
    const pronto = !authLoading && !referenciasCarregando && Boolean(sessao?.userId);
    setPainelPronto(pronto);
  }, [sessao?.userId, authLoading, referenciasCarregando]);

  useEffect(() => {
    if (!searchParams) return;
    if (!searchParams.toString()) {
      return;
    }
    const params = new URLSearchParams(searchParams.toString());
    let changed = false;

    const dataBaseQuery = params.get("dataBase");
    if (dataBaseQuery && /^\d{4}-\d{2}-\d{2}$/.test(dataBaseQuery)) {
      setDataBase(dataBaseQuery);
      setAppliedDataBase(dataBaseQuery);
      changed = true;
      params.delete("dataBase");
    }

    const condominioQuery = params.get("condominio") ?? params.get("condominioId");
    if (condominioQuery && cadastros.condominios.some((item) => String(item.id) === condominioQuery)) {
      setCondominioId(condominioQuery);
      setAppliedCondominioId(condominioQuery);
      changed = true;
      params.delete("condominio");
    }

    const unidadeQuery = params.get("unidade");
    if (unidadeQuery && cadastros.unidades.some((item) => String(item.id) === unidadeQuery)) {
      setUnidadeId(unidadeQuery);
      setAppliedUnidadeId(unidadeQuery);
      changed = true;
      params.delete("unidade");
    }

    const faixaQuery = params.get("faixaAtraso");
    if (faixaQuery) {
      const base = dataBaseQuery || appliedDataBase;
      const intervalo = vencimentoParaFaixaDashboard(faixaQuery as FaixaAtrasoDashboardId, base);
      if (intervalo) {
        const periodoFaixa: PeriodValue = {
          preset: "personalizado",
          de: intervalo.vencimentoDe ?? "",
          ate: intervalo.vencimentoAte ?? "",
        };
        setPeriodo(periodoFaixa);
        setAppliedPeriodo(periodoFaixa);
        changed = true;
        params.delete("faixaAtraso");
      }
    }

    if (!changed) return;
    setPage(1);
    router.replace(params.toString() ? `/debitos?${params.toString()}` : "/debitos");
  }, [appliedDataBase, cadastros.condominios, cadastros.unidades, router, searchParams]);

  const query = appliedSearch.trim().toLocaleLowerCase("pt-BR");
  const cidades = [...new Set(cadastros.condominios.map((item) => item.cidade.trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, "pt-BR"),
  );
  const condominiosOrdenados = [...cadastros.condominios].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const unidadesPorId = useMemo(
    () => new Map(cadastros.unidades.map((item) => [item.id, item])),
    [cadastros.unidades],
  );
  const responsaveisPorUnidade = useMemo(() => {
    const porId = new Map(cadastros.responsaveis.map((item) => [item.id, item.nome]));
    const mapa = new Map<number, string[]>();
    for (const vinculo of cadastros.vinculos) {
      const nome = porId.get(vinculo.responsavelId);
      if (!nome) continue;
      const lista = mapa.get(vinculo.unidadeId) ?? [];
      lista.push(nome);
      mapa.set(vinculo.unidadeId, lista);
    }
    return mapa;
  }, [cadastros.responsaveis, cadastros.vinculos]);
  const unidadesFiltroOpcoes = useMemo(
    () =>
      cadastros.unidades
        .filter((item) => condominioId === "todos" || String(item.condominioId) === condominioId)
        .map((item) => ({
          value: String(item.id),
          label: nomeUnidade(item.id, cadastros),
        }))
        .sort((a, b) => a.label.localeCompare(b.label, "pt-BR", { numeric: true })),
    [cadastros, condominioId],
  );
  const faixaPeriodo = resolverPeriodo(appliedPeriodo, hojeIso());
  const debitosFiltrados = useMemo(
    () =>
      debitos
        .filter((item) => {
          const matchesStatus = appliedStatus === "todos" || item.status === appliedStatus;
          const matchesOrigem = appliedOrigem === "todas" || item.origem === appliedOrigem;
          const matchesCondominio = appliedCondominioId === "todos" || String(item.condominioId) === appliedCondominioId;
          const cidadeDebito =
            cadastros.condominios.find((condominio) => condominio.id === item.condominioId)?.cidade.trim() ?? "";
          const matchesCidade = appliedCidade === "todas" || cidadeDebito === appliedCidade;
          const matchesPeriodo =
            (!faixaPeriodo.inicio || item.dataVencimento >= faixaPeriodo.inicio) &&
            (!faixaPeriodo.fim || item.dataVencimento <= faixaPeriodo.fim);
          const matchesUnidade = appliedUnidadeId === "todas" || String(item.unidadeId) === appliedUnidadeId;
          const unidadeDebito = unidadesPorId.get(item.unidadeId);
          const cobrancaUnidade = unidadeDebito ? situacaoCobrancaUnidade(unidadeDebito) : "";
          const matchesSituacaoCobranca =
            appliedSituacaoCobranca === "todas" || cobrancaUnidade === appliedSituacaoCobranca;
          const inadimplenciaDebito = situacaoInadimplenciaDebito(item);
          const matchesSituacaoInadimplencia =
            appliedSituacaoInadimplencia === "todas" || inadimplenciaDebito === appliedSituacaoInadimplencia;
          const matchesBusca =
            query.length === 0 ||
            correspondeBuscaTexto(appliedSearch, {
              unidade: unidadeDebito,
              condominio: nomeCondominio(item.condominioId, cadastros),
              responsaveis: responsaveisPorUnidade.get(item.unidadeId),
              referencia: item.referencia,
              extras: [item.descricao, item.identificadorExterno, item.origem],
            });
          return (
            matchesStatus &&
            matchesOrigem &&
            matchesCondominio &&
            matchesCidade &&
            matchesPeriodo &&
            matchesUnidade &&
            matchesSituacaoCobranca &&
            matchesSituacaoInadimplencia &&
            matchesBusca
          );
        })
        .sort((a, b) => {
          const condo = nomeCondominio(a.condominioId, cadastros).localeCompare(
            nomeCondominio(b.condominioId, cadastros),
            "pt-BR",
          );
          if (condo !== 0) return condo;
          const unidade = nomeUnidade(a.unidadeId, cadastros).localeCompare(
            nomeUnidade(b.unidadeId, cadastros),
            "pt-BR",
          );
          if (unidade !== 0) return unidade;
          return a.dataVencimento.localeCompare(b.dataVencimento);
        }),
    [
      debitos,
      appliedStatus,
      appliedOrigem,
      appliedCondominioId,
      appliedCidade,
      faixaPeriodo.inicio,
      faixaPeriodo.fim,
      appliedUnidadeId,
      appliedSituacaoCobranca,
      appliedSituacaoInadimplencia,
      appliedSearch,
      query,
      unidadesPorId,
      responsaveisPorUnidade,
      cadastros,
      appliedDataBase,
    ],
  );

  const visible = useMemo(
    () => filtrarDebitosPorRecorteListagem(debitosFiltrados, recorteSituacao, appliedDataBase, cadastros),
    [debitosFiltrados, recorteSituacao, appliedDataBase, cadastros],
  );

  const visibleComRe = useMemo(() => {
    if (appliedCodigoRe === "todos") return visible;
    const alvo = appliedCodigoRe.trim().toUpperCase();
    return visible.filter((item) => {
      const re = contextoCobrancaUnidade(cadastros, item.unidadeId).codigoRe;
      return re?.toUpperCase() === alvo;
    });
  }, [visible, appliedCodigoRe, cadastros]);

  const usarRelatorioCondominio =
    recorteSituacao === "em_aberto" || recorteSituacao === "em_negociacao";
  const usarRelatorioFinanceiroEmAberto = usarRelatorioCondominio;
  const usarRecortePorCondominio =
    recorteSituacao !== "em_aberto" && recorteSituacao !== "em_negociacao";
  const unidadeHistoricoPainel =
    recorteSituacao === "historico" && appliedUnidadeId !== "todas" ? Number(appliedUnidadeId) : null;

  const reOpcoes = useMemo(() => {
    const codigos = new Set<string>();
    for (const usuario of cadastros.usuarios) {
      const codigo = usuario.codigoRe?.trim();
      if (codigo) codigos.add(codigo.toUpperCase());
    }
    return [...codigos].sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [cadastros.usuarios]);

  const gruposCondominio = useMemo(
    () => agruparDebitosPorCondominio(visibleComRe, cadastros),
    [visibleComRe, cadastros],
  );
  const descricaoPrazoCondominio = (condominioId: number) =>
    delinquencyTrackingDaysCaptionForCondominiumId(condominioId, cadastros);
  const itensRecorteListagem = visibleComRe;
  const condominioFiltrado =
    appliedCondominioId !== "todos"
      ? cadastros.condominios.find((item) => String(item.id) === appliedCondominioId)
      : undefined;
  const prazoReferenciaKpi = condominioFiltrado ? resolveDelinquencyTrackingDays(condominioFiltrado) : null;
  const rotuloDentroPrazo = prazoReferenciaKpi
    ? `Até ${prazoReferenciaKpi} dias`
    : "Dentro do prazo do condomínio";
  const rotuloAcimaPrazo = prazoReferenciaKpi
    ? `Acima de ${prazoReferenciaKpi} dias`
    : "Acima do prazo do condomínio";
  const corte =
    prazoReferenciaKpi != null ? dataCorteLimite(appliedDataBase, prazoReferenciaKpi) : "";
  const emAbertoNaData = debitosFiltrados.filter((item) => debitoAbertoNaData(item, appliedDataBase));
  const condominiosNoFiltro = useMemo(
    () =>
      cadastros.condominios.filter((item) => {
        const matchesCondominio = appliedCondominioId === "todos" || String(item.id) === appliedCondominioId;
        const matchesCidade = appliedCidade === "todas" || item.cidade.trim() === appliedCidade;
        return matchesCondominio && matchesCidade;
      }),
    [cadastros.condominios, appliedCondominioId, appliedCidade],
  );
  const condominiosListagem = useMemo(
    () => [...condominiosNoFiltro].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    [condominiosNoFiltro],
  );
  const pageCount = Math.max(1, condominiosListagem.length);
  const currentPage = Math.min(page, pageCount);
  const condominioPagina = condominiosListagem[currentPage - 1];
  const condominioPaginaCarregado =
    condominioPagina == null || debitosCondominioCarregado(condominioPagina.id);
  const gruposCondominioPagina = useMemo(
    () =>
      condominioPagina
        ? gruposCondominio.filter((grupo) => grupo.condominioId === condominioPagina.id)
        : [],
    [condominioPagina, gruposCondominio],
  );
  const pageRows = itensRecorteListagem.slice(0, PAGE_SIZE);
  const debitosRecorteCarregados = condominiosListagem.filter((item) =>
    debitosCondominioCarregado(item.id),
  ).length;

  useEffect(() => {
    if (authLoading || referenciasCarregando || !sessao?.userId) return;
    const ids = condominiosListagem.map((item) => item.id);
    if (ids.length === 0) return;
    enfileirarDebitosCondominios(ids, condominioPagina?.id);
  }, [
    authLoading,
    condominioPagina?.id,
    condominiosListagem,
    enfileirarDebitosCondominios,
    referenciasCarregando,
    sessao?.userId,
  ]);

  const unidadeIdsComDebitoFiltrado = useMemo(
    () => new Set(debitosFiltrados.map((item) => item.unidadeId)),
    [debitosFiltrados],
  );
  const unidadesNoRecorte = useMemo(
    () =>
      cadastros.unidades.filter((item) => {
        if (!condominiosNoFiltro.some((condominio) => condominio.id === item.condominioId)) return false;
        if (appliedUnidadeId !== "todas" && String(item.id) !== appliedUnidadeId) return false;
        if (appliedSituacaoCobranca !== "todas" && situacaoCobrancaUnidade(item) !== appliedSituacaoCobranca) {
          return false;
        }
        if (query.length > 0) {
          return (
            unidadeIdsComDebitoFiltrado.has(item.id) ||
            correspondeBuscaTexto(appliedSearch, {
              unidade: item,
              condominio: nomeCondominio(item.condominioId, cadastros),
              responsaveis: responsaveisPorUnidade.get(item.id),
            })
          );
        }
        return true;
      }),
    [
      cadastros,
      condominiosNoFiltro,
      appliedUnidadeId,
      appliedSituacaoCobranca,
      query,
      appliedSearch,
      unidadeIdsComDebitoFiltrado,
      responsaveisPorUnidade,
    ],
  );
  const unidadesCarteira = unidadesNoRecorte.length;
  const inadimplenciasPrescritasRecorte = emAbertoNaData.filter((item) => debitoPrescrito(item)).length;
  const indicadores = calcularIndicadoresInadimplencia({
    debitos: emAbertoNaData,
    dataBase: appliedDataBase,
    unidadesCarteira,
    catalog: cadastros,
    condominiosNoRecorte: condominiosNoFiltro,
  });
  const totalOriginal = indicadores.totalOriginal;
  const totalAtualizado = indicadores.totalAtualizado;
  const ateLimite = indicadores.ateLimite;
  const acimaLimite = indicadores.acimaLimite;
  const unidadesDevedoras = indicadores.unidadesDevedoras;
  const yearMonthDataBase = yearMonthFromIso(appliedDataBase) ?? appliedDataBase.slice(0, 7);
  const percentualValorAcima =
    totalAtualizado > 0 ? (acimaLimite / totalAtualizado) * 100 : null;
  const percentualValorAte =
    totalAtualizado > 0 ? (ateLimite / totalAtualizado) * 100 : null;
  const resumoPainelUnidade = useMemo(
    () => montarResumoPainelUnidade(unidadesNoRecorte, debitosFiltrados, appliedDataBase, cadastros),
    [unidadesNoRecorte, debitosFiltrados, appliedDataBase, cadastros],
  );
  const chaveGraficos = useMemo(
    () =>
      [
        appliedPeriodo.preset,
        appliedPeriodo.de,
        appliedPeriodo.ate,
        appliedCondominioId,
        appliedUnidadeId,
        appliedCidade,
        appliedStatus,
        appliedSituacaoCobranca,
        appliedSituacaoInadimplencia,
        appliedOrigem,
        appliedDataBase,
        query,
        assinaturaResumoPainelUnidade(resumoPainelUnidade),
        `${totalAtualizado.toFixed(2)}|${ateLimite.toFixed(2)}|${acimaLimite.toFixed(2)}`,
      ].join("::"),
    [
      appliedPeriodo.preset,
      appliedPeriodo.de,
      appliedPeriodo.ate,
      appliedCondominioId,
      appliedUnidadeId,
      appliedCidade,
      appliedStatus,
      appliedSituacaoCobranca,
      appliedSituacaoInadimplencia,
      appliedOrigem,
      appliedDataBase,
      query,
      resumoPainelUnidade,
      totalAtualizado,
      ateLimite,
      acimaLimite,
    ],
  );
  const subtituloUnidadesGrafico =
    unidadesCarteira > 0
      ? `${unidadesDevedoras} de ${unidadesCarteira} unidades com débito vencido na data-base ${formatarData(appliedDataBase)}${
          inadimplenciasPrescritasRecorte > 0
            ? ` · ${inadimplenciasPrescritasRecorte} inadimplência(s) prescrita(s) no recorte`
            : ""
        }`
      : "Sem unidades no recorte filtrado";
  const vazioGrafico = (
    <p className="py-lg text-center text-body-sm text-on-surface-variant">Sem dados no recorte.</p>
  );

  function handleApply() {
    setAppliedSearch(search);
    setAppliedPeriodo(periodo);
    setAppliedDataBase(dataBase || hojeIso());
    setAppliedCondominioId(condominioId);
    setAppliedCidade(cidade);
    setAppliedStatus(status);
    setAppliedOrigem(origem);
    setAppliedUnidadeId(unidadeId);
    setAppliedSituacaoCobranca(situacaoCobranca);
    setAppliedSituacaoInadimplencia(situacaoInadimplencia);
    setAppliedCodigoRe(
      recorteSituacao === "em_aberto" || recorteSituacao === "em_negociacao" ? codigoRe : "todos",
    );
    setPage(1);
  }

  function handleClear() {
    const hoje = hojeIso();
    setSearch("");
    setPeriodo(periodoTodos);
    setDataBase(hoje);
    setCondominioId("todos");
    setCidade("todas");
    setStatus("todos");
    setAppliedSearch("");
    setAppliedPeriodo(periodoTodos);
    setAppliedDataBase(hoje);
    setAppliedCondominioId("todos");
    setAppliedCidade("todas");
    setAppliedStatus("todos");
    setOrigem("todas");
    setAppliedOrigem("todas");
    setUnidadeId("todas");
    setAppliedUnidadeId("todas");
    setSituacaoCobranca("todas");
    setAppliedSituacaoCobranca("todas");
    setSituacaoInadimplencia("todas");
    setAppliedSituacaoInadimplencia("todas");
    setCodigoRe("todos");
    setAppliedCodigoRe("todos");
    setPage(1);
  }

  function openCreate() {
    setEditingId(null);
    setForm(formularioVazio);
    setBaseline(formularioVazio);
    setErrors({});
    setStep(0);
    setSheetOpen(true);
  }

  function openCreateParaUnidade(condominioId: number, unidadeId: number) {
    const inicial: FormDebitoState = {
      ...formularioVazio,
      condominioId: String(condominioId),
      unidadeId: String(unidadeId),
    };
    setEditingId(null);
    setForm(inicial);
    setBaseline(inicial);
    setErrors({});
    setStep(0);
    setSheetOpen(true);
  }

  async function openEdit(item: Debito) {
    setCarregandoEdicao(true);
    setSheetOpen(true);
    setEditingId(item.id);
    setErrors({});
    setStep(0);
    const formularioInicial = debitoParaFormulario(item);
    setForm(formularioInicial);
    setBaseline(formularioInicial);
    try {
      await sincronizarCadastrosRelacionados();
      const response = await fetch(`/api/debitos/${item.id}`, { credentials: "same-origin" });
      const body = (await response.json()) as { debito?: Debito; error?: string };
      const debito =
        response.ok && body.debito
          ? body.debito
          : (cadastros.debitos.find((registro) => registro.id === item.id) ?? item);
      if (!response.ok && !body.debito) {
        toast({
          variant: "error",
          title: "Não foi possível carregar o débito",
          description: body.error ?? "Exibindo os dados disponíveis na listagem.",
        });
      }
      const formularioAtualizado = debitoParaFormulario(debito);
      setForm(formularioAtualizado);
      setBaseline(formularioAtualizado);
    } catch {
      const formularioFallback = debitoParaFormulario(item);
      setForm(formularioFallback);
      setBaseline(formularioFallback);
      toast({
        variant: "error",
        title: "Erro ao carregar",
        description: "Exibindo os dados disponíveis na listagem.",
      });
    } finally {
      setCarregandoEdicao(false);
    }
  }

  function formularioSujo() {
    return (Object.keys(formularioVazio) as Array<keyof FormDebitoState>).some(
      (key) => form[key] !== baseline[key],
    );
  }

  function closeSheet() {
    if (formularioSujo()) {
      setReopenSheetAfterLeaveDismiss(true);
      setSheetOpen(false);
      setLeaveConfirmOpen(true);
      return;
    }
    setSheetOpen(false);
    setStep(0);
  }

  function handleLeaveConfirmOpenChange(open: boolean) {
    setLeaveConfirmOpen(open);
    if (!open && reopenSheetAfterLeaveDismiss) {
      setReopenSheetAfterLeaveDismiss(false);
      setSheetOpen(true);
    }
  }

  function confirmLeave() {
    setReopenSheetAfterLeaveDismiss(false);
    setLeaveConfirmOpen(false);
    setStep(0);
    setSheetOpen(false);
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    const response = await fetch(`/api/debitos/${deleteTarget.id}`, {
      method: "DELETE",
      credentials: "same-origin",
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      toast({ variant: "error", title: body.error ?? "Não foi possível excluir o débito." });
      return;
    }
    if (editingId === deleteTarget.id) {
      setSheetOpen(false);
      setLeaveConfirmOpen(false);
    }
    toast({ variant: "success", title: "Débito excluído" });
    setDeleteTarget(null);
  }

  async function confirmarQuitacaoUnidade(item: Debito, forcar = false) {
    const response = await fetch(`/api/debitos/unidade/${item.unidadeId}/confirmar-quitacao`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ forcar }),
    });
    const body = (await response.json().catch(() => ({}))) as {
      error?: string;
      unidade?: { id: number; situacao: string };
    };
    if (response.status === 409 && !forcar) {
      const aceitar = window.confirm(
        `${body.error ?? "Há débitos em aberto."}\n\nConfirmar quitação da unidade mesmo assim? Atendimentos anteriores serão mantidos.`,
      );
      if (aceitar) void confirmarQuitacaoUnidade(item, true);
      return;
    }
    if (!response.ok) {
      toast({ variant: "error", title: body.error ?? "Não foi possível confirmar a quitação." });
      return;
    }
    if (body.unidade) {
      const atual = cadastros.unidades.find((u) => u.id === body.unidade!.id);
      if (atual) void refetch()
    }
    toast({ variant: "success", title: "Unidade marcada como quitada" });
    await recarregarDebitosDoServidor(item.condominioId);
  }

  function abrirDialogPrescricao(item: Debito) {
    setPrescricaoErro("");
    setPrescricaoJustificativa(item.justificativaPrescricao?.trim() ?? "");
    setPrescricaoTarget(item);
  }

  function fecharDialogPrescricao() {
    if (prescricaoSalvando) return;
    setPrescricaoTarget(null);
    setPrescricaoJustificativa("");
    setPrescricaoErro("");
  }

  async function confirmarMarcarPrescrita() {
    if (!prescricaoTarget) return;
    const justificativa = prescricaoJustificativa.trim();
    if (justificativa.length < 10) {
      setPrescricaoErro("Informe a justificativa com pelo menos 10 caracteres.");
      return;
    }
    setPrescricaoSalvando(true);
    setPrescricaoErro("");
    const response = await fetch(`/api/debitos/${prescricaoTarget.id}`, {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        corpoAtualizacaoDebito(prescricaoTarget, {
          situacaoInadimplencia: SITUACAO_INADIMPLENCIA_PRESCRITA,
          justificativaPrescricao: justificativa,
        }),
      ),
    });
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    setPrescricaoSalvando(false);
    if (!response.ok) {
      toast({ variant: "error", title: body.error ?? "Não foi possível classificar a inadimplência." });
      return;
    }
    toast({ variant: "success", title: "Inadimplência marcada como prescrita" });
    fecharDialogPrescricao();
    await recarregarDebitosDoServidor(prescricaoTarget.condominioId);
  }

  async function confirmarRemoverPrescricao() {
    if (!removerPrescricaoTarget) return;
    const response = await fetch(`/api/debitos/${removerPrescricaoTarget.id}`, {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        corpoAtualizacaoDebito(removerPrescricaoTarget, {
          situacaoInadimplencia: SITUACAO_INADIMPLENCIA_ATIVA,
          justificativaPrescricao: "",
        }),
      ),
    });
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) {
      toast({ variant: "error", title: body.error ?? "Não foi possível remover a prescrição." });
      return;
    }
    toast({ variant: "success", title: "Prescrição removida; inadimplência ativa novamente" });
    setRemoverPrescricaoTarget(null);
    await recarregarDebitosDoServidor(removerPrescricaoTarget.condominioId);
  }

  function iniciarAtendimento(item: Debito) {
    const params = new URLSearchParams({
      novo: "1",
      condominio: String(item.condominioId),
      unidade: String(item.unidadeId),
    });
    router.push(`/atendimentos?${params.toString()}`);
  }

  function acoes(item: Debito): TableAction[] {
    const lista: TableAction[] = [];
    if (pode("atendimentos", "criar")) {
      lista.push({
        label: "Iniciar atendimento",
        icon: ClipboardList,
        escopo: "unidade",
        onSelect: () => iniciarAtendimento(item),
      });
      lista.push({
        label: "Agendar atendimento",
        icon: CalendarClock,
        escopo: "unidade",
        onSelect: () =>
          abrirAgendar({
            unidadeId: item.unidadeId,
            condominioId: item.condominioId,
            tituloUnidade: nomeUnidade(item.unidadeId, cadastros),
          }),
      });
    }
    if (pode("debitos", "criar")) {
      lista.push({
        label: "Adicionar débitos",
        icon: Plus,
        escopo: "unidade",
        onSelect: () => openCreateParaUnidade(item.condominioId, item.unidadeId),
      });
    }
    if (pode("debitos", "editar")) lista.push({ label: "Editar", icon: Pencil, onSelect: () => openEdit(item) });
    if (pode("debitos", "editar") && debitoEmAberto(item) && !debitoPrescrito(item)) {
      lista.push({
        label: "Marcar como prescrita",
        icon: Scale,
        onSelect: () => abrirDialogPrescricao(item),
      });
    }
    if (pode("debitos", "editar") && debitoPrescrito(item)) {
      lista.push({
        label: "Remover prescrição",
        icon: Scale,
        onSelect: () => setRemoverPrescricaoTarget(item),
      });
    }
    if (pode("debitos", "editar") || pode("unidades", "editar")) {
      const unidade = cadastros.unidades.find((u) => u.id === item.unidadeId);
      if (unidade && unidade.situacao !== "Quitada") {
        lista.push({
          label: "Confirmar unidade quitada",
          icon: CheckCircle2,
          escopo: "unidade",
          onSelect: () => void confirmarQuitacaoUnidade(item),
        });
      }
    }
    if (pode("debitos", "excluir"))
      lista.push({ label: "Excluir", icon: Trash2, destructive: true, onSelect: () => setDeleteTarget(item) });
    return lista;
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const referencia = form.referencia.trim();
    const nextErrors: Partial<Record<ErroCampo, string>> = {};
    if (!form.condominioId) nextErrors.condominioId = "Selecione o condomínio.";
    if (!form.unidadeId) nextErrors.unidadeId = "Selecione a unidade.";
    else if (
      !cadastros.unidades.some(
        (item) => item.id === Number(form.unidadeId) && item.condominioId === Number(form.condominioId),
      )
    ) {
      nextErrors.unidadeId = "A unidade não pertence ao condomínio selecionado.";
    }
    if (!referencia) nextErrors.referencia = "Informe a referência. Ex.: 09/2026.";
    if (!form.dataVencimento) nextErrors.dataVencimento = "Informe o vencimento.";
    if (!form.status) nextErrors.status = "Selecione a situação.";
    if (
      form.situacaoInadimplencia === SITUACAO_INADIMPLENCIA_PRESCRITA &&
      form.justificativaPrescricao.trim().length < 10
    ) {
      nextErrors.justificativaPrescricao = "Informe a justificativa com pelo menos 10 caracteres.";
    }
    if (!situacoesInadimplencia.includes(form.situacaoInadimplencia as (typeof situacoesInadimplencia)[number])) {
      nextErrors.situacaoInadimplencia = "Selecione a situação da inadimplência.";
    }

    const quitado = form.status === "Pago";
    if (step === etapas.length - 1 && quitado) {
      if (!form.dataPagamento.trim()) nextErrors.dataPagamento = "Informe a data do pagamento.";
      if (!form.valorPago.trim()) nextErrors.valorPago = "Informe o valor pago.";
    }

    const camposValor = ["valor", "valorOriginal", "multa", "juros", "correcao", "honorarios", "valorAtualizado", "valorPago"] as const;
    for (const campo of camposValor) {
      const raw = form[campo].trim();
      if (raw && !mascaraMoedaParaApi(raw)) nextErrors[campo] = "Informe um valor com até duas casas.";
    }

    const daEtapa: Partial<Record<ErroCampo, string>> = {};
    if (step === 0) {
      if (nextErrors.condominioId) daEtapa.condominioId = nextErrors.condominioId;
      if (nextErrors.unidadeId) daEtapa.unidadeId = nextErrors.unidadeId;
      if (nextErrors.referencia) daEtapa.referencia = nextErrors.referencia;
    } else if (step === 1) {
      if (nextErrors.dataVencimento) daEtapa.dataVencimento = nextErrors.dataVencimento;
      if (nextErrors.status) daEtapa.status = nextErrors.status;
      if (nextErrors.valor) daEtapa.valor = nextErrors.valor;
      if (nextErrors.valorOriginal) daEtapa.valorOriginal = nextErrors.valorOriginal;
      if (nextErrors.multa) daEtapa.multa = nextErrors.multa;
      if (nextErrors.juros) daEtapa.juros = nextErrors.juros;
      if (nextErrors.correcao) daEtapa.correcao = nextErrors.correcao;
      if (nextErrors.honorarios) daEtapa.honorarios = nextErrors.honorarios;
      if (nextErrors.valorAtualizado) daEtapa.valorAtualizado = nextErrors.valorAtualizado;
    }

    if (step < etapas.length - 1) {
      setErrors(daEtapa);
      if (Object.keys(daEtapa).length > 0) return;
      setStep(step + 1);
      return;
    }

    setErrors(nextErrors);
    if (nextErrors.condominioId || nextErrors.unidadeId || nextErrors.referencia) {
      setStep(0);
      return;
    }
    if (
      nextErrors.dataVencimento ||
      nextErrors.status ||
      nextErrors.valor ||
      nextErrors.valorOriginal ||
      nextErrors.multa ||
      nextErrors.juros ||
      nextErrors.correcao ||
      nextErrors.honorarios ||
      nextErrors.valorAtualizado
    ) {
      setStep(1);
      return;
    }
    if (nextErrors.dataPagamento || nextErrors.valorPago) {
      setStep(2);
      return;
    }
    if (Object.keys(nextErrors).length > 0) return;

    await sincronizarCadastrosRelacionados();

    const canonMoeda = (value: string) => {
      const trimmed = value.trim();
      return trimmed ? mascaraMoedaParaApi(trimmed) : "";
    };
    const saved = {
      condominioId: Number(form.condominioId),
      unidadeId: Number(form.unidadeId),
      referencia,
      descricao: form.descricao.trim(),
      dataVencimento: form.dataVencimento,
      valor: canonMoeda(form.valor),
      valorOriginal: canonMoeda(form.valorOriginal),
      multa: canonMoeda(form.multa),
      juros: canonMoeda(form.juros),
      correcao: canonMoeda(form.correcao),
      honorarios: canonMoeda(form.honorarios),
      valorAtualizado: canonMoeda(form.valorAtualizado),
      status: form.status,
      dataPagamento: quitado ? form.dataPagamento : "",
      valorPago: quitado ? canonMoeda(form.valorPago) : "",
      origem: form.origem,
      identificadorExterno: form.identificadorExterno.trim(),
      situacaoInadimplencia: form.situacaoInadimplencia,
      justificativaPrescricao: form.justificativaPrescricao.trim(),
    };

    const url = editingId === null ? "/api/debitos" : `/api/debitos/${editingId}`;
    const method = editingId === null ? "POST" : "PATCH";
    const response = await fetch(url, {
      method,
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(saved),
    });
    const body = (await response.json().catch(() => ({}))) as { debito?: Debito; error?: string };
    if (!response.ok) {
      toast({ variant: "error", title: body.error ?? "Não foi possível salvar o débito." });
      return;
    }
    if (body.debito) await recarregarDebitosDoServidor(body.debito.condominioId ?? saved.condominioId);
    toast({ variant: "success", title: editingId === null ? "Débito cadastrado" : "Débito atualizado" });
    setSheetOpen(false);
  }

  const unidadesDoCondominio = useMemo(() => {
    const lista = unidadesVisiveis.filter((item) => String(item.condominioId) === form.condominioId);
    if (!form.unidadeId) return lista;
    if (lista.some((item) => String(item.id) === form.unidadeId)) return lista;
    const vinculada = unidadesVisiveis.find((item) => String(item.id) === form.unidadeId);
    if (vinculada) return [...lista, vinculada];
    return lista;
  }, [form.condominioId, form.unidadeId, unidadesVisiveis]);

  const emptyState = (
    <EmptyState
      icon={<Icon icon={Receipt} size="lg" />}
      title={debitos.length === 0 ? "Nenhum débito cadastrado" : "Nenhum débito encontrado"}
      description={
        debitos.length === 0
          ? "Cadastre os encargos das unidades ou importe o relatório da administradora."
          : debitosFiltrados.length === 0
            ? "Ajuste a busca ou os filtros."
            : recorteSituacao === "historico" && appliedUnidadeId === "todas"
              ? `Não há registros no histórico no recorte atual. Selecione uma unidade nos filtros para ver períodos e a linha do tempo completa.`
              : `Não há registros em ${ROTULOS_RECORTE_LISTAGEM[recorteSituacao].toLocaleLowerCase("pt-BR")} no recorte atual.`
      }
      action={
        pode("debitos", "criar") ? (
          <Button size="sm" onClick={openCreate}>
            <Icon icon={Plus} size="sm" />
            Nova inadimplência
          </Button>
        ) : undefined
      }
    />
  );

  function rotuloFonteValores(item: Debito) {
    if (item.fonteValores === "manual") return "Correção manual";
    return item.origem ? `Origem: ${item.origem}` : "Valores da origem";
  }

  function metricasPrazoDebito(item: Debito) {
    if (!item.dataVencimento || item.dataVencimento > appliedDataBase) return null;
    return computeDelinquencyTrackingForDebt(item.condominioId, item.dataVencimento, appliedDataBase, cadastros);
  }

  function linhasExportacao() {
    if (usarRelatorioFinanceiroEmAberto) {
      return visibleComRe.map((item) => {
        const unidade = cadastros.unidades.find((u) => u.id === item.unidadeId);
        const partes = componentesComposicaoDebito(item);
        return [
          nomeCondominio(item.condominioId, cadastros),
          unidade?.identificacao ?? nomeUnidade(item.unidadeId, cadastros),
          vencimentoComposicaoDebito(item),
          competenciaComposicaoDebito(item),
          codigoComposicaoDebito(item),
          item.descricao?.trim() || "—",
          formatarMoeda(String(partes.valor)),
          formatarMoeda(String(partes.juros)),
          formatarMoeda(String(partes.multa)),
          formatarMoeda(String(partes.atualiz)),
          formatarMoeda(String(partes.honor)),
          formatarMoeda(String(partes.total)),
          item.status,
        ];
      });
    }
    return visibleComRe.map((item) =>
      formatoLinhaExportacaoRecorte(
        recorteSituacao,
        item,
        cadastros,
        appliedDataBase,
        negociacaoFinanceiraDoDebito(item),
      ),
    );
  }

  function abrirImportacao() {
    importacaoWizardRef.current?.abrir("debitos");
  }

  function aoExportar(formato: TableExportFormat) {
    if (visibleComRe.length === 0) {
      toast({
        variant: "info",
        title: "Nada para exportar",
        description: "Ajuste os filtros ou cadastre débitos no escopo.",
      });
      return;
    }
    const colunas = usarRelatorioFinanceiroEmAberto
      ? [
          "Condomínio",
          "Unidade",
          ...COLUNAS_ANEXO_COMPOSICAO_DEBITOS,
          "Situação",
        ]
      : colunasExportacaoRecorte(recorteSituacao);
    const linhas = linhasExportacao();
    const arquivoBase = `inadimplencia-${appliedDataBase}`;
    if (formato === "csv") {
      exportarCsv(`${arquivoBase}.csv`, colunas, linhas);
      toast({ variant: "success", title: "CSV baixado" });
      return;
    }
    if (formato === "xls") {
      exportarExcel(`${arquivoBase}.xls`, colunas, linhas);
      toast({ variant: "success", title: "Planilha baixada" });
      return;
    }
    const abriu = exportarPdf("Inadimplência", `${arquivoBase}.html`, [
      { titulo: "Registros (filtros aplicados)", colunas, linhas },
    ]);
    if (abriu) {
      toast({ variant: "success", title: "PDF", description: "Use imprimir ou salvar como PDF no navegador." });
    } else {
      toast({ variant: "error", title: "Não foi possível abrir a visualização para impressão." });
    }
  }

  const salvarEdicoesInlineRelatorio = useCallback(
    async (alteracoes: AlteracaoInlineRelatorioDebito[]) => {
      try {
        for (const { debitoId, debito } of alteracoes) {
          const body = corpoAtualizacaoDebito(debito);
          const response = await fetch(`/api/debitos/${debitoId}`, {
            method: "PATCH",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          });
          if (!response.ok) {
            toast({ variant: "error", title: "Não foi possível salvar." });
            return false;
          }
        }
        const ids = [...new Set(alteracoes.map((item) => item.debito.condominioId))];
        for (const id of ids) {
          await recarregarDebitosDoServidor(id);
        }
        toast({ variant: "success", title: "Salvo com sucesso." });
        return true;
      } catch {
        toast({ variant: "error", title: "Não foi possível salvar." });
        return false;
      }
    },
    [toast],
  );

  const excluirDebitoInlineRelatorio = useCallback(
    async (item: Debito) => {
      try {
        const response = await fetch(`/api/debitos/${item.id}`, {
          method: "DELETE",
          credentials: "same-origin",
        });
        if (!response.ok) {
          toast({ variant: "error", title: "Não foi possível excluir." });
          return false;
        }
        if (editingId === item.id) {
          setSheetOpen(false);
          setLeaveConfirmOpen(false);
        }
        await recarregarDebitosDoServidor(item.condominioId);
        toast({ variant: "success", title: "Excluído com sucesso." });
        return true;
      } catch {
        toast({ variant: "error", title: "Não foi possível excluir." });
        return false;
      }
    },
    [editingId, toast],
  );

  const edicaoInlineRelatorio = useMemo(
    () =>
      podeEditarDebitos && usarRelatorioCondominio
        ? {
            debitos: visibleComRe,
            onSalvar: salvarEdicoesInlineRelatorio,
          }
        : undefined,
    [podeEditarDebitos, salvarEdicoesInlineRelatorio, usarRelatorioCondominio, visibleComRe],
  );

  const excluirDebitoRelatorio = useMemo(
    () =>
      podeExcluirDebitos && usarRelatorioCondominio
        ? { onExcluir: excluirDebitoInlineRelatorio }
        : undefined,
    [podeExcluirDebitos, excluirDebitoInlineRelatorio, usarRelatorioCondominio],
  );

  const desktopTableCondominio = (
    <InadimplenciaPorCondominioLista
      condominios={gruposCondominioPagina}
      emptyState={emptyState}
      acoes={acoes}
      dataBase={appliedDataBase}
      variante="desktop"
      descricaoPrazoCondominio={descricaoPrazoCondominio}
      edicaoInline={edicaoInlineRelatorio}
      excluirDebito={excluirDebitoRelatorio}
    />
  );

  const mobileTableCondominio = (
    <InadimplenciaPorCondominioLista
      condominios={gruposCondominioPagina}
      emptyState={emptyState}
      acoes={acoes}
      dataBase={appliedDataBase}
      variante="mobile"
      descricaoPrazoCondominio={descricaoPrazoCondominio}
      edicaoInline={edicaoInlineRelatorio}
      excluirDebito={excluirDebitoRelatorio}
    />
  );

  return (
    <WorkspaceShell>
      <PageHeader
        icon={Wallet}
        title="Inadimplência"
        description="Débitos em aberto na data-base, com valor original, valor atualizado e o corte entre a fase amigável e o jurídico."
        actions={
          pode("debitos", "criar") ? (
            <Button size="md" onClick={openCreate}>
              <Icon icon={Plus} size="sm" />
              Nova inadimplência
            </Button>
          ) : undefined
        }
      />
      {!paginaCarregando && condominioFiltrado ? (
        <div className="px-md min-[768px]:px-8">
          <div className="mt-sm">
            <ValorEmitidoCampo
              condominio={condominioFiltrado}
              yearMonth={yearMonthFromIso(dataBase || appliedDataBase) ?? yearMonthDataBase}
              disabled={!pode("condominios", "editar")}
              onSave={async (issuedAmount) => {
                const yearMonth = yearMonthFromIso(dataBase || appliedDataBase) ?? yearMonthDataBase;
                const response = await fetch(`/api/condominios/${condominioFiltrado.id}`, {
                  method: "PATCH",
                  credentials: "same-origin",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ yearMonth, issuedAmount }),
                });
                const body = (await response.json()) as { error?: string };
                if (!response.ok) {
                  toast({
                    variant: "error",
                    title: "Não foi possível gravar o valor emitido",
                    description: body.error ?? "Tente novamente.",
                  });
                  return;
                }
                await refetch();
              }}
            />
          </div>
        </div>
      ) : null}
      <PageContent>
        {paginaCarregando ? (
          <SkeletonListPage metrics={4} rows={8} cols={6} label="Carregando inadimplência" />
        ) : (
        <>
        <section aria-label="Indicadores de inadimplência">
          <div className="grid grid-cols-1 gap-sm min-[480px]:grid-cols-2 min-[768px]:hidden">
            <KpiMobileCard rotulo="Valor original" valor={moeda(totalOriginal)} icon={Receipt} destaque />
            <KpiMobileCard rotulo="Valor atualizado" valor={moeda(totalAtualizado)} icon={Wallet} />
            <KpiMobileCard rotulo={rotuloDentroPrazo} valor={moeda(ateLimite)} icon={Clock} />
            <KpiMobileCard rotulo={rotuloAcimaPrazo} valor={moeda(acimaLimite)} icon={Scale} />
          </div>
          <div className="hidden grid-cols-1 gap-md min-[768px]:grid min-[768px]:grid-cols-2 min-[1024px]:grid-cols-4">
            <CardMetric
              accent="brass"
              iconClassName="bg-gold-subtle text-brass"
              icon={<Icon icon={Receipt} size="md" className="text-brass" />}
              rotulo="Valor original"
              valor={moeda(totalOriginal)}
            />
            <CardMetric
              accent="primary"
              iconClassName="bg-primary-fixed/50 text-primary-container"
              icon={<Icon icon={Wallet} size="md" className="text-primary-container" />}
              rotulo="Valor atualizado"
              valor={moeda(totalAtualizado)}
            />
            <CardMetric
              accent="tertiary"
              iconClassName="bg-tertiary-fixed/40 text-tertiary-container"
              icon={<Icon icon={Clock} size="md" className="text-tertiary-container" />}
              rotulo={rotuloDentroPrazo}
              valor={moeda(ateLimite)}
            />
            <CardMetric
              accent="critical"
              iconClassName="bg-error-container text-status-critical"
              icon={<Icon icon={Scale} size="md" className="text-status-critical" />}
              rotulo={rotuloAcimaPrazo}
              valor={moeda(acimaLimite)}
            />
          </div>
        </section>

        <FiltrosSection>
          <FilterBar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Buscar débito, unidade, condomínio..."
            onApply={handleApply}
            onClear={handleClear}
            defaultMobile="grid"
            fields={[
            {
              id: "periodo",
              label: "Período",
              type: "period",
              value: periodo,
              onChange: setPeriodo,
            },
            {
              id: "condominio",
              label: "Condomínio",
              value: condominioId,
              onChange: (nextCondo) => {
                setCondominioId(nextCondo);
                if (
                  nextCondo !== "todos" &&
                  unidadeId !== "todas" &&
                  !cadastros.unidades.some(
                    (item) => String(item.id) === unidadeId && String(item.condominioId) === nextCondo,
                  )
                ) {
                  setUnidadeId("todas");
                }
              },
              options: [
                { value: "todos", label: "Todos" },
                ...condominiosOrdenados.map((item) => ({ value: String(item.id), label: item.nome })),
              ],
            },
            {
              id: "unidade",
              label: "Unidade",
              value: unidadeId,
              onChange: setUnidadeId,
              options: [{ value: "todas", label: "Todas" }, ...unidadesFiltroOpcoes],
            },
            {
              id: "cidade",
              label: "Cidade",
              value: cidade,
              onChange: setCidade,
              options: [
                { value: "todas", label: "Todas" },
                ...cidades.map((item) => ({ value: item, label: item })),
              ],
            },
            {
              id: "situacao",
              label: "Situação do débito",
              value: status,
              onChange: setStatus,
              options: [
                { value: "todos", label: "Todas" },
                ...statusDebito.map((item) => ({ value: item, label: item })),
              ],
            },
            {
              id: "situacao-cobranca",
              label: "Situação de cobrança",
              value: situacaoCobranca,
              onChange: setSituacaoCobranca,
              options: [
                { value: "todas", label: "Todas" },
                ...situacoesUnidade.map((item) => ({ value: item, label: item })),
              ],
            },
            {
              id: "situacao-inadimplencia",
              label: "Situação da inadimplência",
              value: situacaoInadimplencia,
              onChange: setSituacaoInadimplencia,
              options: [
                { value: "todas", label: "Todas" },
                ...situacoesInadimplencia.map((item) => ({ value: item, label: item })),
              ],
            },
            {
              id: "origem",
              label: "Origem dos dados",
              value: origem,
              onChange: setOrigem,
              options: [
                { value: "todas", label: "Todas" },
                ...origensDebito.map((item) => ({ value: item, label: item })),
              ],
            },
            ...(recorteSituacao === "em_aberto" || recorteSituacao === "em_negociacao"
              ? [
                  {
                    id: "responsavel-re",
                    label: "Responsável (RE)",
                    value: codigoRe,
                    onChange: setCodigoRe,
                    options: [
                      { value: "todos", label: "Todos" },
                      ...reOpcoes.map((item) => ({ value: item, label: item })),
                    ],
                  },
                ]
              : []),
            ]}
          />
        </FiltrosSection>

        <InadimplenciaPainelGraficos
          key={chaveGraficos}
          chaveGraficos={chaveGraficos}
          vazioGrafico={vazioGrafico}
          resumo={resumoPainelUnidade}
          subtituloEvolucao={subtituloUnidadesGrafico}
        />

        <section className="flex flex-col gap-md">
          <div className="flex flex-col gap-sm border-b border-border-subtle min-[768px]:flex-row min-[768px]:items-end min-[768px]:justify-end">
            <TableDataBar
              className="w-full shrink-0 justify-end pb-sm min-[768px]:w-auto"
              onExport={aoExportar}
              onImport={abrirImportacao}
              showImport={podeImportar}
            />
          </div>
          <InadimplenciaRecorteSituacaoTabs
            value={recorteSituacao}
            onValueChange={(next) => {
              setRecorteSituacao(next);
              if (next !== "em_aberto" && next !== "em_negociacao") {
                setCodigoRe("todos");
                setAppliedCodigoRe("todos");
              }
              setPage(1);
            }}
          />

          {recorteSituacao === "historico" && appliedUnidadeId === "todas" ? (
            <p className="rounded-lg border border-border-subtle bg-surface-subtle px-md py-sm text-body-sm text-on-surface-variant">
              Selecione uma <strong>unidade</strong> nos filtros e clique em Aplicar para carregar períodos de
              inadimplência e a linha do tempo completa. A tabela abaixo lista todos os registros do recorte histórico.
            </p>
          ) : null}

          {unidadeHistoricoPainel ? (
            <InadimplenciaHistoricoPainel
              unidadeId={unidadeHistoricoPainel}
              tituloUnidade={nomeUnidade(unidadeHistoricoPainel, cadastros)}
            />
          ) : null}

          <div className="flex flex-col gap-md">
            {debitosRecorteCarregados < condominiosListagem.length ? (
              <p className="text-body-sm text-on-surface-variant tabular-nums">
                Carregando condomínios {debitosRecorteCarregados} de {condominiosListagem.length}…
              </p>
            ) : null}
            {!condominioPaginaCarregado ? (
              <SkeletonTable rows={6} cols={6} label="Carregando condomínio" />
            ) : usarRelatorioCondominio ? (
              <ResponsiveTable
                desktop={desktopTableCondominio}
                mobile={mobileTableCondominio}
                onExport={aoExportar}
                onImport={abrirImportacao}
                showImport={podeImportar}
                showExport={false}
              />
            ) : usarRecortePorCondominio ? (
              <>
                <div className="hidden min-[768px]:block">
                  <InadimplenciaRecortePorCondominioLista
                    recorte={recorteSituacao}
                    condominios={gruposCondominioPagina}
                    cadastros={cadastros}
                    dataBase={appliedDataBase}
                    negociacaoPorDebito={negociacaoPorDebito}
                    emptyState={emptyState}
                    acoes={acoes}
                    variante="desktop"
                    onAbrirHistoricoUnidade={
                      recorteSituacao === "historico" ? (id) => setHistoricoUnidadeId(id) : undefined
                    }
                  />
                </div>
                <div className="min-[768px]:hidden">
                  <InadimplenciaRecortePorCondominioLista
                    recorte={recorteSituacao}
                    condominios={gruposCondominioPagina}
                    cadastros={cadastros}
                    dataBase={appliedDataBase}
                    negociacaoPorDebito={negociacaoPorDebito}
                    emptyState={emptyState}
                    acoes={acoes}
                    variante="mobile"
                    onAbrirHistoricoUnidade={
                      recorteSituacao === "historico" ? (id) => setHistoricoUnidadeId(id) : undefined
                    }
                  />
                </div>
              </>
            ) : (
              <>
                <InadimplenciaRecorteListagem
                  recorte={recorteSituacao}
                  itens={itensRecorteListagem}
                  pageRows={pageRows}
                  cadastros={cadastros}
                  dataBase={appliedDataBase}
                  negociacaoPorDebito={negociacaoPorDebito}
                  emptyState={emptyState}
                  acoes={acoes}
                  currentPage={currentPage}
                  total={itensRecorteListagem.length}
                  pageSize={PAGE_SIZE}
                  onAbrirHistoricoUnidade={
                    recorteSituacao === "historico" ? (id) => setHistoricoUnidadeId(id) : undefined
                  }
                />
              </>
            )}
            {condominiosListagem.length > 0 ? (
              <Pagination
                page={currentPage}
                total={condominiosListagem.length}
                pageCount={pageCount}
                onPageChange={setPage}
                itemLabel={condominiosListagem.length === 1 ? "condomínio" : "condomínios"}
                summaryMode="total"
              />
            ) : null}
          </div>
        </section>
        </>
        )}
      </PageContent>

      <Sheet
        open={sheetOpen}
        onOpenChange={(open) => {
          if (open) setSheetOpen(true);
          else closeSheet();
        }}
      >
        <SheetContent aria-labelledby={`${formId}-title`} aria-describedby={`${formId}-desc`}>
          <SheetForm noValidate onSubmit={handleSave}>
            <SheetHeader>
              <SheetHeaderLead>
                <SheetHeaderIcon>
                  <Icon icon={Receipt} size="md" />
                </SheetHeaderIcon>
                <SheetHeaderText>
                  <SheetTitle id={`${formId}-title`}>{editingId === null ? "Novo débito" : "Editar débito"}</SheetTitle>
                  <SheetDescription id={`${formId}-desc`}>
                    Encargo da unidade, com valor original e valor atualizado.
                  </SheetDescription>
                </SheetHeaderText>
              </SheetHeaderLead>
              <SheetClose />
            </SheetHeader>
            <SheetBody>
              <FormSteps steps={etapas} current={step} />
              {step === 0 ? (
                <>
                  <FormField label="Condomínio" htmlFor={`${formId}-condominio`} required error={errors.condominioId}>
                    <Select
                      id={`${formId}-condominio`}
                      icon={Building2}
                      value={form.condominioId}
                      invalid={Boolean(errors.condominioId)}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, condominioId: event.target.value, unidadeId: "" }))
                      }
                    >
                      <option value="">Selecione</option>
                      {condominiosVisiveis.map((item) => (
                        <option key={item.id} value={String(item.id)}>
                          {item.nome}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                  <FormField label="Unidade" htmlFor={`${formId}-unidade`} required error={errors.unidadeId}>
                    <Select
                      id={`${formId}-unidade`}
                      icon={DoorOpen}
                      value={form.unidadeId}
                      invalid={Boolean(errors.unidadeId)}
                      onChange={(event) => setForm((current) => ({ ...current, unidadeId: event.target.value }))}
                    >
                      <option value="">Selecione</option>
                      {unidadesDoCondominio.map((item) => (
                        <option key={item.id} value={String(item.id)}>
                          {rotuloUnidadeForm(item)}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                  <div className={gradeFormularioDupla}>
                    <FormField label="Referência" htmlFor={`${formId}-referencia`} required error={errors.referencia}>
                      <Input
                        id={`${formId}-referencia`}
                        icon={Hash}
                        inputMode="numeric"
                        placeholder="MM/AAAA"
                        value={form.referencia}
                        invalid={Boolean(errors.referencia)}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            referencia: aplicarMascaraReferenciaMesAno(event.target.value),
                          }))
                        }
                      />
                    </FormField>
                    <FormField label="Descrição" htmlFor={`${formId}-descricao`}>
                      <Input
                        id={`${formId}-descricao`}
                        icon={FileText}
                        value={form.descricao}
                        onChange={(event) => setForm((current) => ({ ...current, descricao: event.target.value }))}
                      />
                    </FormField>
                  </div>
                  <div className={gradeFormularioDupla}>
                    <FormField label="Origem" htmlFor={`${formId}-origem`}>
                      <Select
                        id={`${formId}-origem`}
                        icon={Layers}
                        value={form.origem}
                        onChange={(event) => setForm((current) => ({ ...current, origem: event.target.value }))}
                      >
                        <option value="">Selecione</option>
                        {origensDebito.map((item) => (
                          <option key={item} value={item}>
                            {item}
                          </option>
                        ))}
                      </Select>
                    </FormField>
                    <FormField label="Identificador externo" htmlFor={`${formId}-externo`}>
                      <Input
                        id={`${formId}-externo`}
                        icon={Link2}
                        value={form.identificadorExterno}
                        onChange={(event) =>
                          setForm((current) => ({ ...current, identificadorExterno: event.target.value }))
                        }
                      />
                    </FormField>
                  </div>
                </>
              ) : step === 1 ? (
                <>
                  <div className={gradeFormularioDupla}>
                    <FormField label="Vencimento" htmlFor={`${formId}-vencimento`} required error={errors.dataVencimento}>
                      <DateInput
                        id={`${formId}-vencimento`}
                        value={form.dataVencimento}
                        invalid={Boolean(errors.dataVencimento)}
                        onChange={(dataVencimento) => setForm((current) => ({ ...current, dataVencimento }))}
                      />
                    </FormField>
                    <FormField label="Situação" htmlFor={`${formId}-status`} required error={errors.status}>
                      <Select
                        id={`${formId}-status`}
                        icon={Flag}
                        value={form.status}
                        invalid={Boolean(errors.status)}
                        onChange={(event) => {
                          const status = event.target.value;
                          setForm((current) => ({
                            ...current,
                            status,
                            ...(status !== "Pago" ? { dataPagamento: "", valorPago: "" } : {}),
                          }));
                        }}
                      >
                        <option value="">Selecione</option>
                        {statusDebito.map((item) => (
                          <option key={item} value={item}>
                            {item}
                          </option>
                        ))}
                      </Select>
                    </FormField>
                  </div>
                  {form.condominioId && form.dataVencimento ? (() => {
                    const metricas = computeDelinquencyTrackingForDebt(
                      Number(form.condominioId),
                      form.dataVencimento,
                      appliedDataBase,
                      cadastros,
                    );
                    return (
                      <div className="rounded-lg border border-border-subtle bg-surface-subtle p-md text-body-sm text-on-surface">
                        <p className="font-semibold text-on-surface">Acompanhamento do prazo</p>
                        <p className="mt-xs text-on-surface-variant">
                          Prazo do condomínio: {metricas.trackingDays} dias
                          {metricas.usesDefaultTrackingDays ? " (padrão do sistema)" : ""}
                        </p>
                        <p className="tabular-nums">
                          {metricas.elapsedDays} dias transcorridos · {metricas.remainingDays} dias restantes
                        </p>
                        <div className="mt-sm">
                          <DelinquencyTrackingBadge status={metricas.status} />
                        </div>
                      </div>
                    );
                  })() : null}
                  <FormField
                    label="Situação da inadimplência"
                    htmlFor={`${formId}-situacao-inadimplencia`}
                    required
                    error={errors.situacaoInadimplencia}
                  >
                    <Select
                      id={`${formId}-situacao-inadimplencia`}
                      icon={Scale}
                      value={form.situacaoInadimplencia}
                      invalid={Boolean(errors.situacaoInadimplencia)}
                      disabled={!pode("debitos", "editar")}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          situacaoInadimplencia: event.target.value,
                          ...(event.target.value !== SITUACAO_INADIMPLENCIA_PRESCRITA
                            ? { justificativaPrescricao: "" }
                            : {}),
                        }))
                      }
                    >
                      {situacoesInadimplencia.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                  {form.situacaoInadimplencia === SITUACAO_INADIMPLENCIA_PRESCRITA ? (
                    <FormField
                      label="Justificativa da prescrição"
                      htmlFor={`${formId}-justificativa-prescricao`}
                      required
                      error={errors.justificativaPrescricao}
                    >
                      <Textarea
                        id={`${formId}-justificativa-prescricao`}
                        value={form.justificativaPrescricao}
                        invalid={Boolean(errors.justificativaPrescricao)}
                        disabled={!pode("debitos", "editar")}
                        rows={3}
                        onChange={(event) =>
                          setForm((current) => ({ ...current, justificativaPrescricao: event.target.value }))
                        }
                      />
                    </FormField>
                  ) : null}
                  <div className={gradeFormularioDupla}>
                    <FormField label="Valor" htmlFor={`${formId}-valor`} error={errors.valor}>
                      <Input
                        id={`${formId}-valor`}
                        icon={Wallet}
                        inputMode="numeric"
                        placeholder="0,00"
                        value={form.valor}
                        invalid={Boolean(errors.valor)}
                        onChange={(event) =>
                          setForm((current) => ({ ...current, valor: aplicarMascaraMoedaPtBr(event.target.value) }))
                        }
                      />
                    </FormField>
                    <FormField label="Valor original" htmlFor={`${formId}-original`} error={errors.valorOriginal}>
                      <Input
                        id={`${formId}-original`}
                        icon={Wallet}
                        inputMode="numeric"
                        placeholder="0,00"
                        value={form.valorOriginal}
                        invalid={Boolean(errors.valorOriginal)}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            valorOriginal: aplicarMascaraMoedaPtBr(event.target.value),
                          }))
                        }
                      />
                    </FormField>
                  </div>
                  <div className={gradeFormularioDupla}>
                    <FormField label="Multa" htmlFor={`${formId}-multa`} error={errors.multa}>
                      <Input
                        id={`${formId}-multa`}
                        icon={Percent}
                        inputMode="numeric"
                        placeholder="0,00"
                        value={form.multa}
                        invalid={Boolean(errors.multa)}
                        onChange={(event) =>
                          setForm((current) => ({ ...current, multa: aplicarMascaraMoedaPtBr(event.target.value) }))
                        }
                      />
                    </FormField>
                    <FormField label="Juros" htmlFor={`${formId}-juros`} error={errors.juros}>
                      <Input
                        id={`${formId}-juros`}
                        icon={Percent}
                        inputMode="numeric"
                        placeholder="0,00"
                        value={form.juros}
                        invalid={Boolean(errors.juros)}
                        onChange={(event) =>
                          setForm((current) => ({ ...current, juros: aplicarMascaraMoedaPtBr(event.target.value) }))
                        }
                      />
                    </FormField>
                  </div>
                  <div className={gradeFormularioDupla}>
                    <FormField label="Correção" htmlFor={`${formId}-correcao`} error={errors.correcao}>
                      <Input
                        id={`${formId}-correcao`}
                        icon={Percent}
                        inputMode="numeric"
                        placeholder="0,00"
                        value={form.correcao}
                        invalid={Boolean(errors.correcao)}
                        onChange={(event) =>
                          setForm((current) => ({ ...current, correcao: aplicarMascaraMoedaPtBr(event.target.value) }))
                        }
                      />
                    </FormField>
                    <FormField label="Honorários" htmlFor={`${formId}-honorarios`} error={errors.honorarios}>
                      <Input
                        id={`${formId}-honorarios`}
                        icon={Percent}
                        inputMode="numeric"
                        placeholder="0,00"
                        value={form.honorarios}
                        invalid={Boolean(errors.honorarios)}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            honorarios: aplicarMascaraMoedaPtBr(event.target.value),
                          }))
                        }
                      />
                    </FormField>
                  </div>
                  <div className={gradeFormularioDupla}>
                    <FormField label="Valor atualizado" htmlFor={`${formId}-atualizado`} error={errors.valorAtualizado}>
                      <Input
                        id={`${formId}-atualizado`}
                        icon={Wallet}
                        inputMode="numeric"
                        placeholder="0,00"
                        value={form.valorAtualizado}
                        invalid={Boolean(errors.valorAtualizado)}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            valorAtualizado: aplicarMascaraMoedaPtBr(event.target.value),
                          }))
                        }
                      />
                    </FormField>
                  </div>
                </>
              ) : (
                <>
                  {form.status !== "Pago" ? (
                    <p className="text-body-sm text-on-surface-variant">
                      Com situação diferente de Pago, os dados de pagamento são opcionais.
                    </p>
                  ) : null}
                  <div className={gradeFormularioDupla}>
                    <FormField
                      label="Data do pagamento"
                      htmlFor={`${formId}-pagamento`}
                      required={form.status === "Pago"}
                      error={errors.dataPagamento}
                    >
                      <DateInput
                        id={`${formId}-pagamento`}
                        value={form.dataPagamento}
                        invalid={Boolean(errors.dataPagamento)}
                        onChange={(dataPagamento) => setForm((current) => ({ ...current, dataPagamento }))}
                      />
                    </FormField>
                    <FormField
                      label="Valor pago"
                      htmlFor={`${formId}-pago`}
                      required={form.status === "Pago"}
                      error={errors.valorPago}
                    >
                      <Input
                        id={`${formId}-pago`}
                        icon={Wallet}
                        inputMode="numeric"
                        placeholder="0,00"
                        value={form.valorPago}
                        invalid={Boolean(errors.valorPago)}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            valorPago: aplicarMascaraMoedaPtBr(event.target.value),
                          }))
                        }
                      />
                    </FormField>
                  </div>
                </>
              )}
            </SheetBody>
            <SheetFooterForm
              onClose={closeSheet}
              saveDisabled={carregandoEdicao}
              onBack={step > 0 ? () => setStep((current) => current - 1) : undefined}
              saveLabel={step < etapas.length - 1 ? "Continuar" : "Salvar"}
            />
          </SheetForm>
        </SheetContent>
      </Sheet>

      <Dialog
        open={prescricaoTarget !== null}
        onOpenChange={(open) => {
          if (!open) fecharDialogPrescricao();
        }}
      >
        <DialogContent aria-labelledby="prescricao-debito-title" aria-describedby="prescricao-debito-desc">
          <DialogHeader>
            <DialogTitle id="prescricao-debito-title">Marcar inadimplência prescrita</DialogTitle>
            <DialogDescription id="prescricao-debito-desc">
              {prescricaoTarget
                ? `Referência ${prescricaoTarget.referencia} · ${nomeUnidade(prescricaoTarget.unidadeId, cadastros)}. A classificação vale só para este débito; valores e histórico não são alterados.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-md">
            <FormField
              label="Justificativa"
              htmlFor="prescricao-debito-justificativa"
              required
              error={prescricaoErro || undefined}
            >
              <Textarea
                id="prescricao-debito-justificativa"
                rows={4}
                value={prescricaoJustificativa}
                invalid={Boolean(prescricaoErro)}
                disabled={prescricaoSalvando}
                placeholder="Descreva o fundamento jurídico ou administrativo da prescrição."
                onChange={(event) => {
                  setPrescricaoJustificativa(event.target.value);
                  if (prescricaoErro) setPrescricaoErro("");
                }}
              />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={prescricaoSalvando} onClick={fecharDialogPrescricao}>
              Cancelar
            </Button>
            <Button type="button" disabled={prescricaoSalvando} onClick={() => void confirmarMarcarPrescrita()}>
              {prescricaoSalvando ? "Salvando…" : "Confirmar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={removerPrescricaoTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRemoverPrescricaoTarget(null);
        }}
        title="Remover prescrição?"
        description={
          removerPrescricaoTarget
            ? `A referência ${removerPrescricaoTarget.referencia} voltará para inadimplência ativa na cobrança operacional.`
            : undefined
        }
        confirmLabel="Remover prescrição"
        cancelLabel="Cancelar"
        onConfirm={() => void confirmarRemoverPrescricao()}
      />

      <ConfirmDialog
        open={leaveConfirmOpen}
        onOpenChange={handleLeaveConfirmOpenChange}
        title="Tem certeza que quer sair?"
        description="As informações preenchidas serão perdidas."
        confirmLabel="Sair"
        cancelLabel="Permanecer"
        confirmVariant="critical"
        onConfirm={confirmLeave}
      />
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Excluir débito?"
        description={deleteTarget ? `A referência ${deleteTarget.referencia} será removida.` : undefined}
        confirmLabel="Excluir"
        cancelLabel="Cancelar"
        onConfirm={confirmDelete}
      />
      {podeImportar ? (
        <ImportacaoWizardSheet
          ref={importacaoWizardRef}
          moduloInicial="debitos"
          moduloTravado
          onConcluida={(info) => {
            void recarregarDebitosDoServidor();
            if (info?.dataBase) {
              setDataBase(info.dataBase);
              setAppliedDataBase(info.dataBase);
            }
          }}
        />
      ) : null}
      <HistoricoUnidadeSheet
        unidadeId={historicoUnidadeId}
        tituloUnidade={historicoUnidadeId ? nomeUnidade(historicoUnidadeId, cadastros) : undefined}
        onClose={() => setHistoricoUnidadeId(null)}
      />
    </WorkspaceShell>
  );
}

export default function DebitosPageRoute() {
  return (
    <Suspense fallback={<SkeletonListPage metrics={4} label="Carregando" />}>
      <DebitosPage />
    </Suspense>
  );
}
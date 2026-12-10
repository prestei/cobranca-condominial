"use client";

import { SkeletonListPage } from "@/components/ui/skeleton";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type ChangeEvent, type FormEvent, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, CheckCircle2, Contact, Eye, FileUp, Plus, Receipt, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CardMetric } from "@/components/ui/card-metric";
import { KpiMobileCard } from "@/components/ui/kpi-mobile-card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar } from "@/components/ui/filter-bar";
import { FiltrosSection } from "@/components/ui/filtros-section";
import { FormSteps } from "@/components/ui/form-steps";
import { Icon } from "@/components/ui/icon";
import { IconChoiceGroup } from "@/components/ui/icon-choice-group";
import { FormField, Select } from "@/components/ui/input";
import { PAGE_SIZE, Pagination } from "@/components/ui/pagination";
import { PageContent, PageHeader } from "@/components/layout/page-header";
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetFooterForm,
  SheetForm,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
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
  TableMobileCard,
  TableMobileCardHeader,
  TableMobileEmpty,
  TableMobileList,
  TableMobileTitle,
  TableRow,
  type TableSortDirection,
} from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { useAuth } from "@/context/auth-context";
import { useCadastros, useCadastrosStatus } from "@/context/cadastros-context";
import { usePermissao } from "@/hooks/use-permissao";
import { formatarData, nomeUsuario, primeiroNome, tiposImportacao, type Importacao } from "@/data/catalogo";
import type { PreviewImportacaoModulo, ResultadoConfirmacaoModulo } from "@/shared/types/preview-importacao-modulo";
import {
  configWizardImportacao,
  moduloWizardValido,
  type ModuloWizardImportacao,
} from "@/lib/importacoes/wizard";
import { ImportacaoPreVisualizacao } from "@/components/importacao-pre-visualizacao/importacao-pre-visualizacao";
import { ROTULO_MODULO_IMPORTACAO } from "@/components/importacao-pre-visualizacao/config-modulos";
import {
  ImportacaoAprovacao,
  podeEnviarAprovacaoImportacao,
} from "@/components/importacao-aprovacao/importacao-aprovacao";
import { ImportacaoResultado } from "@/components/importacao-aprovacao/importacao-resultado";
import { agoraIso } from "@/data/catalogo";
import { ImportacaoArquivoCampo } from "@/components/importacao-wizard/importacao-arquivo-campo";
import { ImportacaoWizardLoading } from "@/components/importacao-wizard/importacao-wizard-loading";
import { ImportacaoHistoricoDetalheSheet } from "@/components/importacao-historico/importacao-historico-detalhe-sheet";
import type { ImportacaoConsulta } from "@/lib/importacao-centro/historico-types";
import type { RetomadaImportacaoHistorico } from "@/shared/types/import-history";
import {
  SITUACOES_IMPORTACAO,
  badgeVariantSituacaoImportacao,
  normalizarSituacaoImportacao,
  rotuloSituacaoImportacao,
} from "@/lib/importacao-centro/situacao-importacao";
import {
  lerRascunhoImportacaoLocal,
  limparRascunhoImportacaoLocal,
  salvarRascunhoImportacaoLocal,
  type RascunhoImportacaoLocal,
} from "@/shared/lib/rascunho-importacao-local";
import {
  OPCOES_TIPO_IMPORTACAO_PRINCIPAL,
  moduloPorTipoImportacaoPrincipal,
  tipoImportacaoPrincipalPorModulo,
  type TipoImportacaoPrincipal,
} from "@/shared/lib/tipo-importacao-principal";

const etapas = ["Arquivo", "Conferência", "Resultado"] as const;
const rotuloTipo: Record<string, string> = {
  debitos: "Inadimplência",
  "contatos-unidades": "Contatos das unidades",
  condominios: "Condomínios",
  responsaveis: "Responsáveis",
  unidades: "Unidades",
};
function rotuloStatusBadge(status: string) {
  return rotuloSituacaoImportacao(status);
}
function variantStatusBadge(status: string) {
  return badgeVariantSituacaoImportacao(status);
}
type SortKey = "data" | "arquivo" | "status";

function ImportacoesPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { user: sessao, loading: authLoading } = useAuth();
  const { pode } = usePermissao();
  const podeIniciarImportacao = pode("importacoes", "criar");
  const podeAprovarImportacao = pode("importacoes", "editar");
  const podeCorrigirPrevia = pode("importacoes", "editar");
  const formId = useId();
  const arquivoRef = useRef<HTMLInputElement>(null);
  const wizardFormId = `${formId}-wizard-form`;
  const cadastros = useCadastros();
  const { refetch } = useCadastrosStatus();
  const [importacoes, setImportacoes] = useState<Importacao[]>([]);
  const [historicoPronto, setHistoricoPronto] = useState(false);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("todos");
  const [tipo, setTipo] = useState("todos");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [appliedStatus, setAppliedStatus] = useState("todos");
  const [appliedTipo, setAppliedTipo] = useState("todos");
  const [sortKey, setSortKey] = useState<SortKey>("data");
  const [sortDirection, setSortDirection] = useState<Exclude<TableSortDirection, "none">>("desc");
  const [page, setPage] = useState(1);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [reopenSheetAfterLeaveDismiss, setReopenSheetAfterLeaveDismiss] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Importacao | null>(null);
  const [detalheOpen, setDetalheOpen] = useState(false);
  const [detalheCarregando, setDetalheCarregando] = useState(false);
  const [detalheImportacao, setDetalheImportacao] = useState<ImportacaoConsulta | null>(null);
  const [retomadaDetalhe, setRetomadaDetalhe] = useState<RetomadaImportacaoHistorico | null>(null);
  const [retomandoDetalhe, setRetomandoDetalhe] = useState(false);
  const [cienciaParcial, setCienciaParcial] = useState(false);
  const [confirmacaoJaEnviada, setConfirmacaoJaEnviada] = useState(false);
  const [step, setStep] = useState(0);
  const [origem, setOrigem] = useState("");
  const [nomeArquivo, setNomeArquivo] = useState("");
  const [processoId, setProcessoId] = useState("");
  const [hashRecebimento, setHashRecebimento] = useState("");
  const [tipoImportacaoPrincipal, setTipoImportacaoPrincipal] =
    useState<TipoImportacaoPrincipal>("inadimplencia");
  const [moduloWizard, setModuloWizard] = useState<ModuloWizardImportacao>("debitos");
  const [preview, setPreview] = useState<PreviewImportacaoModulo | null>(null);
  const [linhasIgnoradas, setLinhasIgnoradas] = useState<number[]>([]);
  const [dataBaseImportacao, setDataBaseImportacao] = useState("");
  const [dataHoraPrevia, setDataHoraPrevia] = useState("");
  const [resultado, setResultado] = useState<ResultadoConfirmacaoModulo | null>(null);
  const [processando, setProcessando] = useState(false);
  const [erroOrigem, setErroOrigem] = useState("");
  const [erroArquivo, setErroArquivo] = useState("");

  const recarregarImportacoes = useCallback(async () => {
    const uid = sessao?.userId;
    if (!uid) {
      setImportacoes([]);
      setHistoricoPronto(true);
      return;
    }
    try {
      const response = await fetch("/api/importacoes", { credentials: "same-origin" });
      if (!response.ok) return;
      const body = (await response.json()) as { importacoes?: Importacao[] };
      setImportacoes(Array.isArray(body.importacoes) ? body.importacoes : []);
      void refetch();
    } catch {
      /* mantém lista anterior */
    } finally {
      setHistoricoPronto(true);
    }
  }, [sessao?.userId, refetch]);

  useEffect(() => {
    if (authLoading) return;
    setHistoricoPronto(false);
    void recarregarImportacoes();
  }, [authLoading, recarregarImportacoes]);

  useEffect(() => {
    const uid = sessao?.userId;
    if (!uid || step !== 1 || !preview || !processoId.trim()) return;
    salvarRascunhoImportacaoLocal(uid, {
      moduloWizard,
      step: 1,
      origem,
      nomeArquivo,
      processoId,
      hashRecebimento,
      preview,
      dataBaseImportacao,
      dataHoraPrevia,
      linhasIgnoradas,
      cienciaParcial,
    });
  }, [
    sessao?.userId,
    step,
    moduloWizard,
    origem,
    nomeArquivo,
    processoId,
    hashRecebimento,
    preview,
    dataBaseImportacao,
    dataHoraPrevia,
    linhasIgnoradas,
    cienciaParcial,
  ]);

  const configModulo = useMemo(() => configWizardImportacao(moduloWizard), [moduloWizard]);

  const opcoesTipoImportacao = useMemo(
    () =>
      OPCOES_TIPO_IMPORTACAO_PRINCIPAL.map((item) => ({
        value: item.value,
        label: item.label,
        shortLabel: item.shortLabel,
        icon: item.value === "inadimplencia" ? Receipt : Contact,
      })),
    [],
  );

  useEffect(() => {
    const moduloParam = searchParams.get("modulo");
    const abrir = searchParams.get("abrir") === "1";
    if (moduloParam && moduloWizardValido(moduloParam) && abrir && pode("importacoes", "criar")) {
      setModuloWizard(moduloParam);
      resetWizardForModulo(moduloParam);
      setSheetOpen(true);
      router.replace("/importacoes", { scroll: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- abre uma vez via query string
  }, [searchParams, pode, router]);

  const query = appliedSearch.trim().toLocaleLowerCase("pt-BR");
  const visible = importacoes
    .filter((item) => {
      const matchesStatus =
        appliedStatus === "todos" || normalizarSituacaoImportacao(item.status) === normalizarSituacaoImportacao(appliedStatus);
      const matchesTipo = appliedTipo === "todos" || item.tipo === appliedTipo;
      const haystack = `${item.arquivo} ${item.origem} ${item.observacaoInterna}`.toLocaleLowerCase("pt-BR");
      return matchesStatus && matchesTipo && (query.length === 0 || haystack.includes(query));
    })
    .sort((a, b) => {
      const factor = sortDirection === "asc" ? 1 : -1;
      const left = sortKey === "arquivo" ? a.arquivo : sortKey === "status" ? a.status : a.dataImportacao;
      const right = sortKey === "arquivo" ? b.arquivo : sortKey === "status" ? b.status : b.dataImportacao;
      return left.localeCompare(right, "pt-BR") * factor;
    });

  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageRows = visible.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const concluidas = visible.filter((item) => {
    const s = normalizarSituacaoImportacao(item.status);
    return s === "Concluida" || s === "Concluida parcialmente" || s === "Aprovada";
  }).length;
  const comErro = visible.filter((item) => normalizarSituacaoImportacao(item.status) === "Falhou").length;
  const metricValor = (n: number) => String(n).padStart(2, "0");

  function directionFor(key: SortKey): TableSortDirection {
    return sortKey === key ? sortDirection : "none";
  }

  function handleSort(key: SortKey) {
    if (sortKey !== key) {
      setSortKey(key);
      setSortDirection(key === "data" ? "desc" : "asc");
      return;
    }
    if (sortDirection === "asc") {
      setSortDirection("desc");
      return;
    }
    setSortKey("data");
    setSortDirection("desc");
  }

  function handleApply() {
    setAppliedSearch(search);
    setAppliedStatus(status);
    setAppliedTipo(tipo);
    setPage(1);
  }

  function handleClear() {
    setSearch("");
    setStatus("todos");
    setTipo("todos");
    setAppliedSearch("");
    setAppliedStatus("todos");
    setAppliedTipo("todos");
    setPage(1);
  }

  function resetWizardForModulo(modulo: ModuloWizardImportacao, opts?: { manterRascunhoLocal?: boolean }) {
    setModuloWizard(modulo);
    setTipoImportacaoPrincipal(tipoImportacaoPrincipalPorModulo(modulo));
    setStep(0);
    const cfg = configWizardImportacao(modulo);
    setOrigem(cfg.origemPadraoCarteira);
    setNomeArquivo("");
    setProcessoId("");
    setHashRecebimento("");
    setPreview(null);
    setLinhasIgnoradas([]);
    setDataBaseImportacao("");
    setDataHoraPrevia("");
    setResultado(null);
    setErroOrigem("");
    setErroArquivo("");
    setCienciaParcial(false);
    setConfirmacaoJaEnviada(false);
    if (!opts?.manterRascunhoLocal && sessao?.userId) {
      limparRascunhoImportacaoLocal(sessao.userId);
    }
  }

  function resetWizard() {
    resetWizardForModulo(moduloWizard);
  }

  async function sincronizarPreviaServidorAPartirDoRascunho(rascunho: RascunhoImportacaoLocal): Promise<boolean> {
    const cfg = configWizardImportacao(rascunho.moduloWizard);
    try {
      const response = await fetch(`${cfg.apiBase}/preview`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          origem: rascunho.origem,
          arquivo: rascunho.nomeArquivo,
          processoId: rascunho.processoId,
          hashArquivo: rascunho.hashRecebimento || rascunho.preview.hashArquivo,
        }),
      });
      const body = (await response.json()) as { preview?: PreviewImportacaoModulo; error?: string };
      if (!response.ok || !body.preview) {
        toast({
          variant: "warning",
          title: "Conferência local",
          description: body.error ?? "Valide o arquivo de novo se for corrigir linhas.",
        });
        return false;
      }
      setPreview(body.preview);
      return true;
    } catch {
      toast({
        variant: "warning",
        title: "Conferência local",
        description: "Não foi possível sincronizar com o servidor. Valide o arquivo de novo para editar linhas.",
      });
      return false;
    }
  }

  function openCreate(modulo: ModuloWizardImportacao = "debitos") {
    const uid = sessao?.userId ?? 0;
    const rascunho = uid > 0 ? lerRascunhoImportacaoLocal(uid) : null;
    if (rascunho && rascunho.moduloWizard === modulo) {
      setModuloWizard(rascunho.moduloWizard);
      setOrigem(rascunho.origem);
      setNomeArquivo(rascunho.nomeArquivo);
      setProcessoId(rascunho.processoId);
      setHashRecebimento(rascunho.hashRecebimento);
      setPreview(rascunho.preview);
      setDataBaseImportacao(rascunho.dataBaseImportacao);
      setDataHoraPrevia(rascunho.dataHoraPrevia);
      setLinhasIgnoradas(rascunho.linhasIgnoradas);
      setCienciaParcial(rascunho.cienciaParcial);
      setConfirmacaoJaEnviada(false);
      setResultado(null);
      setStep(1);
      setSheetOpen(true);
      void sincronizarPreviaServidorAPartirDoRascunho(rascunho);
      return;
    }
    resetWizardForModulo(modulo);
    setSheetOpen(true);
  }

  function closeSheet() {
    if (step === 2 && resultado) {
      setSheetOpen(false);
      resetWizard();
      return;
    }
    if (step > 0 || origem || nomeArquivo) {
      setReopenSheetAfterLeaveDismiss(true);
      setSheetOpen(false);
      setLeaveConfirmOpen(true);
      return;
    }
    setSheetOpen(false);
  }

  function concluirWizardImportacao() {
    setSheetOpen(false);
    resetWizard();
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
    setSheetOpen(false);
    resetWizard();
  }

  async function excluirImportacaoHistorico(id: number) {
    const response = await fetch(`/api/importacoes/${id}`, {
      method: "DELETE",
      credentials: "same-origin",
    });
    const body = (await response.json()) as { ok?: boolean; error?: string };
    if (!response.ok) {
      throw new Error(body.error ?? "Não foi possível excluir.");
    }
    if (detalheImportacao?.id === id) {
      setDetalheOpen(false);
      setDetalheImportacao(null);
      setRetomadaDetalhe(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await excluirImportacaoHistorico(deleteTarget.id);
      toast({ variant: "success", title: "Importação excluída" });
      setDeleteTarget(null);
      void refetch();
    } catch (error) {
      const mensagem = error instanceof Error ? error.message : "Tente novamente.";
      if (mensagem.includes("não encontrada")) {
        setDeleteTarget(null);
        void refetch();
        toast({
          variant: "success",
          title: "Importação removida",
          description: "O registro já não constava no histórico; a lista foi atualizada.",
        });
        return;
      }
      toast({
        variant: "error",
        title: "Não foi possível excluir",
        description: mensagem,
      });
    }
  }

  async function abrirDetalhe(item: Importacao) {
    setDetalheOpen(true);
    setDetalheCarregando(true);
    setDetalheImportacao(null);
    setRetomadaDetalhe(null);
    try {
      const response = await fetch(`/api/importacoes/${item.id}`, { credentials: "same-origin" });
      const body = (await response.json()) as {
        importacao?: ImportacaoConsulta;
        retomada?: RetomadaImportacaoHistorico;
        error?: string;
      };
      if (response.ok && body.importacao) {
        setDetalheImportacao(body.importacao);
        setRetomadaDetalhe(body.retomada ?? null);
      } else {
        toast({ variant: "error", title: "Detalhe indisponível", description: body.error ?? "Tente novamente." });
        setDetalheOpen(false);
      }
    } catch {
      toast({ variant: "error", title: "Erro de rede", description: "Não foi possível carregar o histórico." });
      setDetalheOpen(false);
    } finally {
      setDetalheCarregando(false);
    }
  }

  async function retomarImportacaoDoDetalhe() {
    if (!retomadaDetalhe?.disponivel || !moduloWizardValido(retomadaDetalhe.modulo)) return;
    setRetomandoDetalhe(true);
    try {
      const cfg = configWizardImportacao(retomadaDetalhe.modulo);
      setModuloWizard(retomadaDetalhe.modulo);
      setOrigem(retomadaDetalhe.origem);
      setNomeArquivo(retomadaDetalhe.arquivo);
      setProcessoId(retomadaDetalhe.processoId);
      setHashRecebimento(retomadaDetalhe.hashArquivo);
      setPreview(null);
      setDataBaseImportacao("");
      setResultado(null);
      setCienciaParcial(false);
      setConfirmacaoJaEnviada(false);
      setErroOrigem("");
      setErroArquivo("");
      setDetalheOpen(false);

      const response = await fetch(`${cfg.apiBase}/preview`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          origem: retomadaDetalhe.origem,
          arquivo: retomadaDetalhe.arquivo,
          processoId: retomadaDetalhe.processoId,
          hashArquivo: retomadaDetalhe.hashArquivo,
        }),
      });
      const body = (await response.json()) as { preview?: PreviewImportacaoModulo; error?: string };
      if (!response.ok || !body.preview) {
        toast({
          variant: "error",
          title: "Não foi possível retomar",
          description: body.error ?? "Valide o arquivo novamente.",
        });
        return;
      }
      setPreview(body.preview);
      setDataBaseImportacao(body.preview.dataBase ?? "");
      setDataHoraPrevia(agoraIso());
      setStep(1);
      setSheetOpen(true);
    } catch {
      toast({ variant: "error", title: "Erro de rede", description: "Não foi possível retomar a conferência." });
    } finally {
      setRetomandoDetalhe(false);
    }
  }

  function solicitarExclusaoDetalhe() {
    if (!detalheImportacao) return;
    setDetalheOpen(false);
    setDeleteTarget({
      id: detalheImportacao.id,
      origem: detalheImportacao.origem,
      tipo: detalheImportacao.tipo,
      arquivo: detalheImportacao.arquivo,
      status: detalheImportacao.status,
      quantidadeRegistros: detalheImportacao.quantidadeRegistros,
      quantidadeImportados: detalheImportacao.quantidadeImportados,
      quantidadeAtualizados: detalheImportacao.quantidadeAtualizados,
      quantidadeErros: detalheImportacao.quantidadeErros,
      observacaoInterna: detalheImportacao.observacaoInterna,
      usuarioId: detalheImportacao.usuarioId,
      dataImportacao: detalheImportacao.dataImportacao,
      processoId: detalheImportacao.processoId,
      quantidadeIgnorados: detalheImportacao.quantidadeIgnorados,
      iniciadoEm: detalheImportacao.iniciadoEm,
      usuarioAprovacaoId: detalheImportacao.usuarioAprovacaoId ?? undefined,
      aprovadoEm: detalheImportacao.aprovadoEm ?? undefined,
    });
  }

  function acoes(item: Importacao) {
    const lista = [];
    if (pode("importacoes", "ler"))
      lista.push({ label: "Ver detalhes", icon: Eye, onSelect: () => void abrirDetalhe(item) });
    if (pode("importacoes", "excluir"))
      lista.push({ label: "Excluir", icon: Trash2, destructive: true, onSelect: () => setDeleteTarget(item) });
    return lista;
  }

  function limparArquivoSelecionado() {
    setErroArquivo("");
    setProcessoId("");
    setHashRecebimento("");
    setNomeArquivo("");
    if (arquivoRef.current) arquivoRef.current.value = "";
  }

  async function processarArquivo(arquivo: File) {
    setErroArquivo("");
    setProcessando(true);
    try {
      const formData = new FormData();
      formData.set("modulo", moduloWizard);
      formData.set("arquivo", arquivo);
      const response = await fetch("/api/importacoes/arquivo", {
        method: "POST",
        credentials: "same-origin",
        body: formData,
      });
      const body = (await response.json()) as {
        recebimento?: {
          processoId: string;
          nomeArquivo: string;
          hashArquivo: string;
          moduloEfetivo?: ModuloWizardImportacao;
          moduloCorrigido?: boolean;
          mensagemModulo?: string;
        };
        error?: string;
      };
      if (!response.ok || !body.recebimento) {
        setErroArquivo(body.error ?? "Não foi possível validar o arquivo.");
        setProcessoId("");
        setHashRecebimento("");
        setNomeArquivo("");
        return;
      }
      const efetivo = body.recebimento.moduloEfetivo;
      if (efetivo && moduloWizardValido(efetivo) && efetivo !== moduloWizard) {
        const mensagemIncompativel =
          moduloWizard === "debitos"
            ? "Este arquivo não é de inadimplência. Escolha importação de contato das unidades ou envie o relatório correto."
            : "Este arquivo não é de contatos das unidades. Escolha importação de inadimplência ou envie o PDF de contatos.";
        setErroArquivo(mensagemIncompativel);
        setProcessoId("");
        setHashRecebimento("");
        setNomeArquivo("");
        return;
      }
      setProcessoId(body.recebimento.processoId);
      setHashRecebimento(body.recebimento.hashArquivo);
      setNomeArquivo(body.recebimento.nomeArquivo);
    } catch {
      setErroArquivo("Não foi possível enviar o arquivo.");
      setProcessoId("");
      setHashRecebimento("");
      setNomeArquivo("");
    } finally {
      setProcessando(false);
    }
  }

  async function handleArquivoSelecionado(event: ChangeEvent<HTMLInputElement>) {
    const arquivo = event.target.files?.[0];
    event.target.value = "";
    if (!arquivo) return;
    await processarArquivo(arquivo);
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step === 0) {
      void validarArquivo();
      return;
    }
    if (step === 1) {
      if (!podeAprovarImportacao) {
        toast({
          variant: "error",
          title: "Sem permissão",
          description: "Você não pode confirmar importações. Solicite a permissão de alterar no módulo Importações.",
        });
        return;
      }
      if (!avancoPrevia.pode) {
        toast({
          variant: "error",
          title: "Não é possível gravar",
          description: avancoPrevia.motivo ?? "Revise a conferência antes de gravar.",
        });
        return;
      }
      if (
        !preview?.resumoAprovacao ||
        !podeEnviarAprovacaoImportacao(preview.resumoAprovacao, cienciaParcial, {
          processando,
          confirmacaoJaEnviada,
          permissaoAprovar: podeAprovarImportacao,
        })
      ) {
        const parcialPendente =
          preview.resumoAprovacao.importacaoParcial && !cienciaParcial;
        toast({
          variant: "error",
          title: "Não é possível gravar",
          description: parcialPendente
            ? "Marque a ciência de importação parcial para continuar."
            : preview.resumoAprovacao.motivoBloqueio ?? "Revise a conferência antes de gravar.",
        });
        return;
      }
      if (processoId) {
        void fetch(`/api/importacoes/processo/${encodeURIComponent(processoId)}/aprovacao`, {
          method: "POST",
          credentials: "same-origin",
        }).then(() => recarregarImportacoes());
      }
      void executarImportacao();
      return;
    }
    if (step === 2) {
      concluirWizardImportacao();
    }
  }

  async function validarArquivo() {
    const errosOrigem = !origem ? "Selecione a origem dos dados." : "";
    const errosArquivo = !processoId ? `Selecione um arquivo válido para ${ROTULO_MODULO_IMPORTACAO[moduloWizard] ?? "importação"}.` : "";
    setErroOrigem(errosOrigem);
    setErroArquivo(errosArquivo);
    if (errosOrigem || errosArquivo) return;

    setProcessando(true);
    try {
      const response = await fetch(`${configModulo.apiBase}/preview`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          origem,
          arquivo: nomeArquivo,
          processoId,
          hashArquivo: hashRecebimento,
        }),
      });
      const body = (await response.json()) as {
        preview?: PreviewImportacaoModulo;
        condominios?: import("@/data/catalogo").Condominio[];
        unidades?: import("@/data/catalogo").Unidade[];
        responsaveis?: import("@/data/catalogo").Responsavel[];
        vinculos?: import("@/data/catalogo").Vinculo[];
        error?: string;
      };
      if (!response.ok || !body.preview) {
        toast({
          variant: "error",
          title: "Validação falhou",
          description: body.error ?? "Verifique o cabeçalho e o formato do arquivo.",
        });
        return;
      }
      if (body.condominios) void refetch()
      if (body.unidades) void refetch()
      if (body.responsaveis || body.vinculos) {
        void refetch()
      }
      setPreview(body.preview);
      setDataBaseImportacao(body.preview.dataBase ?? "");
      setDataHoraPrevia(agoraIso());
      setStep(1);
    } catch {
      toast({ variant: "error", title: "Erro de rede", description: "Não foi possível validar o arquivo." });
    } finally {
      setProcessando(false);
    }
  }

  async function executarImportacao() {
    if (!preview?.resumoAprovacao) return;
    setProcessando(true);
    setConfirmacaoJaEnviada(true);
    try {
      const response = await fetch(`${configModulo.apiBase}/confirmar`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          origem: preview.origem,
          arquivo: preview.arquivo,
          processoId,
          hashArquivo: preview.hashArquivo,
          confirmacaoExplicita: true,
          cienciaImportacaoParcial: preview.resumoAprovacao.importacaoParcial ? cienciaParcial : undefined,
          dataBase: dataBaseImportacao || undefined,
          linhasIgnoradas: linhasIgnoradas.length > 0 ? linhasIgnoradas : undefined,
        }),
      });
      const body = (await response.json()) as {
        resultado?: ResultadoConfirmacaoModulo;
        debitos?: import("@/data/catalogo").Debito[];
        condominios?: import("@/data/catalogo").Condominio[];
        unidades?: import("@/data/catalogo").Unidade[];
        responsaveis?: import("@/data/catalogo").Responsavel[];
        vinculos?: import("@/data/catalogo").Vinculo[];
        error?: string;
      };
      if (!response.ok || !body.resultado) {
        setConfirmacaoJaEnviada(false);
        toast({
          variant: "error",
          title: "Importação não concluída",
          description: body.error ?? "Tente validar o arquivo novamente.",
        });
        return;
      }
      if (body.debitos) void refetch()
      if (body.condominios) void refetch()
      if (body.unidades) void refetch()
      if (body.responsaveis || body.vinculos) {
        void refetch()
      }
      if (sessao?.userId) limparRascunhoImportacaoLocal(sessao.userId);
      setResultado(body.resultado);
      setStep(2);
      await recarregarImportacoes();
      const sitFinal = normalizarSituacaoImportacao(body.resultado.importacao.status);
      const parcialFinal = sitFinal === "Concluida parcialmente";
      toast({
        variant: parcialFinal ? "warning" : "success",
        title: preview.arquivoJaImportado
          ? "Arquivo já importado"
          : parcialFinal
            ? "Importação gravada parcialmente"
            : "Importação concluída",
        description: preview.arquivoJaImportado
          ? "Nenhum registro duplicado foi gravado."
          : `${body.resultado.novos} novo(s), ${body.resultado.atualizados} atualizado(s).`,
      });
    } catch {
      toast({ variant: "error", title: "Erro de rede", description: "Não foi possível gravar a importação." });
      setConfirmacaoJaEnviada(false);
    } finally {
      setProcessando(false);
    }
  }

  const avancoPrevia = useMemo(() => {
    if (!preview?.resumoAprovacao) {
      return {
        pode: false,
        motivo: "Valide o arquivo novamente para gerar o resumo de aprovação.",
      };
    }
    if (!podeAprovarImportacao) {
      return {
        pode: false,
        motivo:
          "Seu cargo não inclui permissão para aprovar importações (alterar em Importações). Peça ao administrador para ajustar em Cargos.",
      };
    }
    if (confirmacaoJaEnviada) {
      return { pode: false, motivo: "Aguarde o término da gravação em andamento." };
    }
    const resumo = preview.resumoAprovacao;
    if (resumo.errosBloqueantes.length > 0) {
      return {
        pode: false,
        motivo: resumo.motivoBloqueio ?? resumo.errosBloqueantes[0] ?? "Corrija os erros do arquivo antes de continuar.",
      };
    }
    if (resumo.podeConfirmar || preview.arquivoJaImportado) {
      return { pode: true, motivo: undefined };
    }
    return {
      pode: false,
      motivo:
        resumo.motivoBloqueio ??
        "Nenhum registro será gravado nesta operação. Corrija as linhas com erro ou cancele a importação.",
    };
  }, [preview, podeAprovarImportacao, confirmacaoJaEnviada]);

  const emptyState = (
    <EmptyState
      icon={<Icon icon={FileUp} size="lg" />}
      title={importacoes.length === 0 ? "Nenhuma importação registrada" : "Nenhuma importação encontrada"}
      description={
        importacoes.length === 0
          ? "Envie o relatório de inadimplência (CSV ou XLS) da administradora para alimentar os débitos."
          : "Ajuste a busca, o tipo ou a situação."
      }
      action={
        podeIniciarImportacao ? (
          <Button size="sm" onClick={() => openCreate("debitos")}>
            <Icon icon={Plus} size="sm" />
            Nova importação
          </Button>
        ) : undefined
      }
    />
  );

  const desktopTable = (
    <Table aria-label="Importações">
      <TableHeader>
        <TableRow className="border-border-subtle/50 hover:bg-transparent">
          <TableHead sortable sortDirection={directionFor("data")} onSort={() => handleSort("data")}>
            Data
          </TableHead>
          <TableHead sortable sortDirection={directionFor("arquivo")} onSort={() => handleSort("arquivo")}>
            Arquivo
          </TableHead>
          <TableHead>Usuário</TableHead>
          <TableHead>Tipo</TableHead>
          <TableHead sortable sortDirection={directionFor("status")} onSort={() => handleSort("status")}>
            Situação
          </TableHead>
          <TableHead align="right">Erros</TableHead>
          <TableHead actions />
        </TableRow>
      </TableHeader>
      <TableBody>
        {visible.length === 0 ? (
          <TableEmpty colSpan={7}>{emptyState}</TableEmpty>
        ) : (
          pageRows.map((item) => (
            <TableRow key={item.id}>
              <TableCell className="font-medium">{formatarData(item.dataImportacao)}</TableCell>
              <TableCell className="max-w-[16rem] truncate" title={item.arquivo || undefined}>
                {item.arquivo || "—"}
              </TableCell>
              <TableCell>{primeiroNome(nomeUsuario(item.usuarioId, cadastros))}</TableCell>
              <TableCell>{rotuloTipo[item.tipo] ?? item.tipo}</TableCell>
              <TableCell>
                <Badge variant={variantStatusBadge(item.status)}>{rotuloStatusBadge(item.status)}</Badge>
              </TableCell>
              <TableCell align="right" className="tabular-nums">
                {item.quantidadeErros || "—"}
              </TableCell>
              <TableActionsCell label={`Ações da importação ${item.arquivo || item.id}`} actions={acoes(item)} />
            </TableRow>
          ))
        )}
      </TableBody>
    </Table>
  );

  const mobileTable =
    visible.length === 0 ? (
      <TableMobileEmpty>{emptyState}</TableMobileEmpty>
    ) : (
      <TableMobileList aria-label="Importações">
        {pageRows.map((item, index) => (
          <TableMobileCard key={item.id}>
            <TableMobileCardHeader>
              <span
                className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-surface-subtle text-on-surface-variant"
                aria-hidden="true"
              >
                <Icon icon={FileUp} size="sm" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-start justify-between gap-x-sm gap-y-xs">
                  <TableMobileTitle className="min-w-0 flex-1 text-body-md font-semibold leading-snug">
                    {item.arquivo || rotuloTipo[item.tipo] || "Importação"}
                  </TableMobileTitle>
                  <span className="shrink-0 rounded-full border border-border-subtle bg-surface-subtle px-2 py-0.5 text-body-sm tabular-nums text-on-surface-variant">
                    {index + 1 + (currentPage - 1) * PAGE_SIZE} de {visible.length}
                  </span>
                </div>
                <p className="mt-xs truncate text-body-sm text-on-surface-variant">{item.origem || "—"}</p>
              </div>
              <TableActionsButton label={`Ações da importação ${item.arquivo || item.id}`} actions={acoes(item)} />
            </TableMobileCardHeader>
            <div className="mt-sm flex flex-col gap-sm border-t border-border-subtle/30 pt-sm">
              <div className="flex items-start justify-between gap-md">
                <div className="min-w-0">
                  <p className="text-label-sm uppercase text-on-surface-variant">Tipo</p>
                  <p className="text-body-md font-semibold text-on-surface">{rotuloTipo[item.tipo] ?? item.tipo}</p>
                  <p className="text-body-sm text-on-surface-variant">
                    {primeiroNome(nomeUsuario(item.usuarioId, cadastros))}
                  </p>
                </div>
                <Badge variant={variantStatusBadge(item.status)} className="shrink-0">
                  {rotuloStatusBadge(item.status)}
                </Badge>
              </div>
              <div className="grid grid-cols-2 gap-sm text-body-sm">
                <div className="min-w-0">
                  <p className="text-label-sm uppercase text-on-surface-variant">Data</p>
                  <p className="text-body-md text-on-surface">{formatarData(item.dataImportacao)}</p>
                </div>
                <div className="min-w-0 text-end">
                  <p className="text-label-sm uppercase text-on-surface-variant">Erros</p>
                  <p className="text-body-md tabular-nums text-on-surface">{item.quantidadeErros || "—"}</p>
                </div>
              </div>
            </div>
          </TableMobileCard>
        ))}
      </TableMobileList>
    );

  return (
    <WorkspaceShell>
      <input
        ref={arquivoRef}
        type="file"
        accept={configModulo.accept}
        className="sr-only"
        onChange={handleArquivoSelecionado}
      />
      <PageHeader
        icon={FileUp}
        title="Importações"
        description="Envie planilhas, confira a prévia e grave."
        descriptionClassName="text-label-md font-normal normal-case tracking-normal"
        className="max-md:py-sm max-md:[&_h1]:leading-tight max-md:[&_p]:leading-snug"
        actions={
          podeIniciarImportacao ? (
            <Button size="md" onClick={() => openCreate("debitos")}>
              <Icon icon={Plus} size="sm" />
              Nova importação
            </Button>
          ) : undefined
        }
      />
      <PageContent className="max-md:gap-md max-md:py-md">
        {authLoading || !historicoPronto ? (
          <SkeletonListPage metrics={4} rows={8} cols={7} label="Carregando importações" />
        ) : (
        <>
        <section aria-label="Resumo de importações">
          <div className="grid grid-cols-1 gap-sm min-[480px]:grid-cols-3 min-[768px]:hidden">
            <KpiMobileCard
              rotulo="Importações"
              valor={metricValor(visible.length)}
              icon={FileUp}
              destaque
            />
            <KpiMobileCard rotulo="Concluídas" valor={metricValor(concluidas)} icon={CheckCircle2} />
            <KpiMobileCard rotulo="Com erro" valor={metricValor(comErro)} icon={AlertTriangle} />
          </div>
          <div className="hidden grid-cols-1 gap-md min-[768px]:grid min-[768px]:grid-cols-3">
            <CardMetric
              accent="primary"
              rotulo="Importações"
              valor={metricValor(visible.length)}
              detalhe="Com os filtros aplicados"
              iconClassName="bg-primary-fixed/50 text-primary-container"
              icon={<Icon icon={FileUp} size="md" className="text-primary-container" />}
            />
            <CardMetric
              accent="tertiary"
              rotulo="Concluídas"
              valor={metricValor(concluidas)}
              detalhe="Finalizadas com sucesso"
              iconClassName="bg-tertiary-fixed/40 text-tertiary-container"
              icon={<Icon icon={CheckCircle2} size="md" className="text-tertiary-container" />}
            />
            <CardMetric
              accent="critical"
              rotulo="Com erro"
              valor={metricValor(comErro)}
              detalhe="Falharam no processamento"
              iconClassName="bg-error-container text-status-critical"
              icon={<Icon icon={AlertTriangle} size="md" className="text-status-critical" />}
            />
          </div>
        </section>

        <FiltrosSection>
          <FilterBar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Buscar importação..."
            onApply={handleApply}
            onClear={handleClear}
            defaultMobile="grid"
            fields={[
              {
                id: "tipo",
                label: "Tipo",
                value: tipo,
                onChange: setTipo,
                options: [
                  { value: "todos", label: "Todos" },
                  ...tiposImportacao.map((item) => ({ value: item, label: rotuloTipo[item] ?? item })),
                ],
              },
              {
                id: "situacao",
                label: "Situação",
                value: status,
                onChange: setStatus,
                options: [
                  { value: "todos", label: "Todas" },
                  ...SITUACOES_IMPORTACAO.map((item) => ({ value: item, label: rotuloSituacaoImportacao(item) })),
                ],
              },
            ]}
          />
        </FiltrosSection>

        <ResponsiveTable desktop={desktopTable} mobile={mobileTable} />
        {visible.length > 0 ? <Pagination page={currentPage} total={visible.length} onPageChange={setPage} /> : null}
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
        <SheetContent
          size={step === 1 ? "conferencia" : "default"}
          aria-labelledby={`${formId}-title`}
          aria-describedby={`${formId}-desc`}
        >
          <SheetForm id={wizardFormId} onSubmit={handleFormSubmit}>
            <SheetHeader className="items-center">
              <div className="min-w-0 flex-1 pr-sm">
                <SheetTitle id={`${formId}-title`} className="sr-only">
                  {configModulo.tituloSheet}
                </SheetTitle>
                <SheetDescription id={`${formId}-desc`} className="sr-only">
                  Formato {configModulo.formato}. Quem executa é o login atual ({sessao?.nome ?? "—"}).
                </SheetDescription>
                <FormSteps steps={etapas} current={step} />
              </div>
              <SheetClose />
            </SheetHeader>
            <div className="relative flex min-h-0 flex-1 flex-col">
              <SheetBody aria-busy={processando || undefined}>
                {step === 0 ? (
                  <>
                    <FormField
                      label="O que importar"
                      labelId={`${formId}-tipo-importacao-label`}
                      required
                    >
                      <IconChoiceGroup
                        id={`${formId}-tipo-importacao`}
                        name={`${formId}-tipo-importacao`}
                        layout="segmented"
                        size="lg"
                        labelledBy={`${formId}-tipo-importacao-label`}
                        value={tipoImportacaoPrincipal}
                        options={opcoesTipoImportacao}
                        onChange={(valor) => {
                          const proximo = valor as TipoImportacaoPrincipal;
                          if (proximo === tipoImportacaoPrincipal) return;
                          setTipoImportacaoPrincipal(proximo);
                          resetWizardForModulo(moduloPorTipoImportacaoPrincipal(proximo));
                          if (arquivoRef.current) arquivoRef.current.value = "";
                        }}
                      />
                    </FormField>
                    <FormField label="Origem dos dados" htmlFor={`${formId}-origem`} required error={erroOrigem}>
                      <Select
                        id={`${formId}-origem`}
                        value={origem}
                        invalid={Boolean(erroOrigem)}
                        onChange={(event) => setOrigem(event.target.value)}
                      >
                        <option value="">Selecione</option>
                        {configModulo.origens.map((item) => (
                          <option key={item} value={item}>
                            {item}
                          </option>
                        ))}
                      </Select>
                    </FormField>
                    <FormField label="Arquivo" required error={erroArquivo}>
                      <ImportacaoArquivoCampo
                        nomeArquivo={nomeArquivo}
                        error={erroArquivo}
                        processando={processando}
                        onEscolher={() => arquivoRef.current?.click()}
                        onArquivo={(arquivo) => void processarArquivo(arquivo)}
                        onRemover={limparArquivoSelecionado}
                      />
                    </FormField>
                  </>
                ) : null}

                {step === 1 && preview ? (
                  <div className="flex flex-col gap-lg">
                    <ImportacaoPreVisualizacao
                      cabecalho={{
                        nomeArquivo: preview.arquivo,
                        moduloDestino: preview.moduloDestino,
                        moduloRotulo: ROTULO_MODULO_IMPORTACAO[preview.moduloDestino] ?? "Inadimplência",
                        usuarioResponsavel: sessao?.nome ?? "—",
                        dataHoraImportacao: dataHoraPrevia,
                        origem: preview.origem,
                        quantidadeRegistros: preview.quantidadeRegistros,
                        contagens: preview.contagensPrevia,
                        arquivoJaImportado: preview.arquivoJaImportado,
                        dataBase: dataBaseImportacao || preview.dataBase,
                      }}
                      linhas={preview.linhas}
                      sessaoPreviaId={preview.sessaoPreviaId ?? processoId}
                      hashArquivo={preview.hashArquivo}
                      onPreviewAtualizado={setPreview}
                      linhasIgnoradas={linhasIgnoradas}
                      onLinhasIgnoradasChange={setLinhasIgnoradas}
                      permissaoCorrigir={configModulo.suportaCorrecaoPrevia && podeCorrigirPrevia}
                      podeContinuarAprovacao={avancoPrevia.pode}
                      motivoBloqueioContinuar={avancoPrevia.motivo}
                      onDataBaseChange={moduloWizard === "debitos" ? setDataBaseImportacao : undefined}
                    />
                    {preview.resumoAprovacao ? (
                      <ImportacaoAprovacao
                        resumo={{
                          ...preview.resumoAprovacao,
                          dataBase: dataBaseImportacao || preview.resumoAprovacao.dataBase,
                        }}
                        cienciaParcial={cienciaParcial}
                        onCienciaParcialChange={setCienciaParcial}
                        confirmacaoJaEnviada={confirmacaoJaEnviada}
                      />
                    ) : null}
                  </div>
                ) : null}

                {step === 2 && resultado ? (
                  <ImportacaoResultado
                    resultado={resultado}
                    moduloDestino={moduloWizard}
                    exibirManualProtegido={moduloWizard === "debitos"}
                  />
                ) : null}
              </SheetBody>
              {processando ? (
                <ImportacaoWizardLoading
                  step={step}
                  label={step === 1 && confirmacaoJaEnviada ? "Gravando importação" : undefined}
                  className="absolute inset-0 z-10"
                />
              ) : null}
            </div>
            {step === 2 ? (
              <SheetFooter>
                {resultado && pode("importacoes", "ler") ? (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      const item = resultado.importacao;
                      concluirWizardImportacao();
                      void abrirDetalhe(item);
                    }}
                  >
                    Ver detalhes no histórico
                  </Button>
                ) : null}
                {moduloWizard === "debitos" ? (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      concluirWizardImportacao();
                      const dataBase = resultado.dataBase || dataBaseImportacao;
                      router.push(dataBase ? `/debitos?dataBase=${dataBase}` : "/debitos");
                    }}
                  >
                    Ver débitos
                  </Button>
                ) : null}
                <Button type="button" onClick={concluirWizardImportacao}>
                  Concluir importação
                </Button>
              </SheetFooter>
            ) : (
              <SheetFooterForm
                onClose={closeSheet}
                onBack={step === 1 ? () => setStep(0) : undefined}
                saveLabel={
                  step === 0
                    ? processando
                      ? "Validando…"
                      : "Validar arquivo"
                    : processando
                      ? "Gravando…"
                      : "Confirmar e gravar"
                }
                saveDisabled={
                  processando ||
                  confirmacaoJaEnviada ||
                  (step === 1 &&
                    (!avancoPrevia.pode ||
                      !preview?.resumoAprovacao ||
                      !podeEnviarAprovacaoImportacao(preview.resumoAprovacao, cienciaParcial, {
                        processando,
                        confirmacaoJaEnviada,
                        permissaoAprovar: podeAprovarImportacao,
                      })))
                }
              />
            )}
          </SheetForm>
        </SheetContent>
      </Sheet>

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
      <ImportacaoHistoricoDetalheSheet
        open={detalheOpen}
        onOpenChange={setDetalheOpen}
        importacao={detalheImportacao}
        carregando={detalheCarregando}
        retomada={retomadaDetalhe}
        podeExcluir={pode("importacoes", "excluir")}
        onRetomar={() => void retomarImportacaoDoDetalhe()}
        onExcluir={solicitarExclusaoDetalhe}
        retomando={retomandoDetalhe}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Excluir importação?"
        description="O histórico deste arquivo será removido. Os registros já gravados permanecem."
        confirmLabel="Excluir"
        cancelLabel="Cancelar"
        onConfirm={confirmDelete}
      />
    </WorkspaceShell>
  );
}

export default function ImportacoesPageRoute() {
  return (
    <Suspense fallback={<SkeletonListPage metrics={4} label="Carregando" />}>
      <ImportacoesPage />
    </Suspense>
  );
}
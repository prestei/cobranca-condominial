"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ImportacaoWizardSheet,
  type ImportacaoWizardHandle,
} from "@/components/importacao-wizard/importacao-wizard-sheet";
import {
  Briefcase,
  Building2,
  CheckCircle2,
  ChevronRight,
  CircleOff,
  DoorOpen,
  Eye,
  Hash,
  MapPin,
  Pencil,
  Plus,
  FileText,
  Receipt,
  RotateCcw,
  Wallet,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { CardMetric } from "@/components/ui/card-metric";
import { KpiMobileCard } from "@/components/ui/kpi-mobile-card";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar } from "@/components/ui/filter-bar";
import { FiltrosSection } from "@/components/ui/filtros-section";
import { FormSteps } from "@/components/ui/form-steps";
import { Icon } from "@/components/ui/icon";
import { FormField, Input, Select, Switch, Textarea } from "@/components/ui/input";
import { PAGE_SIZE, Pagination } from "@/components/ui/pagination";
import { PageContent, PageHeader } from "@/components/layout/page-header";
import { SkeletonListPage } from "@/components/ui/skeleton";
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
  SheetPanel,
  SheetHelpText,
  SheetToggleRow,
  SheetHeaderIcon,
  SheetHeaderLead,
  SheetHeaderText,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  CondominiosPorCidadeLista,
  agruparCondominiosPorCidade,
} from "@/components/condominios/condominios-por-cidade-lista";
import { CondominiosVisaoListagemTabs } from "@/components/condominios/condominios-visao-listagem-tabs";
import { inadimplenciaDebitoRowClassName } from "@/components/ui/list-group-accordion";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import {
  ResponsiveTable,
  Table,
  TableActionsButton,
  TableActionsCell,
  TableBody,
  TableCell,
  TableDataBar,
  TableEmpty,
  TableHead,
  TableHeader,
  TableMobileCard,
  TableMobileCardHeader,
  TableMobileEmpty,
  TableMobileList,
  TableMobileTitle,
  TableRow,
  type TableExportFormat,
  type TableSortDirection,
} from "@/components/ui/table";
import { exportarCsv, exportarExcel, exportarPdf } from "@/lib/exportar";
import { useToast } from "@/components/ui/toast";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import {
  condominioAtendeAdvogado,
  escopoCondominios,
  unidadesDosCondominiosNoEscopo,
  opcoesAdvogadosResponsaveis,
  rotuloAdvogadosCondominio,
  statusCondominio,
  hojeIso,
  type Condominio,
} from "@/data/catalogo";
import { issuedAmountForMonth, mergeIssuedAmount, parseIssuedAmountInput } from "@/lib/condominios/issued-amounts";
import {
  buscarCep,
  CEP_TIMEOUT_MS,
  complementoCadastroDeEnderecoCep,
  digitosCep,
  formatarCep,
} from "@/lib/cep";
import { formatarCnpjInput } from "@/lib/documento-input";
import { garantirCondominiosPersistidosNoServidor } from "@/lib/condominios/issued-amounts";
import {
  DEFAULT_DELINQUENCY_TRACKING_DAYS,
  parseDelinquencyTrackingDaysInput,
  resolveDelinquencyTrackingDays,
} from "@/lib/inadimplencia/delinquency-tracking";
import { useAuth } from "@/context/auth-context";
import { useCadastros, useCadastrosStatus } from "@/context/cadastros-context";
import { useDebitosIncrementais } from "@/hooks/use-debitos-incrementais";
import { usePermissao } from "@/hooks/use-permissao";
import { contatoResponsavelDaUnidade } from "@/lib/contato-responsavel";

const etapasCondominio = ["Dados", "Endereço", "Observação"] as const;

const condominiosMobileDataBarClassName =
  "grid w-full grid-cols-2 gap-sm [&>button]:min-h-11 [&>button]:w-full [&>button]:justify-center [&>button]:text-label-md";

const estados = [
  "AC",
  "AL",
  "AP",
  "AM",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MT",
  "MS",
  "MG",
  "PA",
  "PB",
  "PR",
  "PE",
  "PI",
  "RJ",
  "RN",
  "RS",
  "RO",
  "RR",
  "SC",
  "SP",
  "SE",
  "TO",
] as const;

type SortKey =
  | "nome"
  | "administradora"
  | "cidade"
  | "advogado"
  | "unidades"
  | "status"
  | "delinquencyTrackingDays";

type VisaoListagem = "cidade" | "geral";

function DetalheCampo({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-xs">
      <p className="text-label-md text-on-surface-variant">{label}</p>
      <p className="text-body-md text-on-surface">{value.trim() ? value : "—"}</p>
    </div>
  );
}

const formularioVazio: Omit<Condominio, "id"> = {
  nome: "",
  identificadorExterno: "",
  cnpjCredor: "",
  status: "Ativo",
  advogados: [],
  administradora: "",
  cep: "",
  logradouro: "",
  numero: "",
  complemento: "",
  cidade: "",
  estado: "",
  observacao: "",
  delinquencyTrackingDays: null,
  issuedAmountsByMonth: {},
};

export default function CondominiosPage() {
  const { toast } = useToast();
  const { pode } = usePermissao();
  const podeImportar = pode("importacoes", "criar");
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const formId = useId();
  const importacaoWizardRef = useRef<ImportacaoWizardHandle>(null);
  const cadastros = useCadastros();
  const { refetch } = useCadastrosStatus();
  const userIdEscopo = user?.userId;
  const opcoesAdvogados = opcoesAdvogadosResponsaveis(cadastros);
  const condominios = useMemo(
    () => (userIdEscopo == null ? [] : escopoCondominios(cadastros, userIdEscopo)),
    [cadastros, userIdEscopo],
  );
  useDebitosIncrementais(condominios.map((item) => item.id));
  const unidadesEscopo = useMemo(
    () => (userIdEscopo == null ? [] : unidadesDosCondominiosNoEscopo(cadastros, userIdEscopo)),
    [cadastros, userIdEscopo],
  );
  const unidadesPorCondominio = new Map<number, number>();
  for (const unidade of unidadesEscopo) {
    unidadesPorCondominio.set(unidade.condominioId, (unidadesPorCondominio.get(unidade.condominioId) ?? 0) + 1);
  }
  const contarUnidades = (condominioId: number) => unidadesPorCondominio.get(condominioId) ?? 0;
  const [search, setSearch] = useState("");
  const [administradora, setAdministradora] = useState("todas");
  const [cidade, setCidade] = useState("todas");
  const [lawyer, setLawyer] = useState("todos");
  const [situacao, setSituacao] = useState("Ativo");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [appliedAdministradora, setAppliedAdministradora] = useState("todas");
  const [appliedCidade, setAppliedCidade] = useState("todas");
  const [appliedLawyer, setAppliedLawyer] = useState("todos");
  const [appliedSituacao, setAppliedSituacao] = useState("Ativo");
  const [sortKey, setSortKey] = useState<SortKey>("nome");
  const [sortDirection, setSortDirection] = useState<Exclude<TableSortDirection, "none">>("asc");
  const [page, setPage] = useState(1);
  const [visao, setVisao] = useState<VisaoListagem>("geral");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [statusTarget, setStatusTarget] = useState<Condominio | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Condominio | null>(null);
  const [step, setStep] = useState(0);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [detalheId, setDetalheId] = useState<number | null>(null);
  const [form, setForm] = useState(formularioVazio);
  const [issuedAmountMonth, setIssuedAmountMonth] = useState(() => hojeIso().slice(0, 7));
  const [issuedAmountInput, setIssuedAmountInput] = useState("");
  const [errors, setErrors] = useState<
    Partial<
      Record<
        "nome" | "advogados" | "identificadorExterno" | "cnpjCredor" | "delinquencyTrackingDays" | "issuedAmount" | "bairro",
        string
      >
    >
  >({});
  const [buscandoCep, setBuscandoCep] = useState(false);
  const [cepErro, setCepErro] = useState("");
  const [enderecoLiberado, setEnderecoLiberado] = useState(false);
  const ultimoCepBuscado = useRef("");
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    const digitos = digitosCep(form.cep);
    const editando = editingId !== null;
    if (digitos.length !== 8) {
      if (ultimoCepBuscado.current !== "") {
        ultimoCepBuscado.current = "";
        setBuscandoCep(false);
        setCepErro("");
        // Na edição, não trava nem apaga o endereço só porque o CEP ficou incompleto.
        if (!editando) {
          setEnderecoLiberado(false);
          setForm((current) => ({
            ...current,
            logradouro: "",
            complemento: "",
            cidade: "",
            estado: "",
          }));
        }
      }
      return;
    }

    if (digitos === ultimoCepBuscado.current) return;

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), CEP_TIMEOUT_MS);
    let ativo = true;
    setBuscandoCep(true);
    setCepErro("");
    if (!editando) {
      setEnderecoLiberado(false);
    }

    buscarCep(digitos, controller.signal)
      .then((endereco) => {
        if (!ativo) return;
        ultimoCepBuscado.current = digitos;
        setForm((current) => {
          const bairroCep = complementoCadastroDeEnderecoCep(endereco);
          return {
            ...current,
            logradouro: endereco.logradouro,
            complemento: bairroCep || current.complemento,
            cidade: endereco.cidade,
            estado: endereco.estado,
          };
        });
        setEnderecoLiberado(true);
      })
      .catch((error: unknown) => {
        if (!ativo) return;
        const abortou = error instanceof DOMException && error.name === "AbortError";
        setCepErro(
          abortou
            ? "A consulta do CEP excedeu 6 segundos."
            : error instanceof Error && error.message === "CEP não encontrado."
              ? error.message
              : "Não foi possível consultar o CEP.",
        );
        setEnderecoLiberado(true);
      })
      .finally(() => {
        if (!ativo) return;
        window.clearTimeout(timeout);
        setBuscandoCep(false);
      });

    return () => {
      ativo = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [editingId, form.cep]);

  const administradoras = [...new Set(condominios.map((item) => item.administradora.trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, "pt-BR"),
  );
  const cidades = [...new Set(condominios.map((item) => item.cidade.trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, "pt-BR"),
  );
  const query = appliedSearch.trim().toLocaleLowerCase("pt-BR");
  const visible = condominios
    .filter((item) => {
      const matchesAdministradora = appliedAdministradora === "todas" || item.administradora.trim() === appliedAdministradora;
      const matchesCidade = appliedCidade === "todas" || item.cidade.trim() === appliedCidade;
      const matchesLawyer = appliedLawyer === "todos" || condominioAtendeAdvogado(item, appliedLawyer);
      const matchesSituacao = appliedSituacao === "todos" || item.status === appliedSituacao;
      const haystack =
        `${item.nome} ${item.identificadorExterno} ${item.cidade} ${item.administradora}`.toLocaleLowerCase("pt-BR");
      return (
        matchesAdministradora &&
        matchesCidade &&
        matchesLawyer &&
        matchesSituacao &&
        (query.length === 0 || haystack.includes(query))
      );
    })
    .sort((a, b) => {
      const factor = sortDirection === "asc" ? 1 : -1;
      if (sortKey === "unidades") {
        return (contarUnidades(a.id) - contarUnidades(b.id)) * factor;
      }
      if (sortKey === "delinquencyTrackingDays") {
        return (resolveDelinquencyTrackingDays(a) - resolveDelinquencyTrackingDays(b)) * factor;
      }
      const left =
        sortKey === "administradora"
          ? a.administradora
          : sortKey === "cidade"
            ? a.cidade
            : sortKey === "advogado"
              ? rotuloAdvogadosCondominio(a)
              : sortKey === "status"
                ? a.status
                : a.nome;
      const right =
        sortKey === "administradora"
          ? b.administradora
          : sortKey === "cidade"
            ? b.cidade
            : sortKey === "advogado"
              ? rotuloAdvogadosCondominio(b)
              : sortKey === "status"
                ? b.status
                : b.nome;
      return left.localeCompare(right, "pt-BR") * factor;
    });

  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageRows = visible.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const gruposCidade = useMemo(() => agruparCondominiosPorCidade(visible), [visible]);

  const ativos = visible.filter((item) => item.status === "Ativo").length;
  const unidadesComDebitoAberto = new Set(
    cadastros.debitos
      .filter((item) => item.status === "Pendente" || item.status === "Vencido")
      .map((item) => item.unidadeId),
  );
  const inadimplentes = visible.filter((item) =>
    unidadesEscopo.some((u) => u.condominioId === item.id && unidadesComDebitoAberto.has(u.id)),
  ).length;
  const comEndereco = visible.filter((item) => item.cidade.trim().length > 0).length;

  function condominioComInadimplencia(item: Condominio) {
    return unidadesEscopo.some((u) => u.condominioId === item.id && unidadesComDebitoAberto.has(u.id));
  }

  function celulaAdvogados(item: Condominio) {
    if (item.advogados.length === 0) return <span className="text-on-surface-variant">—</span>;
    const [principal, ...demais] = item.advogados;
    const detalhe = demais.length > 0 ? demais.join(", ") : "";
    return (
      <div className="min-w-0 text-left">
        <p className="truncate text-on-surface">{principal}</p>
        {detalhe ? <p className="truncate text-body-sm text-on-surface-variant">{detalhe}</p> : null}
      </div>
    );
  }

  function celulaInadimplencia(item: Condominio) {
    if (condominioComInadimplencia(item)) {
      return <Badge variant="error">Inadimplente</Badge>;
    }
    return <Badge variant="success">Em dia</Badge>;
  }

  function celulaPrazoInadimplencia(item: Condominio) {
    const dias = resolveDelinquencyTrackingDays(item);
    const usaPadrao = item.delinquencyTrackingDays == null;
    const dicaPrazo = usaPadrao
      ? `Prazo padrão (${DEFAULT_DELINQUENCY_TRACKING_DAYS} dias)`
      : "Prazo configurado para o condomínio";

    return (
      <div className="flex items-center justify-between gap-xs">
        <span className="tabular-nums text-on-surface">{dias} dias</span>
        <button
          type="button"
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-on-surface-variant transition-colors hover:bg-surface-subtle hover:text-on-surface focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass"
          title={dicaPrazo}
          aria-label={`Consultar prazo de inadimplência de ${item.nome}`}
          onClick={() => setDetalheId(item.id)}
        >
          <Icon icon={ChevronRight} size="sm" />
        </button>
      </div>
    );
  }
  const metricValor = (n: number) => String(n).padStart(2, "0");
  const detalhe = detalheId === null ? null : (condominios.find((item) => item.id === detalheId) ?? null);
  const unidadesDoDetalhe = detalhe ? unidadesEscopo.filter((item) => item.condominioId === detalhe.id) : [];

  function subtituloUnidadeNoDetalhe(unidadeId: number, tipo: string) {
    const nomeResp = contatoResponsavelDaUnidade(cadastros, unidadeId).nome.trim();
    return [nomeResp || "Sem responsável", tipo].filter((parte) => parte.trim()).join(" · ");
  }

  function directionFor(key: SortKey): TableSortDirection {
    return sortKey === key ? sortDirection : "none";
  }

  function handleSort(key: SortKey) {
    if (sortKey !== key) {
      setSortKey(key);
      setSortDirection("asc");
      return;
    }
    if (sortDirection === "asc") {
      setSortDirection("desc");
      return;
    }
    setSortKey("nome");
    setSortDirection("asc");
  }

  function handleApply() {
    setAppliedSearch(search);
    setAppliedAdministradora(administradora);
    setAppliedCidade(cidade);
    setAppliedLawyer(lawyer);
    setAppliedSituacao(situacao);
    setPage(1);
  }

  function handleClear() {
    setSearch("");
    setAdministradora("todas");
    setCidade("todas");
    setLawyer("todos");
    setSituacao("Ativo");
    setAppliedSearch("");
    setAppliedAdministradora("todas");
    setAppliedCidade("todas");
    setAppliedLawyer("todos");
    setAppliedSituacao("Ativo");
    setPage(1);
  }

  function openCreate() {
    ultimoCepBuscado.current = "";
    setBuscandoCep(false);
    setCepErro("");
    setEnderecoLiberado(false);
    setEditingId(null);
    setForm(formularioVazio);
    const mes = hojeIso().slice(0, 7);
    setIssuedAmountMonth(mes);
    setIssuedAmountInput("");
    setErrors({});
    setStep(0);
    setSheetOpen(true);
  }

  function openEdit(item: Condominio) {
    const digitos = digitosCep(item.cep);
    const enderecoJaInformado = Boolean(
      item.logradouro || item.cidade || item.estado || item.numero || item.complemento,
    );
    // Com endereço já salvo, não refetcha ViaCEP ao abrir. Sem endereço, consulta o CEP e preenche.
    // Em ambos os casos os campos ficam editáveis (não dependem mais do unlock do CEP).
    ultimoCepBuscado.current = enderecoJaInformado && digitos.length === 8 ? digitos : "";
    setBuscandoCep(false);
    setCepErro("");
    setEnderecoLiberado(true);
    setEditingId(item.id);
    setForm({
      nome: item.nome,
      identificadorExterno: item.identificadorExterno,
      cnpjCredor: item.cnpjCredor,
      status: item.status,
      advogados: [...item.advogados],
      administradora: item.administradora,
      cep: formatarCep(item.cep),
      logradouro: item.logradouro,
      numero: item.numero,
      complemento: item.complemento,
      cidade: item.cidade,
      estado: item.estado,
      observacao: item.observacao,
      delinquencyTrackingDays: item.delinquencyTrackingDays,
      issuedAmountsByMonth: { ...(item.issuedAmountsByMonth ?? {}) },
    });
    const mes = hojeIso().slice(0, 7);
    setIssuedAmountMonth(mes);
    const atual = issuedAmountForMonth(item, mes);
    setIssuedAmountInput(atual == null ? "" : atual.toFixed(2));
    setErrors({});
    setStep(0);
    setSheetOpen(true);
  }

  function closeSheet() {
    const preenchido =
      form.advogados.length > 0 ||
      Object.entries(form).some(([key, value]) => {
        if (key === "advogados" || key === "status") return false;
        return String(value).trim() !== "";
      });
    if (preenchido) {
      setLeaveConfirmOpen(true);
      return;
    }
    setSheetOpen(false);
  }

  function confirmLeave() {
    setLeaveConfirmOpen(false);
    setStep(0);
    setSheetOpen(false);
  }

  async function confirmStatusChange() {
    if (!statusTarget) return;
    const proximoStatus = statusTarget.status === "Ativo" ? "Inativo" : "Ativo";
    const response = await fetch(`/api/condominios/${statusTarget.id}`, {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: proximoStatus }),
    });
    const body = (await response.json()) as { condominio?: Condominio; error?: string };
    if (!response.ok || !body.condominio) {
      toast({
        variant: "error",
        title: "Erro ao alterar situação",
        description: body.error ?? "Não foi possível atualizar o condomínio.",
      });
      return;
    }
    void refetch()
    if (editingId === statusTarget.id) {
      setForm((current) => ({ ...current, status: proximoStatus }));
    }
    toast({
      variant: "success",
      title: proximoStatus === "Inativo" ? "Condomínio inativado" : "Condomínio reativado",
      description:
        proximoStatus === "Inativo"
          ? "Unidades, débitos e atendimentos permanecem consultáveis."
          : "O condomínio volta a aparecer nas rotinas operacionais ativas.",
    });
    setStatusTarget(null);
  }

  function verUnidades(item: Condominio) {
    router.push(`/unidades?condominio=${item.id}`);
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    const response = await fetch(`/api/condominios/${deleteTarget.id}`, {
      method: "DELETE",
      credentials: "same-origin",
    });
    const payload = (await response.json()) as { error?: string };
    if (!response.ok) {
      toast({
        variant: "error",
        title: "Não foi possível excluir",
        description: payload.error ?? "Verifique permissões ou histórico do condomínio.",
      });
      setDeleteTarget(null);
      return;
    }
    void refetch()
    if (editingId === deleteTarget.id) {
      setSheetOpen(false);
      setLeaveConfirmOpen(false);
    }
    if (detalheId === deleteTarget.id) setDetalheId(null);
    toast({ variant: "success", title: "Condomínio excluído" });
    setDeleteTarget(null);
  }

  function acoes(item: Condominio) {
    const lista = [];
    if (pode("condominios", "ler")) {
      lista.push({ label: "Consultar", icon: Eye, onSelect: () => setDetalheId(item.id) });
      if (pode("unidades", "ler")) {
        lista.push({ label: "Ver unidades", icon: DoorOpen, onSelect: () => verUnidades(item) });
      }
    }
    if (pode("condominios", "editar")) {
      lista.push({ label: "Editar condomínio", icon: Pencil, onSelect: () => openEdit(item) });
      if (item.status === "Ativo") {
        lista.push({
          label: "Inativar",
          icon: CircleOff,
          destructive: true,
          onSelect: () => setStatusTarget(item),
        });
      } else {
        lista.push({ label: "Reativar", icon: RotateCcw, onSelect: () => setStatusTarget(item) });
      }
    }
    if (pode("condominios", "excluir")) {
      lista.push({
        label: "Excluir",
        icon: Trash2,
        destructive: true,
        onSelect: () => setDeleteTarget(item),
      });
    }
    return lista;
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pode("condominios", editingId === null ? "criar" : "editar")) return;
    const nome = form.nome.trim();
    const identificadorExterno = form.identificadorExterno.trim();
    const cnpjCredor = form.cnpjCredor.trim();
    const nextErrors: Partial<
      Record<
        "nome" | "advogados" | "identificadorExterno" | "cnpjCredor" | "delinquencyTrackingDays" | "issuedAmount" | "bairro",
        string
      >
    > = {};

    if (!nome) {
      nextErrors.nome = "Informe o nome do condomínio.";
    }

    if (form.advogados.length === 0) {
      nextErrors.advogados = "Selecione ao menos um advogado responsável.";
    }

    if (identificadorExterno) {
      const duplicado = cadastros.condominios.some(
        (item) =>
          item.id !== editingId &&
          item.identificadorExterno.trim().toLocaleLowerCase("pt-BR") ===
            identificadorExterno.toLocaleLowerCase("pt-BR"),
      );
      if (duplicado) {
        nextErrors.identificadorExterno = "Já existe um condomínio com este identificador.";
      }
    }

    if (cnpjCredor) {
      const digitos = cnpjCredor.replace(/\D/g, "");
      if (digitos.length !== 14) {
        nextErrors.cnpjCredor = "Informe um CNPJ válido com 14 dígitos.";
      }
    }

    const prazoInput =
      form.delinquencyTrackingDays == null ? "" : String(form.delinquencyTrackingDays);
    const prazoParsed = parseDelinquencyTrackingDaysInput(prazoInput);
    if (!prazoParsed.ok) {
      nextErrors.delinquencyTrackingDays = prazoParsed.message;
    }

    const emitidoParsed = parseIssuedAmountInput(issuedAmountInput);
    if (!emitidoParsed.ok) {
      nextErrors.issuedAmount = emitidoParsed.message;
    }

    if (step < etapasCondominio.length - 1) {
      if (step === 0) {
        setErrors(nextErrors);
        if (Object.keys(nextErrors).length > 0) return;
      }
      if (step === 1 && nextErrors.cnpjCredor) {
        setErrors(nextErrors);
        return;
      }
      setStep(step + 1);
      return;
    }

    const enderecoInformado =
      form.logradouro.trim() || form.cidade.trim() || digitosCep(form.cep).length === 8;
    if (enderecoInformado && !form.complemento.trim()) {
      nextErrors.bairro = "Informe o bairro. Se o CEP não trouxe, preencha manualmente.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      if (nextErrors.bairro) setStep(1);
      else if (nextErrors.cnpjCredor) setStep(1);
      else setStep(0);
      return;
    }

    const saved: Omit<Condominio, "id"> = {
      ...form,
      nome,
      identificadorExterno,
      cnpjCredor,
      advogados: [...form.advogados],
      administradora: form.administradora.trim(),
      cep: form.cep.trim(),
      logradouro: form.logradouro.trim(),
      numero: form.numero.trim(),
      complemento: form.complemento.trim(),
      cidade: form.cidade.trim(),
      estado: form.estado.trim(),
      observacao: form.observacao.trim(),
      delinquencyTrackingDays: prazoParsed.ok ? prazoParsed.value : null,
      issuedAmountsByMonth: emitidoParsed.ok
        ? mergeIssuedAmount(form.issuedAmountsByMonth, issuedAmountMonth, emitidoParsed.value)
        : (form.issuedAmountsByMonth ?? {}),
    };

    setSalvando(true);
    try {
      const url = editingId === null ? "/api/condominios" : `/api/condominios/${editingId}`;
      const method = editingId === null ? "POST" : "PATCH";
      const payload = editingId === null ? { ...saved, status: "Ativo" as const } : saved;
      const response = await fetch(url, {
        method,
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await response.json()) as { condominio?: Condominio; error?: string };
      if (!response.ok || !body.condominio) {
        const msg = body.error ?? "Não foi possível salvar o condomínio.";
        toast({
          variant: "error",
          title: editingId === null ? "Erro ao cadastrar" : "Erro ao atualizar",
          description: msg,
        });
        const msgLower = msg.toLocaleLowerCase("pt-BR");
        if (msgLower.includes("identificador")) {
          setErrors({ identificadorExterno: msg });
          setStep(0);
        } else if (msgLower.includes("nome")) {
          setErrors({ nome: msg });
          setStep(0);
        } else if (msgLower.includes("advogado")) {
          setErrors({ advogados: msg });
          setStep(0);
        } else if (msgLower.includes("prazo")) {
          setErrors({ delinquencyTrackingDays: msg });
          setStep(0);
        }
        return;
      }
      void refetch()
      toast({
        variant: "success",
        title: editingId === null ? "Condomínio cadastrado" : "Condomínio atualizado",
      });
      setSheetOpen(false);
    } catch {
      toast({
        variant: "error",
        title: "Erro ao salvar",
        description: "Falha de comunicação com o servidor. Verifique se o sistema está em execução e tente de novo.",
      });
    } finally {
      setSalvando(false);
    }
  }

  const colunasExportacao = [
    "Nome",
    "Identificador",
    "Situação",
    "Cidade",
    "Estado",
    "Administradora",
    "Advogados",
    "Unidades",
    "CEP",
    "Logradouro",
    "Número",
    "Complemento",
    "Observação",
    "Prazo inadimplência (dias)",
  ] as const;

  function linhasExportacao() {
    return visible.map((item) => [
      item.nome,
      item.identificadorExterno,
      item.status,
      item.cidade,
      item.estado,
      item.administradora,
      rotuloAdvogadosCondominio(item),
      String(contarUnidades(item.id)),
      item.cep,
      item.logradouro,
      item.numero,
      item.complemento,
      item.observacao,
      String(resolveDelinquencyTrackingDays(item)),
    ]);
  }

  function abrirImportacao() {
    importacaoWizardRef.current?.abrir("condominios");
  }

  function aoExportar(formato: TableExportFormat) {
    if (visible.length === 0) {
      toast({
        variant: "info",
        title: "Nada para exportar",
        description: "Ajuste os filtros ou cadastre condomínios na carteira.",
      });
      return;
    }
    const linhas = linhasExportacao();
    const colunas = [...colunasExportacao];
    const arquivoBase = `condominios-${new Date().toISOString().slice(0, 10)}`;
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
    const abriu = exportarPdf("Condomínios", `${arquivoBase}.html`, [
      { titulo: "Carteira (filtros aplicados)", colunas, linhas },
    ]);
    if (abriu) {
      toast({ variant: "success", title: "PDF", description: "Use imprimir ou salvar como PDF no navegador." });
    } else {
      toast({
        variant: "info",
        title: "Relatório baixado",
        description: "Abra o arquivo HTML e use imprimir para salvar em PDF.",
      });
    }
  }

  const emptyState = (
    <EmptyState
      icon={<Icon icon={Building2} size="lg" />}
      title={condominios.length === 0 ? "Nenhum condomínio na carteira" : "Nenhum condomínio encontrado"}
      description={
        condominios.length === 0
          ? "Cadastre o primeiro condomínio atendido pelo escritório."
          : "Ajuste os filtros ou cadastre um condomínio."
      }
      action={
        pode("condominios", "criar") ? (
          <Button size="sm" onClick={openCreate}>
            <Icon icon={Plus} size="sm" />
            Novo
          </Button>
        ) : undefined
      }
    />
  );

  const desktopTableCidade = (
    <CondominiosPorCidadeLista
      grupos={gruposCidade}
      emptyState={emptyState}
      variante="desktop"
      contarUnidades={contarUnidades}
      rotuloAdvogados={rotuloAdvogadosCondominio}
      acoes={acoes}
    />
  );

  const mobileTableCidade = (
    <CondominiosPorCidadeLista
      grupos={gruposCidade}
      emptyState={emptyState}
      variante="mobile"
      contarUnidades={contarUnidades}
      rotuloAdvogados={rotuloAdvogadosCondominio}
      acoes={acoes}
    />
  );

  const desktopTable = (
    <Table aria-label="Condomínios" showExport={false} fitContainer>
      <colgroup>
        <col className="w-[15%]" />
        <col className="w-[11%]" />
        <col className="w-[13%]" />
        <col className="w-[8%]" />
        <col className="w-[10%]" />
        <col className="w-[12%]" />
        <col className="w-[13%]" />
        <col className="w-[5.5rem]" />
        <col className="w-[4.5rem]" />
      </colgroup>
      <TableHeader>
        <TableRow className="border-border-subtle/50 hover:bg-transparent">
          <TableHead sortable sortDirection={directionFor("nome")} onSort={() => handleSort("nome")}>
            Condomínio
          </TableHead>
          <TableHead sortable sortDirection={directionFor("cidade")} onSort={() => handleSort("cidade")}>
            Cidade
          </TableHead>
          <TableHead sortable sortDirection={directionFor("advogado")} onSort={() => handleSort("advogado")}>
            Advogado responsável
          </TableHead>
          <TableHead sortable sortDirection={directionFor("status")} onSort={() => handleSort("status")}>
            Situação
          </TableHead>
          <TableHead>Inadimplência</TableHead>
          <TableHead
            className="w-36"
            sortable
            sortDirection={directionFor("delinquencyTrackingDays")}
            onSort={() => handleSort("delinquencyTrackingDays")}
          >
            Prazo de inadimplência
          </TableHead>
          <TableHead
            sortable
            sortDirection={directionFor("administradora")}
            onSort={() => handleSort("administradora")}
          >
            Administradora
          </TableHead>
          <TableHead
            align="right"
            className="w-[5.5rem]"
            sortable
            sortDirection={directionFor("unidades")}
            onSort={() => handleSort("unidades")}
          >
            Unidades
          </TableHead>
          <TableHead actions />
        </TableRow>
      </TableHeader>
      <TableBody>
        {visible.length === 0 ? (
          <TableEmpty colSpan={9}>{emptyState}</TableEmpty>
        ) : (
          pageRows.map((item) => (
            <TableRow key={item.id} className={inadimplenciaDebitoRowClassName}>
              <TableCell className="max-w-0 font-medium">
                <div className="flex min-w-0 items-center gap-sm">
                  <span
                    className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-subtle text-on-surface-variant"
                    aria-hidden="true"
                  >
                    <Icon icon={Building2} size="sm" />
                  </span>
                  <span className="min-w-0 truncate">{item.nome}</span>
                </div>
              </TableCell>
              <TableCell className="max-w-0">
                {item.cidade.trim() ? (
                  <div className="flex min-w-0 items-center justify-start gap-sm">
                    <Icon icon={MapPin} size="sm" className="shrink-0 text-on-surface-variant" aria-hidden="true" />
                    <span className="min-w-0 truncate">{item.cidade}</span>
                  </div>
                ) : (
                  <span className="text-on-surface-variant">—</span>
                )}
              </TableCell>
              <TableCell className="max-w-0 truncate">{celulaAdvogados(item)}</TableCell>
              <TableCell>
                <Badge variant={item.status === "Ativo" ? "success" : "secondary"}>{item.status}</Badge>
              </TableCell>
              <TableCell>{celulaInadimplencia(item)}</TableCell>
              <TableCell>{celulaPrazoInadimplencia(item)}</TableCell>
              <TableCell className="max-w-0">
                {item.administradora.trim() ? (
                  <div className="flex min-w-0 items-center justify-start gap-sm">
                    <Icon icon={Briefcase} size="sm" className="shrink-0 text-on-surface-variant" aria-hidden="true" />
                    <span className="min-w-0 truncate">{item.administradora}</span>
                  </div>
                ) : (
                  <span className="text-on-surface-variant">—</span>
                )}
              </TableCell>
              <TableCell align="right" className="whitespace-nowrap tabular-nums">
                {contarUnidades(item.id)}
              </TableCell>
              <TableActionsCell label={`Ações de ${item.nome}`} actions={acoes(item)} />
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
      <TableMobileList aria-label="Condomínios">
        {pageRows.map((item, index) => (
          <TableMobileCard key={item.id}>
            <TableMobileCardHeader>
              <span
                className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-surface-subtle text-on-surface-variant"
                aria-hidden="true"
              >
                <Icon icon={Building2} size="sm" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-start justify-between gap-x-sm gap-y-xs">
                  <TableMobileTitle className="min-w-0 flex-1 text-body-md font-semibold leading-snug">
                    {item.nome}
                  </TableMobileTitle>
                  <span className="shrink-0 rounded-full border border-border-subtle bg-surface-subtle px-2 py-0.5 text-body-sm tabular-nums text-on-surface-variant">
                    {index + 1 + (currentPage - 1) * PAGE_SIZE} de {visible.length}
                  </span>
                </div>
                <p className="mt-xs truncate text-body-sm text-on-surface-variant">
                  {item.cidade.trim() || "Sem cidade cadastrada"}
                </p>
              </div>
              <TableActionsButton label={`Ações de ${item.nome}`} actions={acoes(item)} />
            </TableMobileCardHeader>
            <div className="mt-sm flex flex-col gap-sm border-t border-border-subtle/30 pt-sm">
              <div className="min-w-0">
                <p className="text-label-sm uppercase text-on-surface-variant">Advogado responsável</p>
                {celulaAdvogados(item)}
              </div>
              <div className="flex items-start justify-between gap-md border-t border-border-subtle/30 pt-sm">
                <div className="min-w-0">
                  <p className="text-label-sm uppercase text-on-surface-variant">Inadimplência</p>
                  <div className="mt-xs">{celulaInadimplencia(item)}</div>
                  <p className="mt-sm text-label-sm uppercase text-on-surface-variant">Prazo de inadimplência</p>
                  <div className="mt-xs">{celulaPrazoInadimplencia(item)}</div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-xs">
                  <Badge variant={item.status === "Ativo" ? "success" : "secondary"}>{item.status}</Badge>
                  <span className="text-body-sm tabular-nums text-on-surface-variant">
                    {contarUnidades(item.id)} unidade{contarUnidades(item.id) === 1 ? "" : "s"}
                  </span>
                </div>
              </div>
            </div>
          </TableMobileCard>
        ))}
      </TableMobileList>
    );

  return (
    <WorkspaceShell>
        <PageHeader
          icon={Building2}
          title="Condomínios"
          description="Condomínios da carteira e situação de cada um."
          className="max-md:py-sm max-md:[&_h1]:leading-tight max-md:[&_p]:leading-snug"
          actions={
            pode("condominios", "criar") ? (
              <Button size="md" onClick={openCreate}>
                <Icon icon={Plus} size="sm" />
                Novo
              </Button>
            ) : undefined
          }
        />
        <PageContent className="max-md:gap-md max-md:py-md">
          {authLoading ? (
            <SkeletonListPage metrics={4} rows={8} cols={6} label="Carregando condomínios" />
          ) : (
          <>
          <section aria-label="Resumo de condomínios">
            <div className="grid grid-cols-1 gap-sm min-[480px]:grid-cols-2 min-[768px]:hidden">
              <KpiMobileCard
                rotulo="Total de condomínios"
                valor={metricValor(visible.length)}
                icon={Building2}
                destaque
              />
              <KpiMobileCard rotulo="Ativos" valor={metricValor(ativos)} icon={CheckCircle2} />
              <KpiMobileCard rotulo="Inadimplentes" valor={metricValor(inadimplentes)} icon={Receipt} />
              <KpiMobileCard rotulo="Com endereço" valor={metricValor(comEndereco)} icon={MapPin} />
            </div>
            <div className="hidden grid-cols-1 gap-md min-[768px]:grid min-[768px]:grid-cols-2 min-[1024px]:grid-cols-4">
              <CardMetric
                accent="primary"
                iconClassName="bg-primary-fixed/50 text-primary-container"
                icon={<Icon icon={Building2} size="md" className="text-primary-container" />}
                rotulo="Total de condomínios"
                valor={metricValor(visible.length)}
              />
              <CardMetric
                accent="brass"
                iconClassName="bg-gold-subtle text-brass"
                icon={<Icon icon={CheckCircle2} size="md" className="text-brass" />}
                rotulo="Ativos"
                valor={metricValor(ativos)}
              />
              <CardMetric
                accent="critical"
                iconClassName="bg-error-container text-status-critical"
                icon={<Icon icon={Receipt} size="md" className="text-status-critical" />}
                rotulo="Inadimplentes"
                valor={metricValor(inadimplentes)}
              />
              <CardMetric
                accent="tertiary"
                iconClassName="bg-tertiary-fixed/40 text-tertiary-container"
                icon={<Icon icon={MapPin} size="md" className="text-tertiary-container" />}
                rotulo="Com endereço"
                valor={metricValor(comEndereco)}
              />
            </div>
          </section>

          <FiltrosSection>
            <FilterBar
              searchValue={search}
              onSearchChange={setSearch}
              searchPlaceholder="Buscar condomínio..."
              onApply={handleApply}
              onClear={handleClear}
              fields={[
                {
                  id: "administradora",
                  label: "Administradora",
                  value: administradora,
                  onChange: setAdministradora,
                  options: [
                    { value: "todas", label: "Todas" },
                    ...administradoras.map((nome) => ({ value: nome, label: nome })),
                  ],
                },
                {
                  id: "cidade",
                  label: "Cidade",
                  value: cidade,
                  onChange: setCidade,
                  options: [
                    { value: "todas", label: "Todas" },
                    ...cidades.map((nome) => ({ value: nome, label: nome })),
                  ],
                },
                {
                  id: "advogado",
                  label: "Advogado responsável",
                  value: lawyer,
                  onChange: setLawyer,
                  options: [
                    { value: "todos", label: "Todos os advogados" },
                    ...opcoesAdvogados.map((nome) => ({ value: nome, label: nome })),
                  ],
                },
                {
                  id: "situacao",
                  label: "Situação",
                  value: situacao,
                  onChange: setSituacao,
                  options: [
                    { value: "todos", label: "Todos" },
                    ...statusCondominio.map((item) => ({ value: item, label: item })),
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
          defaultValue="geral"
          className="flex flex-col gap-md"
        >
          <div className="flex flex-col gap-sm border-b border-border-subtle min-[768px]:flex-row min-[768px]:items-end min-[768px]:justify-between">
            <CondominiosVisaoListagemTabs
              className="min-w-0 w-full flex-1"
              value={visao}
              onValueChange={(next) => {
                setVisao(next);
                setPage(1);
              }}
            />
            <TableDataBar
              className="hidden w-full shrink-0 justify-end pb-sm min-[768px]:flex min-[768px]:w-auto"
              onExport={aoExportar}
              onImport={abrirImportacao}
              showImport={podeImportar}
            />
            <TableDataBar
              className={`min-[768px]:hidden ${condominiosMobileDataBarClassName}`}
              onExport={aoExportar}
              onImport={abrirImportacao}
              showImport={podeImportar}
            />
          </div>

          <TabsContent value="cidade" className="flex flex-col gap-md !bg-transparent !p-0">
            <ResponsiveTable desktop={desktopTableCidade} mobile={mobileTableCidade} showExport={false} />
          </TabsContent>

          <TabsContent value="geral" className="flex flex-col gap-md !bg-transparent !p-0">
            <ResponsiveTable desktop={desktopTable} mobile={mobileTable} showExport={false} />
            {visible.length > 0 ? (
              <Pagination page={currentPage} total={visible.length} onPageChange={setPage} />
            ) : null}
          </TabsContent>
        </Tabs>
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
                  <Icon icon={Building2} size="md" />
                </SheetHeaderIcon>
                <SheetHeaderText>
                  <SheetTitle id={`${formId}-title`}>
                    {editingId === null ? "Novo condomínio" : "Editar condomínio"}
                  </SheetTitle>
                  <SheetDescription id={`${formId}-desc`}>
                    O cadastro é da administradora e vale para a palitagem e para os relatórios.
                  </SheetDescription>
                </SheetHeaderText>
              </SheetHeaderLead>
              <SheetClose />
            </SheetHeader>
            <SheetBody>
              <FormSteps steps={etapasCondominio} current={step} />
              {step === 0 ? (
                <>
                  <FormField label="Nome" htmlFor={`${formId}-nome`} required error={errors.nome}>
                    <Input
                      id={`${formId}-nome`}
                      icon={Building2}
                      value={form.nome}
                      invalid={Boolean(errors.nome)}
                      onChange={(event) => setForm((current) => ({ ...current, nome: event.target.value }))}
                    />
                  </FormField>
                  <FormField
                    label="Identificador externo"
                    htmlFor={`${formId}-identificador`}
                    error={errors.identificadorExterno}
                  >
                    <Input
                      id={`${formId}-identificador`}
                      icon={Hash}
                      value={form.identificadorExterno}
                      invalid={Boolean(errors.identificadorExterno)}
                      placeholder="Código da administradora ou integração"
                      onChange={(event) =>
                        setForm((current) => ({ ...current, identificadorExterno: event.target.value }))
                      }
                    />
                  </FormField>
                  <FormField label="Advogados responsáveis" required error={errors.advogados}>
                    <SheetPanel className="flex flex-col gap-md">
                      {opcoesAdvogados.map((nome) => (
                        <SheetToggleRow
                          key={nome}
                          label={nome}
                          htmlFor={`${formId}-adv-${nome}`}
                        >
                          <Switch
                            id={`${formId}-adv-${nome}`}
                            checked={form.advogados.includes(nome)}
                            onChange={(event) =>
                              setForm((current) => ({
                                ...current,
                                advogados: event.target.checked
                                  ? [...current.advogados, nome]
                                  : current.advogados.filter((item) => item !== nome),
                              }))
                            }
                          />
                        </SheetToggleRow>
                      ))}
                    </SheetPanel>
                  </FormField>
                  <FormField label="Administradora do condomínio" htmlFor={`${formId}-administradora`}>
                    <Input
                      id={`${formId}-administradora`}
                      icon={Briefcase}
                      value={form.administradora}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, administradora: event.target.value }))
                      }
                    />
                  </FormField>
                  <FormField
                    label="Prazo de inadimplência (dias)"
                    htmlFor={`${formId}-prazo-inadimplencia`}
                    error={errors.delinquencyTrackingDays}
                  >
                    <Input
                      id={`${formId}-prazo-inadimplencia`}
                      icon={Receipt}
                      inputMode="numeric"
                      min={1}
                      step={1}
                      placeholder={String(DEFAULT_DELINQUENCY_TRACKING_DAYS)}
                      value={form.delinquencyTrackingDays == null ? "" : String(form.delinquencyTrackingDays)}
                      invalid={Boolean(errors.delinquencyTrackingDays)}
                      onChange={(event) => {
                        const raw = event.target.value.trim();
                        setForm((current) => ({
                          ...current,
                          delinquencyTrackingDays: raw === "" ? null : Number(raw),
                        }));
                      }}
                    />
                    <SheetHelpText>
                      Opcional: vazio usa {DEFAULT_DELINQUENCY_TRACKING_DAYS} dias para o condomínio; não altera vencimentos.
                    </SheetHelpText>
                  </FormField>
                  <FormField label="Mês do valor emitido" htmlFor={`${formId}-mes-emitido`}>
                    <Input
                      id={`${formId}-mes-emitido`}
                      type="month"
                      value={issuedAmountMonth}
                      onChange={(event) => {
                        const mes = event.target.value;
                        setIssuedAmountMonth(mes);
                        const atual = issuedAmountForMonth(form, mes);
                        setIssuedAmountInput(atual == null ? "" : atual.toFixed(2));
                      }}
                    />
                  </FormField>
                  <FormField
                    label="Valor total emitido no mês"
                    htmlFor={`${formId}-valor-emitido`}
                    error={errors.issuedAmount}
                  >
                    <Input
                      id={`${formId}-valor-emitido`}
                      icon={Wallet}
                      inputMode="decimal"
                      placeholder="0,00"
                      value={issuedAmountInput}
                      invalid={Boolean(errors.issuedAmount)}
                      onChange={(event) => setIssuedAmountInput(event.target.value)}
                    />
                    <SheetHelpText>
                      Total cobrado no mês, incluindo o que já foi pago. Denominador do % de inadimplência (valor).
                    </SheetHelpText>
                  </FormField>
                </>
              ) : step === 1 ? (
                <>
                  <FormField label="CEP" htmlFor={`${formId}-cep`} error={cepErro}>
                    <Input
                      id={`${formId}-cep`}
                      icon={MapPin}
                      inputMode="numeric"
                      autoComplete="postal-code"
                      maxLength={9}
                      placeholder="00000-000"
                      value={form.cep}
                      invalid={Boolean(cepErro)}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, cep: formatarCep(event.target.value) }))
                      }
                    />
                  </FormField>
                  {buscandoCep ? <SheetHelpText>Buscando CEP…</SheetHelpText> : null}
                  {editingId === null && !enderecoLiberado && !buscandoCep ? (
                    <SheetHelpText>
                      Informe um CEP válido para preencher automaticamente, ou{" "}
                      <button
                        type="button"
                        className="text-label-md text-primary-container underline underline-offset-2"
                        onClick={() => setEnderecoLiberado(true)}
                      >
                        editar o endereço manualmente
                      </button>
                      .
                    </SheetHelpText>
                  ) : null}
                    <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-md">
                      <FormField label="Logradouro" htmlFor={`${formId}-logradouro`}>
                        <Input
                          id={`${formId}-logradouro`}
                          icon={MapPin}
                          placeholder="Ex.: Rua das Flores"
                          value={form.logradouro}
                          disabled={editingId === null && !enderecoLiberado}
                          onChange={(event) => setForm((current) => ({ ...current, logradouro: event.target.value }))}
                        />
                      </FormField>
                      <FormField label="Número" htmlFor={`${formId}-numero`}>
                        <Input
                          id={`${formId}-numero`}
                          icon={Hash}
                          placeholder="123"
                          value={form.numero}
                          disabled={editingId === null && !enderecoLiberado}
                          onChange={(event) => setForm((current) => ({ ...current, numero: event.target.value }))}
                        />
                      </FormField>
                    </div>
                    <FormField label="Bairro" htmlFor={`${formId}-complemento`} error={errors.bairro}>
                      <Input
                        id={`${formId}-complemento`}
                        icon={Hash}
                        placeholder="Ex.: Chácara São Cosme"
                        value={form.complemento}
                        invalid={Boolean(errors.bairro)}
                        disabled={editingId === null && !enderecoLiberado}
                        onChange={(event) => {
                          setErrors((current) => ({ ...current, bairro: undefined }));
                          setForm((current) => ({ ...current, complemento: event.target.value }));
                        }}
                      />
                    </FormField>
                    <div className="grid grid-cols-[minmax(0,1fr)_9rem] gap-md">
                      <FormField label="Cidade" htmlFor={`${formId}-cidade`}>
                        <Input
                          id={`${formId}-cidade`}
                          icon={MapPin}
                          placeholder="Ex.: São Paulo"
                          value={form.cidade}
                          disabled={editingId === null && !enderecoLiberado}
                          onChange={(event) => setForm((current) => ({ ...current, cidade: event.target.value }))}
                        />
                      </FormField>
                      <FormField label="Estado" htmlFor={`${formId}-estado`}>
                        <Select
                          id={`${formId}-estado`}
                          icon={MapPin}
                          value={form.estado}
                          disabled={editingId === null && !enderecoLiberado}
                          onChange={(event) => setForm((current) => ({ ...current, estado: event.target.value }))}
                        >
                          <option value="">Selecione</option>
                          {estados.map((sigla) => (
                            <option key={sigla} value={sigla}>
                              {sigla}
                            </option>
                          ))}
                        </Select>
                      </FormField>
                    </div>
                    <FormField
                      label="CNPJ do condomínio (credor)"
                      htmlFor={`${formId}-cnpj-credor`}
                      error={errors.cnpjCredor}
                    >
                      <Input
                        id={`${formId}-cnpj-credor`}
                        icon={Hash}
                        inputMode="numeric"
                        autoComplete="off"
                        maxLength={18}
                        placeholder="00.000.000/0000-00"
                        value={form.cnpjCredor}
                        invalid={Boolean(errors.cnpjCredor)}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            cnpjCredor: formatarCnpjInput(event.target.value),
                          }))
                        }
                      />
                      <SheetHelpText>
                        Usado automaticamente na geração de minutas no marcador [CREDOR_CNPJ].
                      </SheetHelpText>
                    </FormField>
                </>
              ) : (
                <FormField label="Observação" htmlFor={`${formId}-observacao`}>
                  <Textarea
                    icon={FileText}
                    id={`${formId}-observacao`}
                    value={form.observacao}
                    onChange={(event) => setForm((current) => ({ ...current, observacao: event.target.value }))}
                  />
                </FormField>
              )}
            </SheetBody>
            <SheetFooterForm
              onClose={closeSheet}
              saveDisabled={salvando}
              onBack={step > 0 ? () => setStep((current) => current - 1) : undefined}
              saveLabel={step < etapasCondominio.length - 1 ? "Continuar" : "Salvar"}
            />
          </SheetForm>
        </SheetContent>
      </Sheet>

      <Sheet
        open={detalhe !== null}
        onOpenChange={(open) => {
          if (!open) setDetalheId(null);
        }}
      >
        <SheetContent aria-labelledby={`${formId}-detalhe-title`} aria-describedby={`${formId}-detalhe-desc`}>
          {detalhe ? (
            <>
              <SheetHeader>
                <SheetHeaderLead>
                  <SheetHeaderIcon>
                    <Icon icon={Building2} size="md" />
                  </SheetHeaderIcon>
                  <SheetHeaderText>
                    <SheetTitle id={`${formId}-detalhe-title`}>{detalhe.nome}</SheetTitle>
                    <SheetDescription id={`${formId}-detalhe-desc`}>
                      Endereço, administradora e unidades deste condomínio.
                    </SheetDescription>
                  </SheetHeaderText>
                </SheetHeaderLead>
                <SheetClose />
              </SheetHeader>
              <SheetBody className="gap-lg">
                <div className="grid grid-cols-2 gap-md">
                  <DetalheCampo label="Situação" value={detalhe.status} />
                  <DetalheCampo label="Identificador" value={detalhe.identificadorExterno} />
                  <DetalheCampo label="Advogados responsáveis" value={rotuloAdvogadosCondominio(detalhe)} />
                  <DetalheCampo label="Administradora" value={detalhe.administradora} />
                  <DetalheCampo
                    label="Prazo de inadimplência"
                    value={`${resolveDelinquencyTrackingDays(detalhe)} dias${
                      detalhe.delinquencyTrackingDays == null ? ` (padrão ${DEFAULT_DELINQUENCY_TRACKING_DAYS})` : ""
                    }`}
                  />
                  <DetalheCampo
                    label={`Valor emitido (${hojeIso().slice(5, 7)}/${hojeIso().slice(0, 4)})`}
                    value={(() => {
                      const mes = hojeIso().slice(0, 7);
                      const informado = issuedAmountForMonth(detalhe, mes);
                      return informado == null
                        ? "—"
                        : informado.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
                    })()}
                  />
                </div>
                <div className="flex flex-col gap-md border-t border-border-subtle pt-lg">
                  <p className="text-label-lg text-on-surface">Endereço</p>
                  <div className="grid grid-cols-2 gap-md">
                    <DetalheCampo label="CEP" value={detalhe.cep} />
                    <DetalheCampo label="Número" value={detalhe.numero} />
                  </div>
                  <DetalheCampo label="Logradouro" value={detalhe.logradouro} />
                  <DetalheCampo label="Bairro" value={detalhe.complemento} />
                  <div className="grid grid-cols-2 gap-md">
                    <DetalheCampo label="Cidade" value={detalhe.cidade} />
                    <DetalheCampo label="Estado" value={detalhe.estado} />
                  </div>
                  <DetalheCampo label="CNPJ credor (minutas)" value={detalhe.cnpjCredor} />
                </div>
                <div className="border-t border-border-subtle pt-lg">
                  <DetalheCampo label="Observação" value={detalhe.observacao} />
                </div>
                <div className="flex flex-col gap-md border-t border-border-subtle pt-lg">
                  <p className="text-label-lg text-on-surface">Unidades</p>
                  {unidadesDoDetalhe.length === 0 ? (
                    <p className="text-body-sm text-on-surface-variant">Nenhuma unidade cadastrada neste condomínio.</p>
                  ) : (
                    unidadesDoDetalhe.map((unidade) => (
                      <div
                        key={unidade.id}
                        className="flex items-center justify-between gap-md border-b border-border-subtle pb-md last:border-0 last:pb-0"
                      >
                        <div className="min-w-0">
                          <p className="text-label-lg text-on-surface">{unidade.identificacao}</p>
                          <p className="text-body-sm text-on-surface-variant">
                            {subtituloUnidadeNoDetalhe(unidade.id, unidade.tipo)}
                          </p>
                        </div>
                        <p className="shrink-0 text-body-sm text-on-surface-variant">{unidade.status}</p>
                      </div>
                    ))
                  )}
                </div>
              </SheetBody>
              <SheetFooter>
                <Button type="button" variant="outline" onClick={() => setDetalheId(null)}>
                  Fechar
                </Button>
                {pode("condominios", "editar") ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      const alvo = detalhe;
                      setDetalheId(null);
                      openEdit(alvo);
                    }}
                  >
                    <Icon icon={Pencil} size="sm" />
                    Editar
                  </Button>
                ) : null}
                <Button type="button" variant="outline" onClick={() => verUnidades(detalhe)}>
                  <Icon icon={DoorOpen} size="sm" />
                  Ver unidades
                </Button>
              </SheetFooter>
            </>
          ) : null}
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={leaveConfirmOpen}
        onOpenChange={setLeaveConfirmOpen}
        title="Tem certeza que quer sair?"
        description="As informações preenchidas serão perdidas."
        confirmLabel="Sair"
        cancelLabel="Permanecer"
        confirmVariant="critical"
        onConfirm={confirmLeave}
      />
      <ConfirmDialog
        open={statusTarget !== null}
        onOpenChange={(open) => {
          if (!open) setStatusTarget(null);
        }}
        title={statusTarget?.status === "Ativo" ? "Inativar condomínio?" : "Reativar condomínio?"}
        description={
          statusTarget
            ? statusTarget.status === "Ativo"
              ? `${statusTarget.nome} deixa de aparecer nas rotinas ativas. Débitos, atendimentos e relatórios históricos permanecem.`
              : `${statusTarget.nome} volta a ficar disponível para operação.`
            : undefined
        }
        confirmLabel={statusTarget?.status === "Ativo" ? "Inativar" : "Reativar"}
        cancelLabel="Cancelar"
        confirmVariant={statusTarget?.status === "Ativo" ? "critical" : "primary"}
        onConfirm={confirmStatusChange}
      />
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Excluir condomínio?"
        description={
          deleteTarget
            ? `${deleteTarget.nome} será removido da carteira. Só é possível excluir condomínios sem unidades e sem histórico de cobrança.`
            : undefined
        }
        confirmLabel="Excluir"
        cancelLabel="Cancelar"
        confirmVariant="critical"
        onConfirm={confirmDelete}
      />
      {podeImportar ? (
        <ImportacaoWizardSheet ref={importacaoWizardRef} moduloInicial="condominios" moduloTravado />
      ) : null}
    </WorkspaceShell>
  );
}
"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  Briefcase,
  Calendar,
  Lock,
  Mail,
  Pencil,
  Phone,
  Plus,
  Power,
  Trash2,
  UserRound,
  UserX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar } from "@/components/ui/filter-bar";
import { FiltrosSection } from "@/components/ui/filtros-section";
import { Icon } from "@/components/ui/icon";
import { FormField, Input, PasswordInput, Select } from "@/components/ui/input";
import { PAGE_SIZE, Pagination } from "@/components/ui/pagination";
import { PageContent, PageHeader } from "@/components/layout/page-header";
import { SkeletonListPage } from "@/components/ui/skeleton";
import {
  agruparColaboradoresPorCargo,
  ColaboradoresPorCargoLista,
} from "@/components/usuarios/colaboradores-por-cargo-lista";
import {
  ColaboradoresSituacaoTabs,
  type ColaboradoresSituacaoId,
} from "@/components/usuarios/colaboradores-situacao-tabs";
import { ColaboradoresVisaoListagemTabs } from "@/components/usuarios/colaboradores-visao-listagem-tabs";
import { inadimplenciaDebitoRowClassName, listGroupEmbeddedTableHeaderClassName } from "@/components/ui/list-group-accordion";
import { Tabs, TabsContent } from "@/components/ui/tabs";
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
  TableDataBar,
  type TableExportFormat,
  type TableSortDirection,
} from "@/components/ui/table";
import { exportarCsv, exportarExcel, exportarPdf } from "@/lib/exportar";
import { useToast } from "@/components/ui/toast";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { formatarData, iniciaisNome, nomeCargo, type Cargo, type Usuario } from "@/data/catalogo";
import { useAuth } from "@/context/auth-context";
import { useCadastros, useCadastrosStatus } from "@/context/cadastros-context";
import type { UsuarioPublico } from "@/lib/usuarios/users-helpers";
import { usePermissao } from "@/hooks/use-permissao";
import { codigoReDoUsuario } from "@/lib/colaboradores/re";
import { digitosTelefone, formatarTelefone } from "@/lib/telefone";
import { idsCondominiosDoAdvogadoNoCadastro } from "@/lib/usuarios/users-helpers";
import { garantirUsuariosPersistidosNoServidor } from "@/lib/usuarios/users-helpers";

type SortKey = "nome" | "codigoRe" | "email" | "telefone" | "cargo" | "ativo";
type VisaoListagem = "cargo" | "geral";

const colunasExportacao = [
  "Nome",
  "Código RE",
  "Login",
  "E-mail",
  "Telefone",
  "Cargo",
  "Situação",
] as const;
const formularioVazio = {
  cargoId: "",
  codigo: "",
  nome: "",
  telefone: "",
  email: "",
  senha: "",
  confirmarSenha: "",
  ativo: true,
  condominioIds: [] as number[],
};

function identificacaoListagem(item: Usuario) {
  const re = codigoReDoUsuario(item);
  if (re) return re;
  return item.nome.trim() || item.codigo;
}

function rotuloSituacao(item: Usuario) {
  return item.ativo === false ? "Inativo" : "Ativo";
}

function rotuloReListagem(item: Usuario): string {
  const re = codigoReDoUsuario(item);
  if (!re) return "—";
  return re.replace(/^RE-/i, "RE - ");
}

function SituacaoColaboradorBadge({ ativo }: { ativo: boolean }) {
  const inativo = ativo === false;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-body-sm font-medium ${
        inativo
          ? "bg-primary-fixed/45 text-primary-container"
          : "bg-[color-mix(in_srgb,var(--color-status-settled)_18%,var(--color-surface-card))] text-status-settled"
      }`}
    >
      <span
        className={`size-2 shrink-0 rounded-full ${inativo ? "bg-primary-container/80" : "bg-status-settled"}`}
        aria-hidden
      />
      {inativo ? "Inativo" : "Ativo"}
    </span>
  );
}

export default function UsuariosPage() {
  const { toast } = useToast();
  const { user, loading: authLoading } = useAuth();
  const { pode } = usePermissao();
  const formId = useId();
  const cadastros = useCadastros();
  const { ensureModulo } = useCadastrosStatus();
  const usuarios = cadastros.usuarios;
  const [search, setSearch] = useState("");
  const [cargo, setCargo] = useState("todos");
  const [situacao, setSituacao] = useState<ColaboradoresSituacaoId>("todos");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [appliedCargo, setAppliedCargo] = useState("todos");
  const [appliedSituacao, setAppliedSituacao] = useState<ColaboradoresSituacaoId>("todos");
  const [sortKey, setSortKey] = useState<SortKey>("nome");
  const [sortDirection, setSortDirection] = useState<Exclude<TableSortDirection, "none">>("asc");
  const [page, setPage] = useState(1);
  const [visao, setVisao] = useState<VisaoListagem>("cargo");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Usuario | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(formularioVazio);
  const [errors, setErrors] = useState<
    Partial<Record<"nome" | "cargoId" | "email" | "senha" | "confirmarSenha", string>>
  >({});
  const [salvando, setSalvando] = useState(false);

  const recarregarCargos = useCallback(async () => {
    if (!user) return;
    try {
      const response = await fetch("/api/cargos", { credentials: "same-origin" });
      if (!response.ok) return;
      const body = (await response.json()) as { cargos?: Cargo[] };
      if (body.cargos) await ensureModulo("cargos");
    } catch {
      /* mantém lista anterior */
    }
  }, [ensureModulo, user]);

  const recarregarUsuarios = useCallback(async () => {
    if (!user) return;
    try {
      const response = await fetch("/api/usuarios", { credentials: "same-origin" });
      if (!response.ok) return;
      const body = (await response.json()) as { usuarios?: UsuarioPublico[] };
      if (body.usuarios) await ensureModulo("usuarios");
    } catch {
      /* mantém lista anterior */
    }
  }, [ensureModulo, user]);

  useEffect(() => {
    void recarregarCargos();
  }, [recarregarCargos]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await recarregarUsuarios();
      const resultado = await garantirUsuariosPersistidosNoServidor();
      if (cancelled || resultado.ok) return;
      toast({ variant: "error", title: "Sincronização", description: resultado.error });
    })();
    return () => {
      cancelled = true;
    };
  }, [recarregarUsuarios, user?.userId, toast]);

  const query = appliedSearch.trim().toLocaleLowerCase("pt-BR");
  const visible = usuarios
    .filter((item) => {
      const matchesCargo = appliedCargo === "todos" || String(item.cargoId) === appliedCargo;
      const matchesSituacao =
        appliedSituacao === "todos" ||
        (appliedSituacao === "ativos" && item.ativo !== false) ||
        (appliedSituacao === "inativos" && item.ativo === false);
      const haystack = `${identificacaoListagem(item)} ${item.nome} ${item.codigo} ${item.codigoRe ?? ""} ${item.email} ${item.telefone}`.toLocaleLowerCase(
        "pt-BR",
      );
      return matchesCargo && matchesSituacao && (query.length === 0 || haystack.includes(query));
    })
    .sort((a, b) => {
      const factor = sortDirection === "asc" ? 1 : -1;
      const valorOrdenacao = (item: Usuario, key: SortKey) => {
        switch (key) {
          case "cargo":
            return nomeCargo(item.cargoId, cadastros);
          case "codigoRe":
            return codigoReDoUsuario(item) ?? "";
          case "email":
            return item.email;
          case "telefone":
            return item.telefone;
          case "ativo":
            return rotuloSituacao(item);
          default:
            return item.nome;
        }
      };
      const left = valorOrdenacao(a, sortKey);
      const right = valorOrdenacao(b, sortKey);
      return left.localeCompare(right, "pt-BR") * factor;
    });

  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageRows = visible.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const gruposCargo = useMemo(
    () => agruparColaboradoresPorCargo(visible, cadastros, nomeCargo),
    [visible, cadastros],
  );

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
    setAppliedCargo(cargo);
    setAppliedSituacao(situacao);
    setPage(1);
  }

  function handleClear() {
    setSearch("");
    setCargo("todos");
    setSituacao("todos");
    setAppliedSearch("");
    setAppliedCargo("todos");
    setAppliedSituacao("todos");
    setPage(1);
  }

  function handleTabSituacao(value: ColaboradoresSituacaoId) {
    setSituacao(value);
    setAppliedSituacao(value);
    setPage(1);
  }

  function aoImportar() {
    toast({
      variant: "info",
      title: "Importar",
      description: "Importação em lote de colaboradores ainda não está disponível.",
    });
  }

  function linhasExportacao() {
    return visible.map((item) => [
      item.nome,
      codigoReDoUsuario(item) ?? "—",
      item.codigo,
      item.email || "—",
      item.telefone.trim() ? formatarTelefone(item.telefone) : "—",
      nomeCargo(item.cargoId, cadastros),
      rotuloSituacao(item),
    ]);
  }

  function aoExportar(formato: TableExportFormat) {
    if (visible.length === 0) {
      toast({
        variant: "info",
        title: "Nada para exportar",
        description: "Ajuste os filtros ou cadastre colaboradores.",
      });
      return;
    }
    const linhas = linhasExportacao();
    const colunas = [...colunasExportacao];
    const arquivoBase = `colaboradores-${new Date().toISOString().slice(0, 10)}`;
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
    const abriu = exportarPdf("Colaboradores", `${arquivoBase}.html`, [
      { titulo: "Listagem (filtros aplicados)", colunas, linhas },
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

  function openCreate() {
    setEditingId(null);
    setForm(formularioVazio);
    setErrors({});
    setSheetOpen(true);
  }

  function openEdit(item: Usuario) {
    setEditingId(item.id);
    setForm({
      cargoId: String(item.cargoId),
      codigo: item.codigo,
      nome: item.nome,
      telefone: formatarTelefone(item.telefone),
      email: item.email,
      senha: "",
      confirmarSenha: "",
      ativo: item.ativo !== false,
      condominioIds:
        nomeCargo(item.cargoId, cadastros) === "Advogado"
          ? idsCondominiosDoAdvogadoNoCadastro(cadastros.condominios, item.nome)
          : [],
    });
    setErrors({});
    setSheetOpen(true);
  }

  function closeSheet() {
    const preenchido =
      form.condominioIds.length > 0 ||
      (["cargoId", "nome", "telefone", "email", "senha", "confirmarSenha"] as const).some(
        (key) => form[key].trim() !== "",
      );
    if (preenchido) {
      setLeaveConfirmOpen(true);
      return;
    }
    setSheetOpen(false);
  }

  function confirmLeave() {
    setLeaveConfirmOpen(false);
    setSheetOpen(false);
  }

  async function confirmDelete() {
    if (!deleteTarget || !pode("usuarios", "excluir")) return;
    const response = await fetch(`/api/usuarios/${deleteTarget.id}`, {
      method: "DELETE",
      credentials: "same-origin",
    });
    const body = (await response.json()) as { error?: string };
    if (!response.ok) {
      toast({
        variant: "error",
        title: "Erro ao excluir",
        description: body.error ?? "Não foi possível excluir o colaborador.",
      });
      setDeleteTarget(null);
      return;
    }
    void recarregarUsuarios();
    if (editingId === deleteTarget.id) {
      setSheetOpen(false);
      setLeaveConfirmOpen(false);
    }
    toast({ variant: "success", title: "Colaborador excluído" });
    setDeleteTarget(null);
  }

  async function alternarSituacao(item: Usuario) {
    if (!pode("usuarios", "editar")) return;
    const ativo = item.ativo === false;
    const response = await fetch(`/api/usuarios/${item.id}/situacao`, {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ativo }),
    });
    const body = (await response.json()) as { usuario?: Omit<Usuario, "senha">; error?: string };
    if (!response.ok || !body.usuario) {
      toast({
        variant: "error",
        title: "Situação",
        description: body.error ?? "Não foi possível alterar a situação.",
      });
      return;
    }
    void recarregarUsuarios();
    toast({
      variant: "success",
      title: ativo ? "Colaborador reativado" : "Colaborador desativado",
    });
  }

  function acoes(item: Usuario) {
    const lista = [];
    if (pode("usuarios", "editar")) lista.push({ label: "Editar", icon: Pencil, onSelect: () => openEdit(item) });
    if (pode("usuarios", "editar")) {
      lista.push({
        label: item.ativo === false ? "Reativar" : "Desativar",
        icon: UserX,
        onSelect: () => void alternarSituacao(item),
      });
    }
    if (pode("usuarios", "excluir"))
      lista.push({ label: "Excluir", icon: Trash2, destructive: true, onSelect: () => setDeleteTarget(item) });
    return lista;
  }

  const cargoAdvogadoId = cadastros.cargos.find((item) => item.nome === "Advogado")?.id;
  const cargoSelecionadoAdvogado =
    form.cargoId !== "" && cargoAdvogadoId !== undefined && Number(form.cargoId) === cargoAdvogadoId;
  const editingUsuario = editingId !== null ? usuarios.find((item) => item.id === editingId) : undefined;

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pode("usuarios", editingId === null ? "criar" : "editar")) return;
    const nome = form.nome.trim();
    const email = form.email.trim();
    const senha = form.senha.trim();
    const confirmarSenha = form.confirmarSenha.trim();
    const nextErrors: Partial<Record<"nome" | "cargoId" | "email" | "senha" | "confirmarSenha", string>> =
      {};

    if (!nome) nextErrors.nome = "Informe o nome.";
    if (!form.cargoId) nextErrors.cargoId = "Selecione o cargo.";
    if (email) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) nextErrors.email = "Informe um e-mail válido.";
      else if (
        usuarios.some(
          (item) =>
            item.id !== editingId &&
            item.email.trim() !== "" &&
            item.email.localeCompare(email, "pt-BR", { sensitivity: "base" }) === 0,
        )
      ) {
        nextErrors.email = "Já existe um colaborador com este e-mail.";
      }
    }
    if (editingId === null && !senha) nextErrors.senha = "Informe a senha de acesso.";
    const precisaConfirmarSenha = editingId === null || Boolean(senha) || Boolean(confirmarSenha);
    if (precisaConfirmarSenha && senha !== confirmarSenha) {
      nextErrors.confirmarSenha = "As senhas não coincidem.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const reExistente = editingUsuario ? codigoReDoUsuario(editingUsuario) : null;
    const codigo =
      reExistente ??
      editingUsuario?.codigo ??
      email.split("@")[0]?.trim() ??
      "";

    const payload = {
      codigo,
      cargoId: Number(form.cargoId),
      nome,
      telefone: digitosTelefone(form.telefone),
      email,
      ativo: form.ativo,
      ...(senha ? { senha } : {}),
      ...(cargoSelecionadoAdvogado ? { condominioIds: form.condominioIds } : {}),
    };

    setSalvando(true);
    try {
      const url = editingId === null ? "/api/usuarios" : `/api/usuarios/${editingId}`;
      const method = editingId === null ? "POST" : "PATCH";
      const response = await fetch(url, {
        method,
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await response.json()) as { usuario?: Omit<Usuario, "senha">; error?: string };
      if (!response.ok || !body.usuario) {
        const msg = body.error ?? "Não foi possível salvar o colaborador.";
        toast({
          variant: "error",
          title: editingId === null ? "Erro ao cadastrar" : "Erro ao atualizar",
          description: msg,
        });
        const msgLower = msg.toLocaleLowerCase("pt-BR");
        if (msgLower.includes("e-mail") || msgLower.includes("login")) setErrors({ email: msg });
        else if (msgLower.includes("cargo")) setErrors({ cargoId: msg });
        else if (msgLower.includes("senha")) setErrors({ senha: msg });
        else if (msgLower.includes("coincid")) setErrors({ confirmarSenha: msg });
        else if (msgLower.includes("nome")) setErrors({ nome: msg });
        return;
      }
      void recarregarUsuarios();
      const reGerado = body.usuario.codigoRe;
      toast({
        variant: "success",
        title: editingId === null ? "Colaborador cadastrado" : "Colaborador atualizado",
        description:
          editingId === null && reGerado
            ? `Código RE (login): ${reGerado}`
            : undefined,
      });
      setSheetOpen(false);
    } finally {
      setSalvando(false);
    }
  }

  const emptyState = (
    <EmptyState
      icon={<Icon icon={UserRound} size="lg" />}
      title={usuarios.length === 0 ? "Nenhum colaborador cadastrado" : "Nenhum colaborador encontrado"}
      description={
        usuarios.length === 0
          ? "Cadastre quem acessa o sistema. O nome do atendimento vem deste login."
          : "Ajuste a busca ou o cargo."
      }
      action={
        pode("usuarios", "criar") ? (
          <Button size="sm" onClick={openCreate}>
            <Icon icon={Plus} size="sm" />
            Novo
          </Button>
        ) : undefined
      }
    />
  );

  const desktopTable = (
    <Table
      aria-label="Colaboradores"
      showExport={false}
      fitContainer
      containerClassName="border-0 shadow-none rounded-none"
    >
      <colgroup>
        <col className="min-w-[12rem] w-[26%]" />
        <col className="w-[14%]" />
        <col className="w-[14%]" />
        <col className="w-[24%]" />
        <col className="w-[18%]" />
        <col className="w-[4.5rem]" />
      </colgroup>
      <TableHeader className={listGroupEmbeddedTableHeaderClassName}>
        <TableRow className="border-border-subtle/50 hover:bg-transparent">
          <TableHead sortable sortDirection={directionFor("nome")} onSort={() => handleSort("nome")}>
            Nome
          </TableHead>
          <TableHead
            sortable
            sortDirection={directionFor("cargo")}
            onSort={() => handleSort("cargo")}
          >
            Cargo
          </TableHead>
          <TableHead
            sortable
            sortDirection={directionFor("ativo")}
            onSort={() => handleSort("ativo")}
          >
            Situação
          </TableHead>
          <TableHead
            sortable
            sortDirection={directionFor("email")}
            onSort={() => handleSort("email")}
          >
            Contato
          </TableHead>
          <TableHead>Último acesso</TableHead>
          <TableHead actions />
        </TableRow>
      </TableHeader>
      <TableBody>
        {visible.length === 0 ? (
          <TableEmpty colSpan={6}>{emptyState}</TableEmpty>
        ) : (
          pageRows.map((item) => (
            <TableRow key={item.id} className={inadimplenciaDebitoRowClassName}>
              <TableCell className="!align-middle py-md">
                <div className="flex min-w-0 items-center gap-sm">
                  <span
                    className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-fixed/45 text-label-md font-semibold text-primary-container"
                    aria-hidden="true"
                  >
                    {iniciaisNome(item.nome)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-on-surface">{item.nome}</p>
                    <p className="truncate text-body-sm text-on-surface-variant">{rotuloReListagem(item)}</p>
                  </div>
                </div>
              </TableCell>
              <TableCell className="!align-middle py-md text-on-surface">
                {nomeCargo(item.cargoId, cadastros)}
              </TableCell>
              <TableCell className="!align-middle py-md">
                <div className="flex justify-start">
                  <SituacaoColaboradorBadge ativo={item.ativo !== false} />
                </div>
              </TableCell>
              <TableCell className="!align-middle py-md">
                <div className="flex min-w-0 items-center justify-start gap-sm text-on-surface">
                  <Icon icon={Mail} size="sm" className="shrink-0 text-on-surface-variant" aria-hidden />
                  <span className="min-w-0 max-w-full truncate">{item.email.trim() || "—"}</span>
                </div>
              </TableCell>
              <TableCell className="!align-middle py-md text-on-surface-variant">
                <span className="inline-flex items-center justify-start gap-sm">
                  <Icon icon={Calendar} size="sm" className="shrink-0 text-on-surface-variant" aria-hidden />
                  {item.ultimoAcessoEm?.trim() ? formatarData(item.ultimoAcessoEm) : "—"}
                </span>
              </TableCell>
              <TableActionsCell label={`Ações de ${item.nome}`} actions={acoes(item)} className="!align-middle py-md" />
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
      <TableMobileList aria-label="Colaboradores">
        {pageRows.map((item, index) => (
          <TableMobileCard key={item.id}>
            <TableMobileCardHeader>
              <span
                className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-fixed/45 text-label-md font-semibold text-primary-container"
                aria-hidden="true"
              >
                {iniciaisNome(item.nome)}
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
                <p className="mt-xs truncate text-body-sm text-on-surface-variant">{rotuloReListagem(item)}</p>
              </div>
              <TableActionsButton label={`Ações de ${item.nome}`} actions={acoes(item)} />
            </TableMobileCardHeader>
            <div className="mt-sm flex flex-col items-start gap-sm border-t border-border-subtle/30 pt-sm text-left">
              <div className="flex w-full flex-col items-start gap-xs text-body-sm">
                <p className="text-label-sm uppercase text-on-surface-variant">Cargo</p>
                <p className="text-body-md text-on-surface">{nomeCargo(item.cargoId, cadastros)}</p>
                <SituacaoColaboradorBadge ativo={item.ativo !== false} />
              </div>
              <div className="flex w-full flex-col items-start gap-xs">
                <p className="text-label-sm uppercase text-on-surface-variant">Contato</p>
                <p className="flex max-w-full items-center justify-start gap-xs text-body-md text-on-surface">
                  <Icon icon={Mail} size="sm" className="shrink-0 text-on-surface-variant" aria-hidden />
                  <span className="truncate">{item.email.trim() || "—"}</span>
                </p>
              </div>
            </div>
          </TableMobileCard>
        ))}
      </TableMobileList>
    );

  return (
    <WorkspaceShell>
      <PageHeader
        icon={UserRound}
        title="Colaboradores"
        description="Colaboradores, cargos e acesso ao sistema."
        className="max-md:py-sm max-md:[&_h1]:leading-tight max-md:[&_p]:leading-snug"
        actions={
          pode("usuarios", "criar") ? (
            <Button size="md" onClick={openCreate}>
              <Icon icon={Plus} size="sm" />
              Novo
            </Button>
          ) : undefined
        }
      />
      <PageContent className="max-md:gap-md max-md:py-md">
        {authLoading ? (
          <SkeletonListPage
            showMetrics={false}
            rows={8}
            cols={6}
            label="Carregando colaboradores"
          />
        ) : (
        <>
        <FiltrosSection>
          <FilterBar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Buscar colaborador..."
            onApply={handleApply}
            onClear={handleClear}
            fields={[
              {
                id: "cargo",
                label: "Cargo",
                value: cargo,
                onChange: setCargo,
                options: [
                  { value: "todos", label: "Todos os cargos" },
                  ...cadastros.cargos.map((item) => ({ value: String(item.id), label: item.nome })),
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
          defaultValue="cargo"
          className="flex flex-col gap-md"
        >
          <div className="flex flex-col gap-sm border-b border-border-subtle min-[768px]:flex-row min-[768px]:items-end min-[768px]:justify-between">
            <ColaboradoresVisaoListagemTabs
              className="min-w-0 w-full flex-1"
              value={visao}
              onValueChange={(next) => {
                setVisao(next);
                setPage(1);
              }}
            />
            <TableDataBar
              className="w-full shrink-0 justify-end pb-sm min-[768px]:w-auto"
              onExport={aoExportar}
              onImport={aoImportar}
              showImport
            />
          </div>

          <ColaboradoresSituacaoTabs value={appliedSituacao} onValueChange={handleTabSituacao} />

          <TabsContent value="cargo" className="flex flex-col gap-md !bg-transparent !p-0">
            <ResponsiveTable
              desktop={
                <ColaboradoresPorCargoLista
                  grupos={gruposCargo}
                  emptyState={emptyState}
                  variante="desktop"
                  rotuloRe={rotuloReListagem}
                  renderSituacao={(item) => <SituacaoColaboradorBadge ativo={item.ativo !== false} />}
                  acoes={acoes}
                />
              }
              mobile={
                <ColaboradoresPorCargoLista
                  grupos={gruposCargo}
                  emptyState={emptyState}
                  variante="mobile"
                  rotuloRe={rotuloReListagem}
                  renderSituacao={(item) => <SituacaoColaboradorBadge ativo={item.ativo !== false} />}
                  acoes={acoes}
                />
              }
              showExport={false}
            />
          </TabsContent>

          <TabsContent value="geral" className="flex flex-col gap-md !bg-transparent !p-0">
            <section className="overflow-hidden rounded-lg border border-border-subtle bg-surface-card shadow-card">
              <ResponsiveTable
                className="min-w-0"
                desktop={desktopTable}
                mobile={mobileTable}
                showExport={false}
              />
            </section>
            {visible.length > 0 ? (
              <Pagination
                page={currentPage}
                total={visible.length}
                onPageChange={setPage}
                itemLabel="colaboradores"
              />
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
          <SheetForm onSubmit={handleSave}>
            <SheetHeader>
              <SheetHeaderLead>
                <SheetHeaderIcon>
                  <Icon icon={UserRound} size="md" />
                </SheetHeaderIcon>
                <SheetHeaderText>
                  <SheetTitle id={`${formId}-title`}>
                    {editingId === null ? "Novo colaborador" : "Editar colaborador"}
                  </SheetTitle>
                  <SheetDescription id={`${formId}-desc`}>
                    Altere dados do colaborador. Todo colaborador recebe código RE (login) no cadastro.
                  </SheetDescription>
                </SheetHeaderText>
              </SheetHeaderLead>
              <SheetClose />
            </SheetHeader>
            <SheetBody>
              <FormField label="Nome" htmlFor={`${formId}-nome`} required error={errors.nome}>
                <Input
                  id={`${formId}-nome`}
                  icon={UserRound}
                  value={form.nome}
                  invalid={Boolean(errors.nome)}
                  onChange={(event) => setForm((current) => ({ ...current, nome: event.target.value }))}
                />
              </FormField>
              <FormField label="Cargo" htmlFor={`${formId}-cargo`} required error={errors.cargoId}>
                <Select
                  id={`${formId}-cargo`}
                  icon={Briefcase}
                  value={form.cargoId}
                  invalid={Boolean(errors.cargoId)}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      cargoId: event.target.value,
                      condominioIds: [],
                    }))
                  }
                >
                  <option value="">Selecione</option>
                  {cadastros.cargos.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.nome}
                    </option>
                  ))}
                </Select>
              </FormField>
              {cargoSelecionadoAdvogado ? (
                <FormField label="Condomínios sob responsabilidade">
                  <div className="flex max-h-48 flex-col gap-sm overflow-y-auto rounded-md border border-border-subtle p-md">
                    {cadastros.condominios.length === 0 ? (
                      <p className="text-body-sm text-on-surface-variant">Nenhum condomínio cadastrado.</p>
                    ) : (
                      cadastros.condominios.map((condominio) => (
                        <label key={condominio.id} className="flex items-center gap-sm text-body-sm">
                          <input
                            type="checkbox"
                            checked={form.condominioIds.includes(condominio.id)}
                            onChange={(event) =>
                              setForm((current) => ({
                                ...current,
                                condominioIds: event.target.checked
                                  ? [...current.condominioIds, condominio.id]
                                  : current.condominioIds.filter((id) => id !== condominio.id),
                              }))
                            }
                          />
                          {condominio.nome}
                        </label>
                      ))
                    )}
                  </div>
                </FormField>
              ) : null}
              <div className="grid grid-cols-2 gap-md">
                <FormField label="Contato" htmlFor={`${formId}-telefone`}>
                  <Input
                    id={`${formId}-telefone`}
                    icon={Phone}
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="(00) 00000-0000"
                    value={form.telefone}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        telefone: formatarTelefone(event.target.value),
                      }))
                    }
                  />
                </FormField>
                <FormField label="E-mail" htmlFor={`${formId}-email`} error={errors.email}>
                  <Input
                    id={`${formId}-email`}
                    icon={Mail}
                    type="email"
                    value={form.email}
                    invalid={Boolean(errors.email)}
                    onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
                  />
                </FormField>
              </div>
              <div className="grid grid-cols-2 gap-md">
                <FormField
                  label={editingId === null ? "Senha" : "Nova senha"}
                  htmlFor={`${formId}-senha`}
                  required={editingId === null}
                  error={errors.senha}
                >
                  <PasswordInput
                    id={`${formId}-senha`}
                    icon={Lock}
                    autoComplete="new-password"
                    placeholder={editingId !== null ? "Deixe em branco para manter a senha atual." : undefined}
                    value={form.senha}
                    invalid={Boolean(errors.senha)}
                    onChange={(event) => setForm((current) => ({ ...current, senha: event.target.value }))}
                  />
                </FormField>
                <FormField
                  label="Confirmar senha"
                  htmlFor={`${formId}-confirmar-senha`}
                  required={editingId === null}
                  error={errors.confirmarSenha}
                >
                  <PasswordInput
                    id={`${formId}-confirmar-senha`}
                    icon={Lock}
                    autoComplete="new-password"
                    placeholder={editingId !== null ? "Repita a nova senha." : undefined}
                    value={form.confirmarSenha}
                    invalid={Boolean(errors.confirmarSenha)}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, confirmarSenha: event.target.value }))
                    }
                  />
                </FormField>
              </div>
              {editingId !== null ? (
                <SheetHelpText>A administradora pode redefinir a qualquer momento.</SheetHelpText>
              ) : null}
              <FormField label="Situação" htmlFor={`${formId}-situacao`}>
                <Select
                  id={`${formId}-situacao`}
                  icon={Power}
                  value={form.ativo ? "ativo" : "inativo"}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, ativo: event.target.value === "ativo" }))
                  }
                >
                  <option value="ativo">Ativo</option>
                  <option value="inativo">Inativo</option>
                </Select>
              </FormField>
            </SheetBody>
            <SheetFooterForm onClose={closeSheet} saveDisabled={salvando} saveLabel={salvando ? "Salvando…" : "Salvar"} />
          </SheetForm>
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
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Excluir colaborador?"
        description={deleteTarget ? `${deleteTarget.nome} perderá o acesso.` : undefined}
        confirmLabel="Excluir"
        cancelLabel="Cancelar"
        onConfirm={confirmDelete}
      />
    </WorkspaceShell>
  );
}
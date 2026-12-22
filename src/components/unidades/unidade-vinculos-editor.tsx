"use client";

import { useCadastrosStatus } from "@/context/cadastros-context";
import { useId, useMemo, useState } from "react";
import {
  CreditCard,
  FileText,
  LayoutGrid,
  Link2,
  Mail,
  Pencil,
  Phone,
  Plus,
  Star,
  Trash2,
  UserRound,
} from "lucide-react";
import { WhatsAppIcon } from "@/components/icons/whatsapp-icon";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Icon } from "@/components/ui/icon";
import { FormField, Input, Select } from "@/components/ui/input";
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetForm,
  SheetHeader,
  SheetHeaderText,
  SheetPanel,
  SheetTitle,
} from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { tiposPessoa, tiposVinculo, type Responsavel, type Vinculo } from "@/data/catalogo";
import { usePermissao } from "@/hooks/use-permissao";
import { digitosTelefone, formatarTelefone } from "@/lib/telefone";
import { mascararEmail, mascararTelefone, podeVerDadosPessoaisResponsavel } from "@/lib/privacidade/dados-pessoais";
import {
  cpfCnpjResponsavelParaExibicaoFormulario,
  sanitizarCpfCnpjResponsavelParaPersistencia,
} from "@/shared/lib/cpf-cnpj-responsavel";

type VinculoFormState = {
  acao: "criar" | "editar";
  vinculoId: number | null;
  nome: string;
  cpfCnpj: string;
  tipoPessoa: string;
  telefone: string;
  whatsapp: string;
  email: string;
  tipoVinculo: string;
  principal: boolean;
  observacoes: string;
};

const vinculoFormVazio: VinculoFormState = {
  acao: "criar",
  vinculoId: null,
  nome: "",
  cpfCnpj: "",
  tipoPessoa: "Fisica",
  telefone: "",
  whatsapp: "",
  email: "",
  tipoVinculo: "Proprietario",
  principal: true,
  observacoes: "",
};

type Props = {
  unidadeId: number;
  vinculos: Vinculo[];
  responsaveis: Responsavel[];
  onMutacao: () => void | Promise<void>;
  /** Evita sheet sobre sheet no modal de edição da unidade. */
  formularioVinculo?: "inline" | "sheet";
  /** `plain` para uso em aba do modal de edição. */
  variant?: "panel" | "plain";
  idPrefix?: string;
};

export function UnidadeVinculosEditor({
  unidadeId,
  vinculos,
  responsaveis,
  onMutacao,
  formularioVinculo = "sheet",
  variant = "panel",
  idPrefix: idPrefixProp,
}: Props) {
  const formId = useId();
  const idPrefix = idPrefixProp ?? formId;
  const { toast } = useToast();
  const { refetch } = useCadastrosStatus();
  const { permissoes, pode } = usePermissao();
  const verPessoais = podeVerDadosPessoaisResponsavel(permissoes);
  const podeEditar = pode("unidades", "editar");

  const vinculosDaUnidade = useMemo(
    () => vinculos.filter((item) => item.unidadeId === unidadeId),
    [unidadeId, vinculos],
  );

  const responsavelPorId = useMemo(() => new Map(responsaveis.map((item) => [item.id, item])), [responsaveis]);

  const [sheetVinculoOpen, setSheetVinculoOpen] = useState(false);
  const [inlineVinculoOpen, setInlineVinculoOpen] = useState(false);
  const [removerVinculo, setRemoverVinculo] = useState<Vinculo | null>(null);
  const [salvandoVinculo, setSalvandoVinculo] = useState(false);
  const [vinculoForm, setVinculoForm] = useState<VinculoFormState>(vinculoFormVazio);

  const formularioAberto = formularioVinculo === "inline" ? inlineVinculoOpen : sheetVinculoOpen;
  const editando = vinculoForm.acao === "editar";

  function resetFormularioVinculo() {
    setVinculoForm(vinculoFormVazio);
    setInlineVinculoOpen(false);
    setSheetVinculoOpen(false);
  }

  function abrirFormularioVinculo() {
    setVinculoForm(vinculoFormVazio);
    if (formularioVinculo === "inline") setInlineVinculoOpen(true);
    else setSheetVinculoOpen(true);
  }

  function abrirEditarVinculo(vinculo: Vinculo) {
    const responsavel = responsavelPorId.get(vinculo.responsavelId);
    setVinculoForm({
      acao: "editar",
      vinculoId: vinculo.id,
      nome: responsavel?.nome ?? "",
      cpfCnpj: cpfCnpjResponsavelParaExibicaoFormulario(responsavel?.cpfCnpj),
      tipoPessoa: responsavel?.tipoPessoa ?? "Fisica",
      telefone: responsavel?.telefone.trim() ? formatarTelefone(responsavel.telefone) : "",
      whatsapp: responsavel?.whatsapp.trim() ? formatarTelefone(responsavel.whatsapp) : "",
      email: responsavel?.email ?? "",
      tipoVinculo: vinculo.tipoVinculo,
      principal: vinculo.principal,
      observacoes: vinculo.observacoes,
    });
    if (formularioVinculo === "inline") setInlineVinculoOpen(true);
    else setSheetVinculoOpen(true);
  }

  async function confirmarRemoverVinculo() {
    if (!removerVinculo) return;
    const response = await fetch(`/api/unidades/${unidadeId}/vinculos/${removerVinculo.id}`, {
      method: "DELETE",
      credentials: "same-origin",
    });
    const payload = (await response.json()) as { error?: string };
    if (!response.ok) {
      toast({ variant: "error", title: "Erro ao remover vínculo", description: payload.error });
      setRemoverVinculo(null);
      return;
    }
    void refetch();
    setRemoverVinculo(null);
    toast({ variant: "success", title: "Vínculo removido" });
    if (vinculoForm.vinculoId === removerVinculo.id) resetFormularioVinculo();
    await onMutacao();
  }

  function montarBodyCriar() {
    return {
      tipoVinculo: vinculoForm.tipoVinculo,
      principal: vinculoForm.principal,
      observacoes: vinculoForm.observacoes.trim(),
      responsavel: {
        nome: vinculoForm.nome.trim(),
        cpfCnpj: sanitizarCpfCnpjResponsavelParaPersistencia(vinculoForm.cpfCnpj),
        tipoPessoa: vinculoForm.tipoPessoa,
        telefone: digitosTelefone(vinculoForm.telefone),
        whatsapp: digitosTelefone(vinculoForm.whatsapp),
        email: vinculoForm.email.trim(),
        endereco: "",
        observacoes: "",
      },
    };
  }

  function montarBodyEditar() {
    return {
      tipoVinculo: vinculoForm.tipoVinculo,
      principal: vinculoForm.principal,
      observacoes: vinculoForm.observacoes.trim(),
      responsavel: {
        nome: vinculoForm.nome.trim(),
        cpfCnpj: sanitizarCpfCnpjResponsavelParaPersistencia(vinculoForm.cpfCnpj),
        tipoPessoa: vinculoForm.tipoPessoa,
        telefone: digitosTelefone(vinculoForm.telefone),
        whatsapp: digitosTelefone(vinculoForm.whatsapp),
        email: vinculoForm.email.trim(),
        endereco: "",
        observacoes: "",
      },
    };
  }

  function validarFormulario() {
    if (!vinculoForm.nome.trim()) {
      toast({
        variant: "error",
        title: "Dados incompletos",
        description: "Informe o nome do responsável.",
      });
      return false;
    }
    return true;
  }

  async function salvarVinculo() {
    if (!validarFormulario()) return;

    setSalvandoVinculo(true);
    try {
      const editandoAgora = vinculoForm.acao === "editar" && vinculoForm.vinculoId !== null;
      const response = await fetch(
        editandoAgora
          ? `/api/unidades/${unidadeId}/vinculos/${vinculoForm.vinculoId}`
          : `/api/unidades/${unidadeId}/vinculos`,
        {
          method: editandoAgora ? "PATCH" : "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(editandoAgora ? montarBodyEditar() : montarBodyCriar()),
        },
      );
      const payload = (await response.json()) as { vinculo?: Vinculo; error?: string };
      if (!response.ok) {
        toast({
          variant: "error",
          title: editandoAgora ? "Erro ao atualizar" : "Erro ao vincular",
          description: payload.error,
        });
        return;
      }
      void refetch();
      toast({
        variant: "success",
        title: editandoAgora ? "Responsável atualizado" : "Responsável vinculado",
      });
      resetFormularioVinculo();
      await onMutacao();
    } finally {
      setSalvandoVinculo(false);
    }
  }

  const camposDadosResponsavel = (
    <>
      <FormField label="Nome" htmlFor={`${idPrefix}-nome-vinculo`} required>
        <Input
          id={`${idPrefix}-nome-vinculo`}
          icon={UserRound}
          value={vinculoForm.nome}
          onChange={(event) => setVinculoForm((current) => ({ ...current, nome: event.target.value }))}
        />
      </FormField>
      <div className="grid grid-cols-2 gap-md">
        <FormField label="CPF/CNPJ" htmlFor={`${idPrefix}-cpf-vinculo`}>
          <Input
            id={`${idPrefix}-cpf-vinculo`}
            icon={CreditCard}
            value={vinculoForm.cpfCnpj}
            onChange={(event) => setVinculoForm((current) => ({ ...current, cpfCnpj: event.target.value }))}
          />
        </FormField>
        <FormField label="Tipo de pessoa" htmlFor={`${idPrefix}-tipo-pessoa-vinculo`}>
          <Select
            id={`${idPrefix}-tipo-pessoa-vinculo`}
            icon={LayoutGrid}
            value={vinculoForm.tipoPessoa}
            onChange={(event) => setVinculoForm((current) => ({ ...current, tipoPessoa: event.target.value }))}
          >
            {tiposPessoa.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
        </FormField>
      </div>
      <div className="grid grid-cols-2 gap-md">
        <FormField label="Telefone" htmlFor={`${idPrefix}-tel-vinculo`}>
          <Input
            id={`${idPrefix}-tel-vinculo`}
            icon={Phone}
            inputMode="tel"
            autoComplete="tel"
            placeholder="(00) 00000-0000"
            value={vinculoForm.telefone}
            onChange={(event) =>
              setVinculoForm((current) => ({
                ...current,
                telefone: formatarTelefone(event.target.value),
              }))
            }
          />
        </FormField>
        <FormField label="WhatsApp" htmlFor={`${idPrefix}-wa-vinculo`}>
          <Input
            id={`${idPrefix}-wa-vinculo`}
            icon={WhatsAppIcon}
            inputMode="tel"
            autoComplete="tel"
            placeholder="(00) 00000-0000"
            value={vinculoForm.whatsapp}
            onChange={(event) =>
              setVinculoForm((current) => ({
                ...current,
                whatsapp: formatarTelefone(event.target.value),
              }))
            }
          />
        </FormField>
      </div>
      <FormField label="E-mail" htmlFor={`${idPrefix}-email-vinculo`}>
        <Input
          id={`${idPrefix}-email-vinculo`}
          icon={Mail}
          type="email"
          value={vinculoForm.email}
          onChange={(event) => setVinculoForm((current) => ({ ...current, email: event.target.value }))}
        />
      </FormField>
    </>
  );

  const camposVinculoComuns = (
    <>
      {camposDadosResponsavel}
      <div className="grid grid-cols-2 gap-md">
        <FormField label="Vínculo" htmlFor={`${idPrefix}-tipo-vinculo`} required>
          <Select
            id={`${idPrefix}-tipo-vinculo`}
            icon={Link2}
            value={vinculoForm.tipoVinculo}
            onChange={(event) => setVinculoForm((current) => ({ ...current, tipoVinculo: event.target.value }))}
          >
            {tiposVinculo.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label="Responsável financeiro principal" htmlFor={`${idPrefix}-principal-vinculo`}>
          <Select
            id={`${idPrefix}-principal-vinculo`}
            icon={Star}
            value={vinculoForm.principal ? "sim" : "nao"}
            onChange={(event) =>
              setVinculoForm((current) => ({ ...current, principal: event.target.value === "sim" }))
            }
          >
            <option value="sim">Sim</option>
            <option value="nao">Não</option>
          </Select>
        </FormField>
      </div>
      <FormField label="Observações do vínculo" htmlFor={`${idPrefix}-obs-vinculo`}>
        <Input
          id={`${idPrefix}-obs-vinculo`}
          icon={FileText}
          value={vinculoForm.observacoes}
          onChange={(event) => setVinculoForm((current) => ({ ...current, observacoes: event.target.value }))}
        />
      </FormField>
    </>
  );

  const tituloFormulario = editando ? "Editar responsável" : "Vincular responsável";
  const rotuloSalvar = editando ? "Salvar alterações" : "Salvar vínculo";

  const formularioInline =
    formularioVinculo === "inline" && inlineVinculoOpen ? (
      <div className="flex flex-col gap-md border-t border-border-subtle pt-md">
        <p className="text-label-lg text-on-surface">{tituloFormulario}</p>
        {camposVinculoComuns}
        <div className="flex flex-wrap justify-end gap-sm">
          <Button type="button" variant="outline" size="sm" onClick={resetFormularioVinculo} disabled={salvandoVinculo}>
            Cancelar
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={salvandoVinculo}
            onClick={() => {
              void salvarVinculo();
            }}
          >
            {rotuloSalvar}
          </Button>
        </div>
      </div>
    ) : null;

  const nomeRemover = removerVinculo
    ? responsavelPorId.get(removerVinculo.responsavelId)?.nome ?? "—"
    : undefined;

  const lista = (
    <>
      <div className="flex items-center justify-between gap-md">
        <p className="text-label-lg text-on-surface">
          {variant === "plain" ? "Vínculos da unidade" : "Condôminos e responsáveis"}
        </p>
        {podeEditar && !formularioAberto ? (
          <Button type="button" size="sm" variant="outline" onClick={abrirFormularioVinculo}>
            <Icon icon={Plus} size="sm" />
            Vincular
          </Button>
        ) : null}
      </div>
      {vinculosDaUnidade.length === 0 && !inlineVinculoOpen ? (
        <p className="text-body-sm text-on-surface-variant">Nenhum responsável vinculado.</p>
      ) : (
        vinculosDaUnidade.map((vinculo) => {
          const responsavel = responsavelPorId.get(vinculo.responsavelId);
          const selecionado = vinculoForm.vinculoId === vinculo.id && inlineVinculoOpen;
          const telefoneExibicao =
            responsavel && verPessoais && responsavel.telefone.trim()
              ? formatarTelefone(responsavel.telefone)
              : responsavel?.telefone.trim()
                ? mascararTelefone(responsavel.telefone)
                : "";
            const emailExibicao =
              responsavel && verPessoais
                ? responsavel.email.trim()
                : responsavel?.email.trim()
                  ? mascararEmail(responsavel.email)
                  : "";
            const documentoExibicao = responsavel
              ? cpfCnpjResponsavelParaExibicaoFormulario(responsavel.cpfCnpj)
              : "";
            const detalhesContato = [documentoExibicao, telefoneExibicao, emailExibicao].filter(Boolean);
            return (
            <div
              key={vinculo.id}
              className={`flex items-start justify-between gap-md border-b border-border-subtle pb-md last:border-0 last:pb-0 ${
                selecionado ? "rounded-md bg-surface-container-low px-sm py-sm" : ""
              }`}
            >
              <div className="min-w-0">
                <p className="text-label-lg text-on-surface">{responsavel?.nome ?? "—"}</p>
                <p className="text-body-sm text-on-surface-variant">
                  {vinculo.tipoVinculo}
                  {vinculo.principal ? " · Responsável financeiro principal" : ""}
                </p>
                {detalhesContato.length > 0 ? (
                  <p className="mt-xs text-body-sm text-on-surface-variant">{detalhesContato.join(" · ")}</p>
                ) : null}
              </div>
              {podeEditar ? (
                <div className="flex shrink-0 gap-xs">
                  <Button type="button" size="sm" variant="ghost" onClick={() => abrirEditarVinculo(vinculo)}>
                    <Icon icon={Pencil} size="sm" />
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setRemoverVinculo(vinculo)}>
                    <Icon icon={Trash2} size="sm" />
                  </Button>
                </div>
              ) : null}
            </div>
          );
        })
      )}
      {formularioInline}
    </>
  );

  const conteudo = variant === "panel" ? <SheetPanel className="flex flex-col gap-md">{lista}</SheetPanel> : (
    <div className="flex flex-col gap-md">{lista}</div>
  );

  return (
    <>
      {conteudo}

      {formularioVinculo === "sheet" ? (
        <Sheet open={sheetVinculoOpen} onOpenChange={setSheetVinculoOpen}>
          <SheetContent aria-labelledby={`${idPrefix}-vinculo-title`}>
            <SheetForm
              onSubmit={(event) => {
                event.preventDefault();
                void salvarVinculo();
              }}
            >
              <SheetHeader>
                <SheetHeaderText>
                  <SheetTitle id={`${idPrefix}-vinculo-title`}>{tituloFormulario}</SheetTitle>
                  <SheetDescription>Proprietário, inquilino ou responsável financeiro da unidade.</SheetDescription>
                </SheetHeaderText>
                <SheetClose />
              </SheetHeader>
              <SheetBody className="flex flex-col gap-md">{camposVinculoComuns}</SheetBody>
              <SheetFooter>
                <Button type="button" variant="outline" onClick={resetFormularioVinculo} disabled={salvandoVinculo}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={salvandoVinculo}>
                  {rotuloSalvar}
                </Button>
              </SheetFooter>
            </SheetForm>
          </SheetContent>
        </Sheet>
      ) : null}

      <ConfirmDialog
        open={removerVinculo !== null}
        onOpenChange={(open) => {
          if (!open) setRemoverVinculo(null);
        }}
        title="Remover vínculo?"
        description={nomeRemover}
        confirmLabel="Remover"
        cancelLabel="Cancelar"
        confirmVariant="critical"
        onConfirm={confirmarRemoverVinculo}
      />
    </>
  );
}
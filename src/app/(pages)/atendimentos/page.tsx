"use client";

import { SkeletonAtendimentosOperacao } from "@/components/ui/skeleton";

import { useCallback, useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { FormEvent } from "react";
import { DistribuicaoAutomaticaSheet } from "@/components/atendimentos/distribuicao-automatica-sheet";
import { FilaCobrancasPanel } from "@/components/atendimentos/fila-cobrancas-panel";
import { OperacionalAtendimentosPanel } from "@/components/atendimentos/operacional-atendimentos-panel";
import {
  RegistrarContatoSheet,
  formRegistrarContatoParaUnidade,
  registrarContatoFormVazio,
  registrarContatoTemAlteracao,
  statusRegistrarContato,
  validarRegistrarContato,
} from "@/components/atendimentos/registrar-contato-sheet";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Icon } from "@/components/ui/icon";
import { PageHeader } from "@/components/layout/page-header";
import { useToast } from "@/components/ui/toast";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { canaisAtendimento, montarMotivoPendencia, type Atendimento } from "@/data/catalogo";
import { useAuth } from "@/context/auth-context";
import { useCadastros, useCadastrosStatus } from "@/context/cadastros-context";
import { usePermissao } from "@/hooks/use-permissao";
import { useVisaoAtendimentosOperacao } from "@/hooks/use-visao-atendimentos";
import { ClipboardList, Network, Scale } from "lucide-react";
function AtendimentosPage() {
  const { refresh: refreshSessao } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const cadastros = useCadastros();
  const { refetch, loading: referenciasCarregando, moduloCarregando } = useCadastrosStatus();
  const cadastrosCarregando =
    referenciasCarregando ||
    moduloCarregando("atendimentos") ||
    moduloCarregando("debitos");
  const { pode } = usePermissao();
  const { visao, copy } = useVisaoAtendimentosOperacao();
  const visaoGestao = pode("usuarios", "criar");
  const visaoAdvogado = visao === "advogado";
  const [sheetOpen, setSheetOpen] = useState(false);
  const [distribuicaoSheetOpen, setDistribuicaoSheetOpen] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [form, setForm] = useState(() => registrarContatoFormVazio());
  const [errors, setErrors] = useState<
    Partial<
      Record<
        "condominioId" | "unidadeId" | "status" | "canal" | "respondeu" | "motivo" | "motivoOutro",
        string
      >
    >
  >({});
  const [salvando, setSalvando] = useState(false);
  /** Unidade já definida ao abrir pela fila — oculta condomínio/unidade no sheet. */
  const [unidadeContextoFixo, setUnidadeContextoFixo] = useState(false);

  const abrirRegistrarContato = useCallback(
    (unidadeId: number, canal?: "WhatsApp" | "E-mail" | "Telefone") => {
      const montado = formRegistrarContatoParaUnidade(cadastros, unidadeId, canal);
      if (!montado) return;
      setForm(montado);
      setUnidadeContextoFixo(true);
      setErrors({});
      setSheetOpen(true);
    },
    [cadastros],
  );

  useEffect(() => {
    if (!searchParams || searchParams.get("novo") !== "1") return;
    if (cadastrosCarregando) return;
    const unidadeQuery = searchParams.get("unidade");
    const canalQuery = searchParams.get("canal")?.trim() ?? "";
    const unidadeNum = Number(unidadeQuery);
    let formInicial = registrarContatoFormVazio();
    let contextoFixo = false;
    if (Number.isFinite(unidadeNum) && unidadeNum > 0) {
      const montado = formRegistrarContatoParaUnidade(cadastros, unidadeNum, canalQuery || undefined);
      if (montado) {
        formInicial = montado;
        contextoFixo = true;
      }
    } else if (canalQuery && (canaisAtendimento as readonly string[]).includes(canalQuery)) {
      formInicial = { ...formInicial, canais: [canalQuery] };
    }
    setForm(formInicial);
    setUnidadeContextoFixo(contextoFixo);
    setErrors({});
    setSheetOpen(true);
    const params = new URLSearchParams(searchParams?.toString() ?? "");
    params.delete("novo");
    params.delete("canal");
    params.delete("unidade");
    params.delete("aba");
    const qs = params.toString();
    router.replace(qs ? `/atendimentos?${qs}` : "/atendimentos");
  }, [router, searchParams, cadastros, cadastrosCarregando]);

  useEffect(() => {
    void refreshSessao();
  }, [refreshSessao]);

  useEffect(() => {
    const abaLegada = searchParams?.get("aba");
    if (!abaLegada || abaLegada === "fila") return;
    const params = new URLSearchParams(searchParams?.toString() ?? "");
    params.delete("aba");
    if (abaLegada === "retornos") params.set("retorno", "hoje");
    const qs = params.toString();
    router.replace(qs ? `/atendimentos?${qs}` : "/atendimentos");
  }, [router, searchParams]);

  function closeSheet() {
    if (registrarContatoTemAlteracao(form, unidadeContextoFixo)) {
      setLeaveConfirmOpen(true);
      return;
    }
    setSheetOpen(false);
    setUnidadeContextoFixo(false);
  }

  function confirmLeave() {
    setLeaveConfirmOpen(false);
    setSheetOpen(false);
    setUnidadeContextoFixo(false);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (salvando) return;
    const nextErrors = validarRegistrarContato(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const base = {
      condominioId: Number(form.condominioId),
      unidadeId: Number(form.unidadeId),
      responsavelId: form.responsavelId ? Number(form.responsavelId) : null,
      respondeu: form.respondeu,
      motivo:
        form.respondeu === "Sim" ? montarMotivoPendencia(form.motivo, form.motivoOutro) : "",
      assunto: form.assunto.trim(),
      descricao: form.descricao.trim(),
      status: statusRegistrarContato(form),
      dataProximaAcao: form.dataProximaAcao,
      proximaAcao: form.proximaAcao.trim(),
    };

    setSalvando(true);
    try {
      let salvos = 0;
      for (const canal of form.canais) {
        const response = await fetch("/api/atendimentos", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...base, canal }),
        });
        const payload = (await response.json()) as { error?: string; atendimento?: Atendimento };
        if (!response.ok) {
          throw new Error(payload.error ?? "Não foi possível salvar o atendimento.");
        }
        if (payload.atendimento) salvos += 1;
      }
      if (salvos > 0) void refetch();
      toast({
        variant: "success",
        title: salvos > 1 ? `${salvos} tentativas registradas` : "Atendimento registrado",
      });
      setForm(registrarContatoFormVazio());
      setUnidadeContextoFixo(false);
      setSheetOpen(false);
    } catch (error) {
      toast({
        variant: "error",
        title: "Falha ao salvar",
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setSalvando(false);
    }
  }

  const filaClassName = visaoGestao
    ? "min-w-0 w-full max-w-full"
    : "min-h-0 min-w-0 w-full max-w-full flex-1 overflow-hidden";

  const conteudoFila = (
    <>
      <OperacionalAtendimentosPanel />
      <FilaCobrancasPanel
        className={filaClassName}
        onAbrirRegistrarContato={abrirRegistrarContato}
      />
    </>
  );

  const corpoFila = (
    <div className="flex min-h-0 min-w-0 w-full max-w-full flex-1 flex-col overflow-hidden bg-surface-card">
      {conteudoFila}
    </div>
  );

  return (
    <WorkspaceShell>
      {visaoGestao ? (
        <div className="flex min-h-0 min-w-0 w-full max-w-full flex-1 flex-col overflow-hidden bg-surface-card">
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <PageHeader
              icon={ClipboardList}
              title="Atendimentos"
              description="Fila de cobrança da carteira: retornos, distribuição por RE e visão por condomínio ou atendente."
              className="bg-surface-card max-md:py-sm max-md:[&_h1]:leading-tight max-md:[&_p]:leading-snug"
              actions={
                <Button size="md" onClick={() => setDistribuicaoSheetOpen(true)}>
                  <Icon icon={Network} size="sm" />
                  Configurar Distribuição
                </Button>
              }
            />
            {conteudoFila}
          </div>
        </div>
      ) : visaoAdvogado ? (
        <div className="flex min-h-0 min-w-0 w-full max-w-full flex-1 flex-col overflow-hidden bg-surface-card">
          <PageHeader
            icon={Scale}
            title={copy.tituloPagina}
            description={copy.descricaoPagina}
            className="shrink-0 border-b border-border-subtle bg-secondary-fixed/15 max-md:py-sm max-md:[&_h1]:leading-tight max-md:[&_p]:leading-snug"
          />
          {corpoFila}
        </div>
      ) : (
        corpoFila
      )}

      {visaoGestao ? (
        <DistribuicaoAutomaticaSheet
          open={distribuicaoSheetOpen}
          onOpenChange={setDistribuicaoSheetOpen}
        />
      ) : null}

      <RegistrarContatoSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        form={form}
        setForm={setForm}
        errors={errors}
        setErrors={setErrors}
        salvando={salvando}
        unidadeContextoFixo={unidadeContextoFixo}
        cadastros={cadastros}
        onSubmit={handleSave}
        onClose={closeSheet}
      />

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
    </WorkspaceShell>
  );
}

export default function AtendimentosPageRoute() {
  return (
    <Suspense fallback={<SkeletonAtendimentosOperacao label="Carregando atendimentos" />}>
      <AtendimentosPage />
    </Suspense>
  );
}
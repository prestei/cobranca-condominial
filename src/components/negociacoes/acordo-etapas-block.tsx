"use client";

import { Check, Circle, ListChecks } from "lucide-react";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { formatarData, type PropostaNegociacao } from "@/data/catalogo";
import type { ResumoAcordo } from "@/lib/acordos/resumo";
import {
  exibirAvisoMinutaSemParcelasCronograma,
  MENSAGEM_AVISO_MINUTA_SEM_PARCELAS,
} from "@/lib/negociacoes/helpers";
import { identificadorColaboradorPorId } from "@/lib/colaboradores/re";
import { useCadastros } from "@/context/cadastros-context";
import { useToast } from "@/components/ui/toast";
import { MinutaGerarBaixarButton } from "./minuta-gerar-baixar-button";
import { StatusAssinaturaClicksignBadge } from "./status-assinatura-clicksign-badge";
import {
  agreementPipelineProgress,
  agreementPipelineStepByKey,
  isAgreementPipelineManualStep,
  pendingAgreementPipelineStep,
  type AgreementPipelineManualStepKey,
} from "@/shared/lib/agreement-pipeline";

const ACAO_ETAPA: Record<AgreementPipelineManualStepKey, string> = {
  documents_sent: "Confirmar envio",
  confirmation: "Confirmar assinatura e pagamento",
  condo_boletos: "Confirmar envio dos boletos",
  forwarding: "Confirmar encaminhamento",
  homologation: "Confirmar homologação",
};

async function concluirEtapaApi(propostaId: number, step: AgreementPipelineManualStepKey) {
  const response = await fetch(`/api/propostas/${propostaId}/etapas`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ step }),
  });
  const payload = (await response.json()) as { error?: string };
  return { ok: response.ok, status: response.status, error: payload.error };
}

type PendenciaAtualProps = {
  proposta: PropostaNegociacao;
  podeConfirmarAcordo: boolean;
  podeRegistrarEtapa: boolean;
  onConfirmarProposta?: () => void;
  onEtapaConcluida?: () => void;
  className?: string;
};

export function AcordoPendenciaAtualAlert({
  proposta,
  podeConfirmarAcordo,
  podeRegistrarEtapa,
  onConfirmarProposta,
  onEtapaConcluida,
  className,
}: PendenciaAtualProps) {
  const { toast } = useToast();
  const [salvando, setSalvando] = useState(false);
  const etapaPendente = pendingAgreementPipelineStep(proposta);

  if (!etapaPendente) return null;

  async function concluir(step: AgreementPipelineManualStepKey) {
    if (salvando) return;
    setSalvando(true);
    try {
      const resultado = await concluirEtapaApi(proposta.id, step);
      if (!resultado.ok) {
        toast({ variant: "error", title: "Etapa", description: resultado.error ?? "Não foi possível concluir." });
        if (resultado.status === 409) onEtapaConcluida?.();
        return;
      }
      toast({ variant: "success", title: "Etapa concluída" });
      onEtapaConcluida?.();
    } finally {
      setSalvando(false);
    }
  }

  if (proposta.status === "Em análise") {
    return (
      <Alert
        variant="warning"
        title="Pendente: Atendimento e acordo"
        className={className}
        action={
          podeConfirmarAcordo && onConfirmarProposta ? (
            <Button type="button" size="sm" onClick={onConfirmarProposta}>
              Confirmar proposta
            </Button>
          ) : undefined
        }
      >
        {podeConfirmarAcordo
          ? onConfirmarProposta
            ? "Confirme a proposta para avançar no atendimento."
            : "Informe os termos do acordo e confirme para avançar no atendimento."
          : "Esta proposta ainda aguarda confirmação do acordo."}
      </Alert>
    );
  }

  if (proposta.status === "Aceita" && isAgreementPipelineManualStep(etapaPendente)) {
    const etapa = agreementPipelineStepByKey(etapaPendente);
    return (
      <Alert
        variant="warning"
        title={`Pendente: ${etapa.label}`}
        className={className}
        action={
          podeRegistrarEtapa ? (
            <Button type="button" size="sm" disabled={salvando} onClick={() => void concluir(etapaPendente)}>
              {salvando ? "Salvando…" : ACAO_ETAPA[etapaPendente]}
            </Button>
          ) : undefined
        }
      >
        {etapa.description}
      </Alert>
    );
  }

  return null;
}

type Props = {
  proposta: PropostaNegociacao;
  /** Resumo do acordo (parcelas no cronograma) — usado para aviso antes de gerar a minuta. */
  resumoAcordo?: ResumoAcordo | null;
  podeRegistrar: boolean;
  onChanged?: () => void;
  className?: string;
};

export function AcordoEtapasBlock({ proposta, resumoAcordo, podeRegistrar, onChanged, className }: Props) {
  const cadastros = useCadastros();
  const { toast } = useToast();
  const [salvando, setSalvando] = useState<string | null>(null);
  const progresso = agreementPipelineProgress(proposta);
  const avisoMinutaSemParcelas = exibirAvisoMinutaSemParcelasCronograma(proposta, resumoAcordo);

  async function concluir(step: AgreementPipelineManualStepKey) {
    if (salvando) return;
    setSalvando(step);
    try {
      const resultado = await concluirEtapaApi(proposta.id, step);
      if (!resultado.ok) {
        toast({ variant: "error", title: "Etapa", description: resultado.error ?? "Não foi possível concluir." });
        if (resultado.status === 409) onChanged?.();
        return;
      }
      toast({ variant: "success", title: "Etapa concluída" });
      onChanged?.();
    } finally {
      setSalvando(null);
    }
  }

  return (
    <section
      aria-label="Passo a passo do atendimento"
      className={["flex min-w-0 flex-col gap-md", className].filter(Boolean).join(" ")}
    >
      <div className="flex flex-col gap-sm min-[768px]:flex-row min-[768px]:flex-wrap min-[768px]:items-center min-[768px]:justify-between">
        <h2 className="flex items-center gap-sm text-body-md font-semibold text-on-surface min-[768px]:text-headline-sm min-[768px]:font-semibold">
          <Icon icon={ListChecks} size="md" className="text-primary-container" aria-hidden />
          Passo a passo do atendimento
        </h2>
        {progresso.done ? (
          <span className="text-body-sm text-badge-success-emphasis">Todas as etapas concluídas</span>
        ) : progresso.interrupted ? (
          <span className="text-body-sm text-on-surface-variant">Fluxo encerrado</span>
        ) : progresso.pendingLabel ? (
          <Badge variant="secondary" className="max-w-full truncate">
            Pendente: {progresso.pendingLabel}
          </Badge>
        ) : null}
      </div>
      <div className="rounded-lg border border-border-subtle bg-surface-card p-md shadow-card min-[640px]:p-lg">
      <ol className="flex flex-col gap-sm">
        {progresso.steps.map((step, index) => {
          const atual = progresso.pendingStep === step.key;
          const etapaEnvioDocumentos = step.key === "documents_sent" && proposta.status === "Aceita";
          /** Card com cabeçalho próprio só enquanto a etapa 2 está em aberto; concluída, volta ao mesmo layout numerado das demais. */
          const ocultarCabecalhoLista = etapaEnvioDocumentos && !step.completed;
          const autor = step.completedById
            ? identificadorColaboradorPorId(step.completedById, cadastros)
            : "";
          return (
            <li
              key={step.key}
              className={[
                ocultarCabecalhoLista ? "block px-0 py-sm" : "flex gap-sm rounded-md px-sm py-sm",
              ].join(" ")}
            >
              {!ocultarCabecalhoLista ? (
                <span
                  className={[
                    "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full",
                    step.completed
                      ? "bg-badge-success-subtle text-badge-success-emphasis"
                      : atual
                        ? "bg-badge-secondary-subtle text-badge-secondary-emphasis"
                        : "bg-surface-subtle text-on-surface-variant",
                  ].join(" ")}
                  aria-hidden
                >
                  {step.completed ? <Icon icon={Check} size="sm" /> : <Icon icon={Circle} size="sm" />}
                </span>
              ) : null}
              <div className="min-w-0 flex-1">
                {!ocultarCabecalhoLista ? (
                  <>
                    <div className="flex min-w-0 flex-wrap items-center gap-sm">
                      <p className="text-body-sm font-medium text-on-surface">
                        {index + 1}. {step.label}
                      </p>
                      {step.key === "confirmation" && proposta.status === "Aceita" ? (
                        <StatusAssinaturaClicksignBadge
                          propostaId={proposta.id}
                          envelopeExiste={Boolean(proposta.minutaClicksignEnvelopeId?.trim())}
                          etapaAtual={atual}
                        />
                      ) : null}
                    </div>
                    <p className="text-body-sm text-on-surface-variant">{step.description}</p>
                  </>
                ) : null}
                {step.completed && step.completedAt ? (
                  <p className="mt-xs text-body-sm tabular-nums text-on-surface-variant">
                    Concluída em {formatarData(step.completedAt)}
                    {autor && autor !== "—" ? ` · ${autor}` : ""}
                  </p>
                ) : null}
                {atual && step.key === "agreement" ? (
                  <p className="mt-xs text-body-sm text-badge-secondary-emphasis">
                    Confirme o acordo nesta proposta para avançar.
                  </p>
                ) : null}
                {etapaEnvioDocumentos ? (
                  <div className={ocultarCabecalhoLista ? "" : "mt-sm"}>
                    {avisoMinutaSemParcelas ? (
                      <Alert variant="warning" title="Cronograma sem parcelas" className="mb-sm">
                        {MENSAGEM_AVISO_MINUTA_SEM_PARCELAS}
                      </Alert>
                    ) : null}
                    <MinutaGerarBaixarButton
                      propostaId={proposta.id}
                      unidadeId={proposta.unidadeId}
                      condominioId={proposta.condominioId}
                      minutaGoogleDocumentId={proposta.minutaGoogleDocumentId}
                      disabled={salvando != null}
                      cabecalhoEtapaEnvio={
                        ocultarCabecalhoLista
                          ? { indice: index + 1, titulo: step.label, descricao: step.description }
                          : undefined
                      }
                    >
                      {atual && podeRegistrar ? (
                        <Button
                          type="button"
                          size="sm"
                          disabled={salvando != null}
                          onClick={() => void concluir(step.key)}
                        >
                          <Icon icon={Check} size="sm" aria-hidden />
                          {salvando === step.key ? "Salvando…" : ACAO_ETAPA[step.key]}
                        </Button>
                      ) : null}
                    </MinutaGerarBaixarButton>
                  </div>
                ) : null}
                {atual && isAgreementPipelineManualStep(step.key) && step.key !== "documents_sent" && podeRegistrar ? (
                  <Button
                    type="button"
                    size="sm"
                    className="mt-sm"
                    disabled={salvando != null}
                    onClick={() => void concluir(step.key)}
                  >
                    {salvando === step.key ? "Salvando…" : ACAO_ETAPA[step.key]}
                  </Button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
      </div>
    </section>
  );
}

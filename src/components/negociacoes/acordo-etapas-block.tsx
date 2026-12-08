"use client";

import { Check, Circle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { formatarData, type PropostaNegociacao } from "@/data/catalogo";
import { identificadorColaboradorPorId } from "@/lib/colaboradores/re";
import { useCadastros } from "@/context/cadastros-context";
import { useToast } from "@/components/ui/toast";
import {
  agreementPipelineProgress,
  isAgreementPipelineManualStep,
  type AgreementPipelineManualStepKey,
} from "@/shared/lib/agreement-pipeline";

const ACAO_ETAPA: Record<AgreementPipelineManualStepKey, string> = {
  documents_sent: "Confirmar envio",
  confirmation: "Confirmar assinatura e pagamento",
  condo_boletos: "Confirmar envio dos boletos",
  forwarding: "Confirmar encaminhamento",
  homologation: "Confirmar homologação",
};

type Props = {
  proposta: PropostaNegociacao;
  podeRegistrar: boolean;
  onChanged?: () => void;
};

export function AcordoEtapasBlock({ proposta, podeRegistrar, onChanged }: Props) {
  const cadastros = useCadastros();
  const { toast } = useToast();
  const [salvando, setSalvando] = useState<string | null>(null);
  const progresso = agreementPipelineProgress(proposta);

  async function concluir(step: AgreementPipelineManualStepKey) {
    if (salvando) return;
    setSalvando(step);
    try {
      const response = await fetch(`/api/propostas/${proposta.id}/etapas`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        toast({ variant: "error", title: "Etapa", description: payload.error ?? "Não foi possível concluir." });
        return;
      }
      toast({ variant: "success", title: "Etapa concluída" });
      onChanged?.();
    } finally {
      setSalvando(null);
    }
  }

  return (
    <section className="flex flex-col gap-sm rounded-md border border-border-subtle bg-surface px-md py-md">
      <div className="flex flex-wrap items-baseline justify-between gap-sm">
        <p className="text-label-md text-on-surface">Passo a passo do atendimento</p>
        {progresso.done ? (
          <span className="text-body-sm text-badge-success-emphasis">Todas as etapas concluídas</span>
        ) : progresso.interrupted ? (
          <span className="text-body-sm text-on-surface-variant">Fluxo encerrado</span>
        ) : progresso.pendingLabel ? (
          <span className="text-body-sm font-medium text-brass">Pendente: {progresso.pendingLabel}</span>
        ) : null}
      </div>
      <ol className="flex flex-col gap-sm">
        {progresso.steps.map((step, index) => {
          const atual = progresso.pendingStep === step.key;
          const autor = step.completedById
            ? identificadorColaboradorPorId(step.completedById, cadastros)
            : "";
          return (
            <li
              key={step.key}
              className={[
                "flex gap-sm rounded-md px-sm py-sm",
                atual ? "bg-brass/10" : "",
              ].join(" ")}
            >
              <span
                className={[
                  "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full",
                  step.completed
                    ? "bg-badge-success-subtle text-badge-success-emphasis"
                    : atual
                      ? "bg-brass/20 text-brass"
                      : "bg-surface-subtle text-on-surface-variant",
                ].join(" ")}
                aria-hidden
              >
                {step.completed ? <Icon icon={Check} size="sm" /> : <Icon icon={Circle} size="sm" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-body-sm font-medium text-on-surface">
                  {index + 1}. {step.label}
                </p>
                <p className="text-body-sm text-on-surface-variant">{step.description}</p>
                {step.completed && step.completedAt ? (
                  <p className="mt-xs text-body-sm tabular-nums text-on-surface-variant">
                    Concluída em {formatarData(step.completedAt)}
                    {autor && autor !== "—" ? ` · ${autor}` : ""}
                  </p>
                ) : null}
                {atual && step.key === "agreement" ? (
                  <p className="mt-xs text-body-sm text-brass">
                    Confirme o acordo nesta proposta para avançar.
                  </p>
                ) : null}
                {atual && isAgreementPipelineManualStep(step.key) && podeRegistrar ? (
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
    </section>
  );
}

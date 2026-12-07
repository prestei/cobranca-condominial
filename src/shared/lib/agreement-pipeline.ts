import type { PropostaNegociacao } from "@/data/catalogo";

/** Etapas operacionais de cada acordo, na ordem em que a equipe as cumpre. */
export const AGREEMENT_PIPELINE_STEPS = [
  {
    key: "agreement",
    label: "Atendimento e acordo",
    description: "Conversar com o condômino e fechar o acordo.",
  },
  {
    key: "documents_sent",
    label: "Envio dos documentos",
    description: "Enviar o termo do acordo e o boleto dos honorários advocatícios.",
  },
  {
    key: "confirmation",
    label: "Confirmação",
    description: "Conferir se o condômino assinou o termo e pagou o boleto dos honorários.",
  },
  {
    key: "condo_boletos",
    label: "Boletos do condomínio",
    description: "Enviar ao condômino os demais boletos, pagos ao condomínio.",
  },
  {
    key: "forwarding",
    label: "Encaminhamento",
    description:
      "Enviar o termo assinado e o documento de identidade do condômino ao grupo de desistências e homologações.",
  },
  {
    key: "homologation",
    label: "Homologação",
    description: "Confirmar que o termo encaminhado ao grupo foi homologado.",
  },
] as const;

export type AgreementPipelineStepKey = (typeof AGREEMENT_PIPELINE_STEPS)[number]["key"];

export type AgreementPipelineStep = (typeof AGREEMENT_PIPELINE_STEPS)[number];

/** Campos persistidos das etapas 2–6 (a etapa 1 usa o acordo confirmado). */
export type AgreementPipelineFields = {
  documentsSentAt: string;
  documentsSentById: number | null;
  confirmationAt: string;
  confirmationById: number | null;
  condoBoletosSentAt: string;
  condoBoletosSentById: number | null;
  forwardedAt: string;
  forwardedById: number | null;
  homologatedAt: string;
  homologatedById: number | null;
};

export function emptyAgreementPipelineFields(): AgreementPipelineFields {
  return {
    documentsSentAt: "",
    documentsSentById: null,
    confirmationAt: "",
    confirmationById: null,
    condoBoletosSentAt: "",
    condoBoletosSentById: null,
    forwardedAt: "",
    forwardedById: null,
    homologatedAt: "",
    homologatedById: null,
  };
}

const MANUAL_STEPS = [
  "documents_sent",
  "confirmation",
  "condo_boletos",
  "forwarding",
  "homologation",
] as const satisfies readonly AgreementPipelineStepKey[];

export type AgreementPipelineManualStepKey = (typeof MANUAL_STEPS)[number];

export function isAgreementPipelineManualStep(value: string): value is AgreementPipelineManualStepKey {
  return (MANUAL_STEPS as readonly string[]).includes(value);
}

export function agreementPipelineStepByKey(key: AgreementPipelineStepKey): AgreementPipelineStep {
  const step = AGREEMENT_PIPELINE_STEPS.find((item) => item.key === key);
  if (!step) {
    throw new Error(`Etapa de acordo desconhecida: ${key}`);
  }
  return step;
}

function timestampPreenchido(value: string | null | undefined): boolean {
  return Boolean(value?.trim());
}

function etapaConcluida(proposta: PropostaNegociacao, key: AgreementPipelineStepKey): boolean {
  if (key === "agreement") {
    return proposta.status === "Aceita" && timestampPreenchido(proposta.acordoConfirmadoEm);
  }
  if (key === "documents_sent") return timestampPreenchido(proposta.documentsSentAt);
  if (key === "confirmation") return timestampPreenchido(proposta.confirmationAt);
  if (key === "condo_boletos") return timestampPreenchido(proposta.condoBoletosSentAt);
  if (key === "forwarding") return timestampPreenchido(proposta.forwardedAt);
  return timestampPreenchido(proposta.homologatedAt);
}

function timestampDaEtapa(proposta: PropostaNegociacao, key: AgreementPipelineStepKey): string {
  if (key === "agreement") return proposta.acordoConfirmadoEm;
  if (key === "documents_sent") return proposta.documentsSentAt;
  if (key === "confirmation") return proposta.confirmationAt;
  if (key === "condo_boletos") return proposta.condoBoletosSentAt;
  if (key === "forwarding") return proposta.forwardedAt;
  return proposta.homologatedAt;
}

function autorDaEtapa(proposta: PropostaNegociacao, key: AgreementPipelineStepKey): number | null {
  if (key === "agreement") return proposta.acordoConfirmadoPorId;
  if (key === "documents_sent") return proposta.documentsSentById;
  if (key === "confirmation") return proposta.confirmationById;
  if (key === "condo_boletos") return proposta.condoBoletosSentById;
  if (key === "forwarding") return proposta.forwardedById;
  return proposta.homologatedById;
}

export type AgreementPipelineProgress = {
  steps: Array<{
    key: AgreementPipelineStepKey;
    label: string;
    description: string;
    completed: boolean;
    completedAt: string;
    completedById: number | null;
  }>;
  pendingStep: AgreementPipelineStepKey | null;
  pendingLabel: string | null;
  done: boolean;
  interrupted: boolean;
};

export function pipelineInterrompido(status: string): boolean {
  return status === "Recusada" || status === "Cancelada";
}

/** Etapa atual em aberto; nulo se o fluxo acabou ou foi recusado/cancelado. */
export function pendingAgreementPipelineStep(proposta: PropostaNegociacao): AgreementPipelineStepKey | null {
  if (pipelineInterrompido(proposta.status)) return null;
  for (const step of AGREEMENT_PIPELINE_STEPS) {
    if (!etapaConcluida(proposta, step.key)) return step.key;
  }
  return null;
}

export function agreementPipelineProgress(proposta: PropostaNegociacao): AgreementPipelineProgress {
  const interrupted = pipelineInterrompido(proposta.status);
  const steps = AGREEMENT_PIPELINE_STEPS.map((step) => ({
    key: step.key,
    label: step.label,
    description: step.description,
    completed: etapaConcluida(proposta, step.key),
    completedAt: timestampDaEtapa(proposta, step.key),
    completedById: autorDaEtapa(proposta, step.key),
  }));
  const pendingStep = interrupted ? null : pendingAgreementPipelineStep(proposta);
  return {
    steps,
    pendingStep,
    pendingLabel: pendingStep ? agreementPipelineStepByKey(pendingStep).label : null,
    done: !interrupted && pendingStep == null,
    interrupted,
  };
}

export function applyAgreementPipelineCompletion(
  proposta: PropostaNegociacao,
  step: AgreementPipelineManualStepKey,
  at: string,
  userId: number,
): PropostaNegociacao {
  if (step === "documents_sent") {
    return { ...proposta, documentsSentAt: at, documentsSentById: userId };
  }
  if (step === "confirmation") {
    return { ...proposta, confirmationAt: at, confirmationById: userId };
  }
  if (step === "condo_boletos") {
    return { ...proposta, condoBoletosSentAt: at, condoBoletosSentById: userId };
  }
  if (step === "forwarding") {
    return { ...proposta, forwardedAt: at, forwardedById: userId };
  }
  return { ...proposta, homologatedAt: at, homologatedById: userId };
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SkeletonCardList } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { formatarData, type PropostaNegociacao } from "@/data/catalogo";
import { AcordoAcompanhamentoBlock } from "@/components/negociacoes/acordo-acompanhamento-block";
import { AcordoEtapasBlock } from "@/components/negociacoes/acordo-etapas-block";
import { PropostaDetalheResumo } from "@/components/negociacoes/proposta-detalhe-resumo";
import { PropostaEdicaoSheet } from "@/components/negociacoes/proposta-edicao-sheet";
import { PropostaMinutaSheet } from "@/components/negociacoes/proposta-minuta-sheet";
import { useCadastros, useCadastrosStatus } from "@/context/cadastros-context";
import { usePermissao } from "@/hooks/use-permissao";
import { podeDecidirStatusProposta } from "@/lib/negociacoes/helpers";
import type { PropostaNegociacaoDetalhe } from "@/lib/negociacoes/detalhe";
import { pendingAgreementPipelineStep, agreementPipelineStepByKey } from "@/shared/lib/agreement-pipeline";

const badgeStatus: Record<string, "success" | "secondary" | "error" | "neutral"> = {
  "Em análise": "secondary",
  Aceita: "success",
  Recusada: "error",
  Cancelada: "neutral",
};

type Props = {
  propostaId: string | null;
  /** Quando false, não dispara fetch (ex.: sheet fechado). */
  ativo?: boolean;
  onChanged?: () => void;
  className?: string;
};

export function PropostaNegociacaoDetalheConteudo({
  propostaId,
  ativo = true,
  onChanged,
  className,
}: Props) {
  const { toast } = useToast();
  const cadastros = useCadastros();
  const { refetch } = useCadastrosStatus();
  const { pode, permissoes } = usePermissao();
  const podeEditar = pode("atendimentos", "editar") || pode("negociacoes", "editar");
  const podeConfirmarAcordo = podeDecidirStatusProposta(permissoes, "Aceita");

  const [detalhe, setDetalhe] = useState<PropostaNegociacaoDetalhe | null>(null);
  const [loading, setLoading] = useState(false);
  const [sheetAberto, setSheetAberto] = useState(false);

  const carregar = useCallback(async () => {
    if (!propostaId) {
      setDetalhe(null);
      return;
    }
    setLoading(true);
    try {
      const response = await fetch(`/api/propostas/${propostaId}`, { credentials: "same-origin" });
      const payload = (await response.json()) as {
        error?: string;
        detalhe?: PropostaNegociacaoDetalhe;
        proposta?: PropostaNegociacao;
      };
      if (!response.ok || !payload.detalhe) {
        setDetalhe(null);
        toast({ variant: "error", title: "Proposta", description: payload.error ?? "Erro ao carregar." });
        return;
      }
      setDetalhe(payload.detalhe);
    } finally {
      setLoading(false);
    }
  }, [propostaId, toast]);

  useEffect(() => {
    if (!ativo) {
      setDetalhe(null);
      return;
    }
    if (propostaId) void carregar();
    else setDetalhe(null);
  }, [ativo, propostaId, carregar]);

  if (!ativo || !propostaId) {
    return null;
  }

  if (loading) {
    return (
      <div className={className}>
        <SkeletonCardList rows={4} label="Carregando proposta" />
      </div>
    );
  }

  const proposta = detalhe?.proposta;
  if (!detalhe || !proposta) {
    return (
      <p className={`text-body-sm text-on-surface-variant ${className ?? ""}`}>
        Proposta não encontrada ou fora do seu escopo.
      </p>
    );
  }

  const etapaPendente = pendingAgreementPipelineStep(proposta);

  return (
    <div className={className}>
      <div className="flex flex-col gap-lg">
        <div className="flex flex-wrap items-center justify-between gap-sm">
          <Badge variant={badgeStatus[proposta.status] ?? "secondary"}>{proposta.status}</Badge>
          <time className="text-body-sm tabular-nums text-on-surface-variant" dateTime={proposta.criadoEm}>
            Criada em {formatarData(proposta.criadoEm)}
          </time>
        </div>
        {proposta.status === "Em análise" ? (
          <Alert
            variant="warning"
            title="Confirmação pendente"
            action={
              podeConfirmarAcordo ? (
                <Button type="button" size="sm" onClick={() => setSheetAberto(true)}>
                  Confirmar proposta
                </Button>
              ) : undefined
            }
          >
            {podeConfirmarAcordo
              ? "Confirme a proposta para avançar no atendimento."
              : "Esta proposta ainda aguarda confirmação do acordo."}
          </Alert>
        ) : proposta.status === "Aceita" && etapaPendente ? (
          <Alert variant="warning" title="Confirmação pendente">
            Pendente: {agreementPipelineStepByKey(etapaPendente).label}.
          </Alert>
        ) : null}
        <PropostaDetalheResumo
          proposta={proposta}
          condominioNome={detalhe.condominioNome}
          unidadeIdentificacao={detalhe.unidadeIdentificacao}
          devedorNome={detalhe.devedorNome}
          descontoConcedido={detalhe.descontoConcedido}
          descontoPercent={detalhe.descontoPercent}
          valorParcelaIndicativo={detalhe.valorParcelaIndicativo}
        />
        {proposta.observacoes ? (
          <p className="rounded-md border border-border-subtle bg-surface-subtle px-md py-sm text-body-sm text-on-surface-variant">
            {proposta.observacoes}
          </p>
        ) : null}
        {proposta.termosAprovados ? (
          <p className="rounded-md border border-primary-container/25 bg-primary-fixed/20 px-md py-sm text-body-sm text-on-surface">
            <span className="font-medium text-on-surface-variant">Termos aprovados: </span>
            {proposta.termosAprovados}
          </p>
        ) : null}
        <AcordoEtapasBlock
          proposta={proposta}
          podeRegistrar={pode("atendimentos", "criar") || pode("negociacoes", "criar") || podeEditar}
          onChanged={() => {
            void refetch();
            onChanged?.();
          }}
        />
        {proposta.status === "Aceita" ? (
          <AcordoAcompanhamentoBlock
            propostaId={proposta.id}
            quantidadeParcelas={proposta.quantidadeParcelas}
            podeRegistrar={pode("atendimentos", "criar") || pode("negociacoes", "criar")}
            podeCorrigir={podeEditar}
            onChanged={() => {
              void refetch();
              onChanged?.();
            }}
          />
        ) : null}
      </div>
      <PropostaEdicaoSheet
        open={sheetAberto}
        onOpenChange={setSheetAberto}
        detalhe={detalhe}
        cadastros={cadastros}
        intent="confirm"
        onSalvo={() => {
          void refetch();
          onChanged?.();
          void carregar();
        }}
      />
    </div>
  );
}

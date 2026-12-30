"use client";

import { CheckCircle2, Copy, FileWarning, Sparkles } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { PageMetric, PageMetrics } from "@/components/ui/page-metrics";
import type { ResultadoConfirmacaoModulo } from "@/shared/types/preview-importacao-modulo";
import {
  badgeVariantSituacaoImportacao,
  importacaoConcluidaOuParcial,
  rotuloSituacaoImportacao,
} from "@/shared/lib/importacao";
import { ImportacaoComplementoCadastroCondominios } from "@/components/importacao-aprovacao/importacao-complemento-cadastro-condominios";
import { ROTULO_MODULO_IMPORTACAO } from "@/components/importacao-pre-visualizacao/config-modulos";
import { formatarData } from "@/data/catalogo";

type Props = {
  resultado: ResultadoConfirmacaoModulo;
  moduloDestino: string;
  exibirManualProtegido?: boolean;
  permissaoEditarCondominio?: boolean;
};

export function ImportacaoResultado({
  resultado,
  moduloDestino,
  exibirManualProtegido,
  permissaoEditarCondominio = false,
}: Props) {
  const status = resultado.importacao.status;
  const situacaoRotulo = rotuloSituacaoImportacao(status);
  const parcial = situacaoRotulo.toLowerCase().includes("parcial");
  const sucesso = importacaoConcluidaOuParcial(status) && !parcial;
  const moduloRotulo = ROTULO_MODULO_IMPORTACAO[moduloDestino] ?? moduloDestino;

  return (
    <div className="flex flex-col gap-md">
      <Alert
        variant={sucesso ? "success" : parcial ? "warning" : "info"}
        title={sucesso ? "Importação concluída" : parcial ? "Importação concluída parcialmente" : "Importação finalizada"}
      >
        {sucesso
          ? "Os registros válidos foram gravados. Você pode fechar este assistente e conferir o histórico."
          : parcial
            ? "Parte dos registros foi gravada. Revise duplicados e erros na listagem de importações."
            : "Confira o resumo abaixo e o histórico para mais detalhes."}
      </Alert>

      <section className="rounded-lg border border-border-subtle bg-surface-card p-md shadow-card">
        <div className="mb-md flex flex-wrap items-center gap-sm">
          <h3 className="text-headline-sm text-on-surface">Relatório da importação</h3>
          <Badge variant={badgeVariantSituacaoImportacao(status)}>{situacaoRotulo}</Badge>
        </div>
        <dl className="grid gap-sm text-body-sm min-[480px]:grid-cols-2">
          <div className="min-w-0 min-[480px]:col-span-2">
            <dt className="text-on-surface-variant">Arquivo</dt>
            <dd className="font-medium text-on-surface">{resultado.importacao.arquivo}</dd>
          </div>
          <div>
            <dt className="text-on-surface-variant">Módulo</dt>
            <dd className="font-medium text-on-surface">{moduloRotulo}</dd>
          </div>
          <div>
            <dt className="text-on-surface-variant">Origem</dt>
            <dd className="font-medium text-on-surface">{resultado.importacao.origem || "—"}</dd>
          </div>
          {resultado.dataBase ? (
            <div className="min-[480px]:col-span-2">
              <dt className="text-on-surface-variant">Data-base</dt>
              <dd className="font-medium text-on-surface">
                {formatarData(resultado.dataBase)} — valores atualizados até esta data; dias de atraso = data-base
                menos o vencimento.
              </dd>
            </div>
          ) : null}
        </dl>
      </section>

      <PageMetrics aria-label="Resultado da gravação" desktopCols={2}>
        <PageMetric
          accent="primary"
          rotulo="Novos"
          valor={String(resultado.novos)}
          detalhe="Registros inseridos"
          icon={Sparkles}
          iconClassName="bg-primary-container/15"
        />
        <PageMetric
          accent="brass"
          rotulo="Atualizados"
          valor={String(resultado.atualizados)}
          detalhe="Registros alterados"
          icon={CheckCircle2}
          iconClassName="bg-brass/15"
        />
        <PageMetric
          accent="tertiary"
          rotulo="Duplicados"
          valor={String(resultado.duplicados)}
          detalhe="Ignorados · não gravados"
          icon={Copy}
        />
        <PageMetric
          accent="critical"
          rotulo="Erros na leitura"
          valor={String(resultado.erros)}
          detalhe="Linhas com falha"
          icon={FileWarning}
          iconClassName="bg-status-critical/15"
        />
        {exibirManualProtegido ? (
          <PageMetric
            rotulo="Manuais protegidos"
            valor={String(resultado.manualProtegido)}
            detalhe="Não sobrescritos"
            icon={FileWarning}
            iconClassName="bg-surface-subtle"
            iconToneClassName="text-on-surface-variant"
          />
        ) : null}
      </PageMetrics>

      {resultado.complementoCadastroCondominios?.length ? (
        <ImportacaoComplementoCadastroCondominios
          condominios={resultado.complementoCadastroCondominios}
          permissaoEditar={permissaoEditarCondominio}
        />
      ) : null}
    </div>
  );
}

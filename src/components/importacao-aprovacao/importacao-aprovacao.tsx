"use client";

import { useId } from "react";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Files,
  FileWarning,
  RefreshCw,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Icon } from "@/components/ui/icon";
import { formatarData, formatarMoeda } from "@/data/catalogo";
import type { ResumoAprovacaoImportacao } from "@/shared/types/import-approval";
import { ROTULO_MODULO_IMPORTACAO } from "@/components/importacao-pre-visualizacao/config-modulos";

export type ImportacaoAprovacaoProps = {
  resumo: ResumoAprovacaoImportacao;
  cienciaParcial: boolean;
  onCienciaParcialChange: (valor: boolean) => void;
  confirmacaoJaEnviada?: boolean;
};

const INDICADORES_RESUMO: Array<{
  chave: keyof Pick<
    ResumoAprovacaoImportacao,
    | "quantidadeTotal"
    | "registrosValidos"
    | "registrosAtencao"
    | "registrosErro"
    | "seraoIgnorados"
    | "seraoNovos"
    | "seraoAtualizados"
  >;
  rotulo: string;
  icone: LucideIcon;
  iconeBoxClass: string;
  destacar?: "atencao" | "erro";
}> = [
  {
    chave: "quantidadeTotal",
    rotulo: "Total",
    icone: Files,
    iconeBoxClass: "bg-primary-container/10 text-primary-container",
  },
  {
    chave: "registrosValidos",
    rotulo: "Válidos",
    icone: CheckCircle2,
    iconeBoxClass: "bg-tertiary-fixed/40 text-tertiary-container",
  },
  {
    chave: "registrosAtencao",
    rotulo: "Atenção",
    icone: AlertTriangle,
    iconeBoxClass: "bg-brass/15 text-brass",
    destacar: "atencao",
  },
  {
    chave: "registrosErro",
    rotulo: "Erros",
    icone: FileWarning,
    iconeBoxClass: "bg-status-critical/15 text-status-critical",
    destacar: "erro",
  },
  {
    chave: "seraoIgnorados",
    rotulo: "Já na base",
    icone: Ban,
    iconeBoxClass: "bg-surface-subtle text-on-surface-variant",
  },
  {
    chave: "seraoNovos",
    rotulo: "Novos",
    icone: Sparkles,
    iconeBoxClass: "bg-primary-container/10 text-primary-container",
  },
  {
    chave: "seraoAtualizados",
    rotulo: "Atualizações",
    icone: RefreshCw,
    iconeBoxClass: "bg-brass/15 text-brass",
  },
];

function destaquesGravacaoResumo(resumo: ResumoAprovacaoImportacao): string | null {
  const partes: string[] = [];
  if (resumo.seraoIgnorados > 0) {
    partes.push(
      `${resumo.seraoIgnorados} registro(s) já existem iguais no cadastro — a confirmação não grava de novo`,
    );
  }
  if (resumo.seraoDuplicadosNoArquivo > 0) {
    partes.push(
      `${resumo.seraoDuplicadosNoArquivo} linha(s) repetida(s) no arquivo — só a primeira de cada grupo será gravada`,
    );
  }
  if (resumo.seraoEmRevisao > 0) {
    partes.push(
      `${resumo.seraoEmRevisao} em revisão por diferença com a base — ficam de fora até você decidir na confirmação`,
    );
  } else if (resumo.registrosAtencao > 0 && resumo.seraoIgnorados === 0) {
    partes.push(`${resumo.registrosAtencao} com aviso na linha — confira na tabela antes de confirmar`);
  }
  if (partes.length === 0) return null;
  return partes.join(". ") + ".";
}

export function ImportacaoAprovacao({
  resumo,
  cienciaParcial,
  onCienciaParcialChange,
  confirmacaoJaEnviada = false,
}: ImportacaoAprovacaoProps) {
  const baseId = useId();
  const moduloRotulo = ROTULO_MODULO_IMPORTACAO[resumo.moduloDestino] ?? resumo.moduloDestino;
  const destaquesGravacao = destaquesGravacaoResumo(resumo);

  return (
    <div className="flex flex-col gap-md">
      {resumo.errosBloqueantes.length > 0 ? (
        <Alert variant="error" title="Confirmação bloqueada">
          {resumo.motivoBloqueio ?? resumo.errosBloqueantes.join(" ")}
        </Alert>
      ) : null}

      {resumo.arquivoJaImportado ? (
        <Alert variant="warning" title="Arquivo já importado">
          Este arquivo já foi gravado. Uma nova confirmação não duplicará registros.
        </Alert>
      ) : null}

      <section className="overflow-hidden rounded-xl border border-border-subtle bg-surface-card shadow-card">
        <div className="border-b border-border-subtle/80 bg-surface-subtle/50 px-md py-sm">
          <h3 className="text-label-lg font-semibold text-on-surface">Resumo da conferência</h3>
          <p
            className="mt-xs line-clamp-2 text-body-sm text-on-surface-variant"
            title={[moduloRotulo, resumo.origem, resumo.arquivo].join(" · ")}
          >
            <span className="font-medium text-on-surface">{moduloRotulo}</span>
            <span aria-hidden> · </span>
            {resumo.origem}
            <span aria-hidden> · </span>
            {resumo.arquivo}
            {resumo.dataBase ? (
              <>
                <span aria-hidden> · </span>
                Data-base{" "}
                <span className="font-medium tabular-nums text-on-surface">{formatarData(resumo.dataBase)}</span>
              </>
            ) : null}
          </p>
          {destaquesGravacao ? (
            <p className="mt-sm text-body-sm leading-snug text-on-surface-variant">{destaquesGravacao}</p>
          ) : null}
        </div>

        <dl className="grid grid-cols-2 gap-sm p-md min-[480px]:grid-cols-3 min-[768px]:grid-cols-4 min-[1200px]:grid-cols-7">
          {INDICADORES_RESUMO.map(({ chave, rotulo, icone, iconeBoxClass, destacar }) => {
            const valor = resumo[chave];
            const valorDestaque =
              destacar === "erro" && valor > 0
                ? "text-status-critical"
                : destacar === "atencao" && valor > 0
                  ? "text-brass"
                  : "text-on-surface";
            const boxClass =
              destacar && valor === 0 ? "bg-surface-subtle text-on-surface-variant" : iconeBoxClass;
            return (
              <div
                key={chave}
                className="flex min-w-0 items-center gap-sm rounded-lg border border-border-subtle/60 bg-surface-subtle/40 px-sm py-xs"
              >
                <span
                  className={`flex size-7 shrink-0 items-center justify-center rounded-md ${boxClass}`}
                  aria-hidden="true"
                >
                  <Icon icon={icone} size="sm" />
                </span>
                <div className="min-w-0 flex-1">
                  <dt className="truncate text-label-sm text-on-surface-variant" title={rotulo}>
                    {rotulo}
                  </dt>
                  <dd className={`text-headline-sm font-bold tabular-nums leading-tight ${valorDestaque}`}>
                    {valor}
                  </dd>
                </div>
              </div>
            );
          })}
        </dl>

        {resumo.totalFinanceiro ? (
          <div className="flex flex-wrap items-baseline justify-between gap-x-md gap-y-xs border-t border-border-subtle/80 bg-primary-fixed/20 px-md py-sm">
            <span className="text-label-lg text-on-surface">Total a gravar</span>
            <span className="text-headline-sm font-semibold tabular-nums text-on-surface">
              {formatarMoeda(resumo.totalFinanceiro.valor)}
            </span>
          </div>
        ) : null}
      </section>

      {resumo.importacaoParcial ? (
        <div className="rounded-lg border border-border-subtle p-md">
          <label className="flex cursor-pointer items-start gap-sm text-body-sm" htmlFor={`${baseId}-parcial`}>
            <input
              id={`${baseId}-parcial`}
              type="checkbox"
              className="mt-0.5"
              checked={cienciaParcial}
              disabled={!resumo.podeConfirmar || confirmacaoJaEnviada}
              onChange={(event) => onCienciaParcialChange(event.target.checked)}
            />
            <span>
              Estou ciente de que {resumo.exclusoesPorProblema} registro(s) não serão gravados por erro ou revisão
              {resumo.seraoIgnorados > 0
                ? ` e ${resumo.seraoIgnorados} já constam iguais na base (sem duplicar)`
                : ""}
              .
            </span>
          </label>
        </div>
      ) : null}
    </div>
  );
}

export function podeEnviarAprovacaoImportacao(
  resumo: ResumoAprovacaoImportacao,
  cienciaParcial: boolean,
  extras?: { processando?: boolean; confirmacaoJaEnviada?: boolean; permissaoAprovar?: boolean },
): boolean {
  if (extras?.processando || extras?.confirmacaoJaEnviada || extras?.permissaoAprovar === false) return false;
  if (!resumo.podeConfirmar) return false;
  if (resumo.importacaoParcial && !cienciaParcial) return false;
  return true;
}
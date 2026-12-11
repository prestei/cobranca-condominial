"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronUp, Eye, Handshake } from "lucide-react";
import { DebitosSelecaoInadimplencia } from "@/components/debitos/debitos-selecao-inadimplencia";
import type { EdicaoInlineRelatorioConfig } from "@/components/debitos/inadimplencia-relatorio-edicao-inline";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import {
  debitoEmAberto,
  formatarMoeda,
  persistedDebtBalanceAmount,
  type Cadastros,
  type Debito,
} from "@/data/catalogo";
import { debitosAbertosParaProposta, debitosInadimplenciaAtivaUnidade } from "@/shared/lib/fila-helpers";
import { useEdicaoInlineDebitos } from "@/hooks/use-edicao-inline-debitos";

type Props = {
  cadastros: Cadastros;
  unidadeId: number;
  totalRotulo: string | null;
  onFechar: () => void;
  onVerDetalhes: () => void;
  onFazerProposta: (debitoIds: number[]) => void;
  podeProposta: boolean;
  variante: "desktop" | "mobile";
};

export function FilaInadimplenciaDebitosExpandido({
  cadastros,
  unidadeId,
  totalRotulo,
  onFechar,
  onVerDetalhes,
  onFazerProposta,
  podeProposta,
  variante,
}: Props) {
  const debitos = useMemo(
    () => debitosInadimplenciaAtivaUnidade(cadastros, unidadeId),
    [cadastros, unidadeId],
  );
  const propostaIds = useMemo(() => debitosAbertosParaProposta(cadastros, unidadeId).map((d) => d.id), [cadastros, unidadeId]);

  const [selecionados, setSelecionados] = useState<Set<number>>(() => new Set(propostaIds));

  useEffect(() => {
    setSelecionados(new Set(propostaIds));
  }, [unidadeId, propostaIds.join(",")]);

  const totalInadimplencia = useMemo(() => {
    let soma = 0;
    for (const debito of debitos) {
      soma += persistedDebtBalanceAmount(debito);
    }
    return soma > 0 ? formatarMoeda(soma.toFixed(2)) : null;
  }, [debitos]);

  const totalSelecionado = useMemo(() => {
    let soma = 0;
    for (const debito of debitos) {
      if (!selecionados.has(debito.id)) continue;
      soma += persistedDebtBalanceAmount(debito);
    }
    return soma > 0 ? formatarMoeda(soma.toFixed(2)) : null;
  }, [debitos, selecionados]);

  const todosMarcados = propostaIds.length > 0 && propostaIds.every((id) => selecionados.has(id));

  function alternarTodos(checked: boolean) {
    setSelecionados(checked ? new Set(propostaIds) : new Set());
  }

  function alternarDebito(id: number, checked: boolean) {
    setSelecionados((atual) => {
      const proximo = new Set(atual);
      if (checked) proximo.add(id);
      else proximo.delete(id);
      return proximo;
    });
  }

  const idsProposta = [...selecionados].filter((id) => propostaIds.includes(id));
  const edicaoInlineDebitos = useEdicaoInlineDebitos(debitos);

  return (
    <PainelDebitos
      variante={variante}
      onFechar={onFechar}
      debitos={debitos}
      selecionados={selecionados}
      propostaIds={propostaIds}
      todosMarcados={todosMarcados}
      alternarTodos={alternarTodos}
      alternarDebito={alternarDebito}
      totalInadimplencia={totalInadimplencia}
      totalSelecionado={totalSelecionado}
      totalRotulo={totalRotulo}
      onVerDetalhes={onVerDetalhes}
      podeProposta={podeProposta}
      idsProposta={idsProposta}
      onFazerProposta={onFazerProposta}
      edicaoInline={edicaoInlineDebitos}
    />
  );
}

function PainelDebitos({
  variante,
  onFechar,
  debitos,
  selecionados,
  propostaIds,
  todosMarcados,
  alternarTodos,
  alternarDebito,
  totalInadimplencia,
  totalSelecionado,
  totalRotulo,
  onVerDetalhes,
  podeProposta,
  idsProposta,
  onFazerProposta,
  edicaoInline,
}: {
  variante: "desktop" | "mobile";
  onFechar: () => void;
  debitos: Debito[];
  selecionados: Set<number>;
  propostaIds: number[];
  todosMarcados: boolean;
  alternarTodos: (checked: boolean) => void;
  alternarDebito: (id: number, checked: boolean) => void;
  totalInadimplencia: string | null;
  totalSelecionado: string | null;
  totalRotulo: string | null;
  onVerDetalhes: () => void;
  podeProposta: boolean;
  idsProposta: number[];
  onFazerProposta: (debitoIds: number[]) => void;
  edicaoInline?: EdicaoInlineRelatorioConfig;
}) {
  return (
    <div
      className={
        variante === "desktop"
          ? "mx-sm mb-sm rounded-xl border border-border-subtle bg-surface-card p-md shadow-card"
          : "mt-sm rounded-xl border border-border-subtle bg-surface-card p-md shadow-card"
      }
    >
      <div className="mb-md flex flex-wrap items-start justify-between gap-sm">
        <h4 className="text-label-md font-semibold text-on-surface">Débitos vinculados</h4>
        <Button type="button" variant="ghost" size="sm" className="shrink-0 gap-xs" onClick={onFechar}>
          Fechar detalhes
          <Icon icon={ChevronUp} size="sm" aria-hidden />
        </Button>
      </div>

      {debitos.length === 0 ? (
        <p className="text-body-sm text-on-surface-variant">Nenhum débito operacional ativo nesta unidade.</p>
      ) : (
        <DebitosSelecaoInadimplencia
          debitos={debitos}
          selecionados={selecionados}
          onAlternarDebito={alternarDebito}
          onAlternarTodos={alternarTodos}
          edicaoInline={edicaoInline}
          layout={variante === "desktop" ? "tabela" : "lista"}
          podeMarcarDebito={debitoEmAberto}
        />
      )}

      <div className="mt-md flex flex-col gap-md border-t border-border-subtle/50 pt-md min-[640px]:flex-row min-[640px]:items-center min-[640px]:justify-between">
        <p className="text-body-md text-on-surface">
          Total desta inadimplência:{" "}
          <span className="font-semibold tabular-nums text-brass">
            {totalInadimplencia || totalRotulo || "—"}
          </span>
          {podeProposta && totalSelecionado && totalSelecionado !== totalInadimplencia ? (
            <span className="ms-sm text-body-sm text-on-surface-variant">
              (selecionados para proposta: {totalSelecionado})
            </span>
          ) : null}
        </p>
        <div className="flex flex-col gap-sm min-[480px]:flex-row min-[480px]:items-center">
          <Button type="button" variant="surface" size="sm" className="w-full min-[480px]:w-auto" onClick={onVerDetalhes}>
            <Icon icon={Eye} size="sm" aria-hidden />
            Ver detalhes
          </Button>
          {podeProposta ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="w-full min-[480px]:w-auto"
              disabled={idsProposta.length === 0}
              onClick={() => onFazerProposta(idsProposta)}
            >
              <Icon icon={Handshake} size="sm" aria-hidden />
              Fazer proposta
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
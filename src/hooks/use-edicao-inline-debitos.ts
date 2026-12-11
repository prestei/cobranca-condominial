"use client";

import { useCallback, useMemo } from "react";
import type {
  AlteracaoInlineRelatorioDebito,
  EdicaoInlineRelatorioConfig,
} from "@/components/debitos/inadimplencia-relatorio-edicao-inline";
import { useToast } from "@/components/ui/toast";
import { useCadastrosStatus } from "@/context/cadastros-context";
import { type Debito } from "@/data/catalogo";
import { corpoAtualizacaoDebito } from "@/lib/debitos/corpo-atualizacao-debito";
import { usePermissao } from "@/hooks/use-permissao";

/** Configura edição inline na tabela de débitos (mesmo fluxo da inadimplência). */
export function useEdicaoInlineDebitos(debitos: Debito[]): EdicaoInlineRelatorioConfig | undefined {
  const { pode } = usePermissao();
  const podeEditar = pode("debitos", "editar");
  const { refetchModulos } = useCadastrosStatus();
  const { toast } = useToast();

  const onSalvar = useCallback(
    async (alteracoes: AlteracaoInlineRelatorioDebito[]) => {
      try {
        for (const { debitoId, debito } of alteracoes) {
          const response = await fetch(`/api/debitos/${debitoId}`, {
            method: "PATCH",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(corpoAtualizacaoDebito(debito)),
          });
          if (!response.ok) {
            toast({ variant: "error", title: "Não foi possível salvar o débito." });
            return false;
          }
        }
        await refetchModulos(["debitos"]);
        toast({ variant: "success", title: "Débito atualizado." });
        return true;
      } catch {
        toast({ variant: "error", title: "Não foi possível salvar o débito." });
        return false;
      }
    },
    [refetchModulos, toast],
  );

  return useMemo(
    () => (podeEditar ? { debitos, onSalvar } : undefined),
    [debitos, onSalvar, podeEditar],
  );
}
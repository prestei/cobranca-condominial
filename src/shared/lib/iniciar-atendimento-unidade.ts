import {
  debitoEmAbertoOperacional,
  type Cadastros,
  type Unidade,
} from "@/data/catalogo";
import { unidadeElegivelFilaAtendimento } from "@/shared/lib/fila-helpers";

function unidadeTemNegociadorVigente(
  unidadeId: number,
  cadastros: Pick<Cadastros, "atribuicoesCobranca">,
): boolean {
  return cadastros.atribuicoesCobranca.some(
    (item) => item.unidadeId === unidadeId && !item.encerradoEm,
  );
}

/** Exibir «Iniciar atendimento»: sem negociador na carteira e elegível (fila ou débito em aberto). */
export function unidadePodeIniciarAtendimento(
  unidade: Pick<Unidade, "id" | "status" | "situacao">,
  cadastros: Pick<Cadastros, "propostasNegociacao" | "debitos" | "atribuicoesCobranca">,
): boolean {
  if (unidade.status === "Inativa") return false;
  if (unidadeTemNegociadorVigente(unidade.id, cadastros)) return false;
  if (unidadeElegivelFilaAtendimento(unidade, cadastros)) return true;
  return cadastros.debitos.some(
    (debito) => debito.unidadeId === unidade.id && debitoEmAbertoOperacional(debito),
  );
}

export type IniciarAtendimentoUnidadeInput = {
  unidadeId: number;
  condominioId: number;
};

export type IniciarAtendimentoUnidadeResult =
  | { ok: true; atribuicaoCriada?: boolean }
  | { ok: false; error: string };

export async function iniciarAtendimentoUnidadeApi(
  input: IniciarAtendimentoUnidadeInput,
): Promise<IniciarAtendimentoUnidadeResult> {
  const response = await fetch("/api/atendimentos/iniciar", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const body = (await response.json().catch(() => ({}))) as {
    error?: string;
    atribuicaoCriada?: boolean;
  };
  if (!response.ok) {
    return { ok: false, error: body.error ?? "Não foi possível iniciar o atendimento." };
  }
  return { ok: true, atribuicaoCriada: body.atribuicaoCriada };
}

export function rotaAtendimentosParaUnidade(unidadeId: number, condominioId?: number): string {
  const params = new URLSearchParams({ unidade: String(unidadeId) });
  if (condominioId != null && condominioId > 0) {
    params.set("condominio", String(condominioId));
  }
  return `/atendimentos?${params.toString()}`;
}
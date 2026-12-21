import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { FilaCobrancaItem } from "@/shared/types/fila";

function compararUltimoAtendimentoDesc(a: FilaCobrancaItem, b: FilaCobrancaItem): number {
  const left = a.ultimoAtendimento ?? "";
  const right = b.ultimoAtendimento ?? "";
  const factor = -1;
  const cmp = left.localeCompare(right, "pt-BR") * factor;
  if (cmp !== 0) return cmp;
  const cond = a.condominioId - b.condominioId;
  if (cond !== 0) return cond;
  return a.identificacao.localeCompare(b.identificacao, "pt-BR", { numeric: true });
}

function item(parcial: Partial<FilaCobrancaItem> & Pick<FilaCobrancaItem, "unidadeId" | "identificacao">): FilaCobrancaItem {
  return {
    condominioId: 1,
    bloco: "",
    situacao: "Em cobrança",
    codigoRe: "RE-10000",
    nomeAtendente: "Teste",
    atendenteId: 1,
    valorInadimplencia: null,
    diasAtrasoMax: 30,
    ultimoAtendimento: null,
    proximoRetorno: null,
    proximoRetornoAtendimentoId: null,
    retornoSituacao: "",
    negociacao: null,
    ...parcial,
  };
}

describe("fila operação — ordenação por último contato", () => {
  test("contato mais recente (ex.: disparo WhatsApp) sobe para o topo", () => {
    const lista = [
      item({ unidadeId: 4, identificacao: "004", ultimoAtendimento: "2026-12-21T10:23:00" }),
      item({ unidadeId: 150, identificacao: "150", ultimoAtendimento: "2026-12-21T14:47:00" }),
      item({ unidadeId: 25, identificacao: "025", ultimoAtendimento: "2026-12-21T09:00:00" }),
    ].sort(compararUltimoAtendimentoDesc);

    assert.deepEqual(
      lista.map((row) => row.unidadeId),
      [150, 4, 25],
    );
  });
});
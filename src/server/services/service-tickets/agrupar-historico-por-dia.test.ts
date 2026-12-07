import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { agruparItensRepetidosAgenda, type HistoricoAgendaItem } from "@/lib/atendimentos/agrupar-historico-por-dia";

function item(parcial: Partial<HistoricoAgendaItem>): HistoricoAgendaItem {
  return {
    id: "a1",
    tipo: "realizado",
    dataHora: "2026-12-07T14:13:00",
    hora: "14:13",
    unidadeId: 3,
    unidadeLabel: "COND · 003",
    condominioNome: "COND",
    canal: "Telefone",
    status: "Pendente",
    respondeu: "Não",
    motivo: "",
    proximaAcao: "",
    dataProximaAcao: "",
    ...parcial,
  };
}

describe("agruparItensRepetidosAgenda", () => {
  test("funde atendimentos iguais no mesmo horário", () => {
    const lista = [
      item({ id: "a1" }),
      item({ id: "a2" }),
      item({ id: "a3" }),
      item({ id: "b1", unidadeId: 1, hora: "14:00" }),
    ];
    const resultado = agruparItensRepetidosAgenda(lista);
    assert.equal(resultado.length, 2);
    const grupo = resultado.find((entrada) => entrada.unidadeId === 3);
    assert.equal(grupo?.quantidade, 3);
    assert.equal(grupo?.idsAgrupados?.length, 3);
  });
});
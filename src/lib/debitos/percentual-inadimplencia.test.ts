import assert from "node:assert/strict";
import test from "node:test";
import {
  formatarPercentualInadimplencia,
  percentuaisInadimplenciaCondominio,
  percentualInadimplenciaUnidades,
  percentualInadimplenciaValor,
  valorTotalEmitidoNoMes,
} from "./percentual-inadimplencia";
import type { Condominio, Debito } from "@/data/catalogo";

function condominio(id: number, issued?: Record<string, string>): Condominio {
  return {
    id,
    nome: `Cond ${id}`,
    identificadorExterno: "",
    status: "Ativo",
    advogados: [],
    administradora: "",
    cep: "",
    logradouro: "",
    numero: "",
    complemento: "",
    cidade: "",
    estado: "",
    observacao: "",
    delinquencyTrackingDays: null,
    issuedAmountsByMonth: issued,
  };
}

test("% de inadimplência (unidades) = unidades com débito vencido ÷ total de unidades × 100", () => {
  assert.equal(percentualInadimplenciaUnidades(2, 8), 25);
  assert.equal(percentualInadimplenciaUnidades(0, 10), 0);
  assert.equal(percentualInadimplenciaUnidades(3, 0), null);
});

test("% de inadimplência (valor) = vencido e não pago ÷ emitido no período × 100", () => {
  assert.equal(percentualInadimplenciaValor(1200, 10000), 12);
  assert.equal(percentualInadimplenciaValor(0, 8000), 0);
  assert.equal(percentualInadimplenciaValor(500, 0), null);
});

test("valor emitido no mês some os condomínios e não inventa mês ausente", () => {
  const comValor = [
    condominio(1, { "2026-11": "10000.00" }),
    condominio(2, { "2026-11": "5000.00" }),
  ];
  assert.equal(valorTotalEmitidoNoMes(comValor, "2026-11-11"), 15000);
  assert.equal(valorTotalEmitidoNoMes([condominio(1, { "2026-11": "10000.00" }), condominio(2)], "2026-11-11"), null);
  assert.equal(valorTotalEmitidoNoMes(comValor, "2026-12-01"), null);
  assert.equal(formatarPercentualInadimplencia(12.34), "12,3%");
  assert.equal(formatarPercentualInadimplencia(null), "—");
});

function debitoParcial(parcial: Pick<Debito, "id" | "unidadeId" | "identificadorExterno" | "valorOriginal" | "dataVencimento">): Debito {
  return {
    condominioId: 1,
    referencia: "11/2026",
    descricao: "Taxa",
    valor: parcial.valorOriginal,
    valorAtualizado: parcial.valorOriginal,
    multa: "",
    juros: "",
    correcao: "",
    status: "Vencido",
    dataPagamento: "",
    valorPago: "",
    origem: "manual",
    atualizadoEm: "",
    fonteValores: "origem",
    situacaoInadimplencia: "Ativa",
    usuarioPrescricaoId: null,
    prescritoEm: "",
    justificativaPrescricao: "",
    situacaoOperacional: "Em aberto",
    situacaoOperacionalAlteradaEm: "",
    usuarioSituacaoOperacionalId: null,
    ...parcial,
  };
}

test("percentuaisInadimplenciaCondominio aplica as fórmulas do glossário", () => {
  const condo = condominio(1, { "2026-11": "10000.00" });
  const debitos: Debito[] = [
    debitoParcial({
      id: 1,
      unidadeId: 10,
      identificadorExterno: "A1",
      valorOriginal: "2000.00",
      dataVencimento: "2026-11-05",
    }),
    debitoParcial({
      id: 2,
      unidadeId: 11,
      identificadorExterno: "A2",
      valorOriginal: "1000.00",
      dataVencimento: "2026-10-05",
    }),
  ];
  const pct = percentuaisInadimplenciaCondominio(debitos, "2026-11-11", condo, 8);
  assert.equal(pct.percentualValor, 20);
  assert.equal(pct.percentualUnidades, 25);
  assert.equal(pct.unidadesDevedoras, 2);
});

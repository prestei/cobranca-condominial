import assert from "node:assert/strict";
import { test } from "node:test";
import type { PropostaNegociacao } from "@/data/catalogo";
import type { ResumoAcordo } from "@/lib/acordos/resumo";
import { propostaAcordoQuitado } from "@/lib/negociacoes/proposta-acordo-quitado";

function proposta(partial: Partial<PropostaNegociacao> = {}): PropostaNegociacao {
  return {
    id: "p1",
    condominioId: 1,
    unidadeId: 1,
    valorProposto: "100.00",
    status: "Aceita",
    debitoIds: [],
    criadoEm: "2025-01-01",
    autorId: 1,
    ...partial,
  } as PropostaNegociacao;
}

function resumo(saldoRestante: string): ResumoAcordo {
  return {
    propostaId: "p1",
    unidadeId: 1,
    valorAcordado: "100.00",
    valorPagoConfirmado: "100.00",
    valorPagoInformado: "0.00",
    saldoRestante,
    parcelasTotal: 1,
    parcelasPagas: 1,
    parcelasPendentes: 0,
    parcelasVencidas: 0,
    parcelasCanceladas: 0,
    potencialDescumprimento: false,
    parcelas: [],
  };
}

test("propostaAcordoQuitado: Aceita com saldo zero", () => {
  assert.equal(propostaAcordoQuitado(proposta(), resumo("0.00")), true);
});

test("propostaAcordoQuitado: Aceita com saldo pendente", () => {
  assert.equal(propostaAcordoQuitado(proposta(), resumo("50.00")), false);
});

test("propostaAcordoQuitado: Em análise nunca quitada", () => {
  assert.equal(propostaAcordoQuitado(proposta({ status: "Em análise" }), resumo("0.00")), false);
});

test("propostaAcordoQuitado: sem resumo", () => {
  assert.equal(propostaAcordoQuitado(proposta(), undefined), false);
});
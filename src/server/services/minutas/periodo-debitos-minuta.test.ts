import assert from "node:assert/strict";
import test from "node:test";
import { debitoEhParcelaAcordoInadimplida } from "@/data/catalogo";
import {
  formatarPeriodoCompetencias,
  trechoParcelasAcordoInadimplidasClausula,
} from "./variaveis";
import type { Debito } from "@/data/catalogo";

test("formatarPeriodoCompetencias — meses não contíguos usa «e»", () => {
  assert.equal(
    formatarPeriodoCompetencias(["01/2026", "12/2026"]),
    "janeiro/2026 e dezembro/2026",
  );
});

test("formatarPeriodoCompetencias — sequência contígua usa «a»", () => {
  assert.equal(
    formatarPeriodoCompetencias(["06/2026", "07/2026", "08/2026", "09/2026"]),
    "junho/2026 a setembro/2026",
  );
});

test("debitoEhParcelaAcordoInadimplida — linha Acordo sem juros/multas", () => {
  const acordo = { descricao: "Acordo" } as Debito;
  const extrajudicial = { descricao: "ACORDO EXTRAJUDICIAL" } as Debito;
  const parcela = { descricao: "Parcela 3 do acordo" } as Debito;
  const juros = { descricao: "Juros" } as Debito;
  const cota = { descricao: "Cotas do Mês" } as Debito;
  assert.equal(debitoEhParcelaAcordoInadimplida(acordo), true);
  assert.equal(debitoEhParcelaAcordoInadimplida(extrajudicial), true);
  assert.equal(debitoEhParcelaAcordoInadimplida(parcela), true);
  assert.equal(debitoEhParcelaAcordoInadimplida(juros), false);
  assert.equal(debitoEhParcelaAcordoInadimplida(cota), false);
});

test("trechoParcelasAcordoInadimplidasClausula", () => {
  assert.equal(trechoParcelasAcordoInadimplidasClausula(""), "");
  assert.equal(
    trechoParcelasAcordoInadimplidasClausula("janeiro/2026"),
    ", e às parcelas de acordo inadimplidas dos meses de janeiro/2026",
  );
});
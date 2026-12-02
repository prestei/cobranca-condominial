import assert from "node:assert/strict";
import test from "node:test";
import type { PropostaNegociacao, Unidade } from "@/data/catalogo";
import { unidadeElegivelFilaAtendimento } from "@/lib/fila/unidade-fila-atendimento";

const unidadeBase = (partial?: Partial<Unidade>): Unidade =>
  ({
    id: 1,
    condominioId: 10,
    identificacao: "101",
    bloco: "A",
    tipo: "Apartamento",
    status: "Ativa",
    situacao: "Em cobrança",
    ...partial,
  }) as Unidade;

const propostaBase = (partial?: Partial<PropostaNegociacao>): PropostaNegociacao =>
  ({
    id: "prop-1",
    unidadeId: 1,
    condominioId: 10,
    status: "Aceita",
    acordoConfirmadoEm: "2026-01-15T10:00:00.000Z",
    criadoEm: "2026-01-10T10:00:00.000Z",
    filaNegociacaoEm: "",
    ...partial,
  }) as PropostaNegociacao;

const cadastrosMinimo = (unidade: Unidade, propostas: PropostaNegociacao[]) =>
  ({ unidades: [unidade], propostasNegociacao: propostas, debitos: [] }) as never;

test("unidade em cobrança sem acordo confirmado permanece na fila de atendimento", () => {
  const unidade = unidadeBase();
  assert.equal(unidadeElegivelFilaAtendimento(unidade, cadastrosMinimo(unidade, [])), true);
});

test("unidade com proposta aceita e acordo confirmado sai da fila de atendimento", () => {
  const unidade = unidadeBase({ situacao: "Em acordo" });
  assert.equal(
    unidadeElegivelFilaAtendimento(unidade, cadastrosMinimo(unidade, [propostaBase()])),
    false,
  );
});

test("proposta em análise remove a unidade da fila de atendimento", () => {
  const unidade = unidadeBase();
  assert.equal(
    unidadeElegivelFilaAtendimento(
      unidade,
      cadastrosMinimo(unidade, [
        propostaBase({
          status: "Em análise",
          acordoConfirmadoEm: "",
          filaNegociacaoEm: "2026-01-12T10:00:00.000Z",
          filaNegociacaoPorId: 3,
        }),
      ]),
    ),
    false,
  );
});

test("proposta recusada permite a unidade voltar à fila de atendimento", () => {
  const unidade = unidadeBase();
  assert.equal(
    unidadeElegivelFilaAtendimento(
      unidade,
      cadastrosMinimo(unidade, [propostaBase({ status: "Recusada", acordoConfirmadoEm: "" })]),
    ),
    true,
  );
});
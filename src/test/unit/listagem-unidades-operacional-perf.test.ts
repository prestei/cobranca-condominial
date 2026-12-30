import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Atendimento, AtribuicaoCobranca, Cadastros, Debito, Unidade } from "@/data/catalogo";
import { buildContextoCobrancaUnidadePorIds } from "@/lib/debitos/recorte-listagem-operacional";
import { buildCadastrosOperacionalIndexes } from "@/shared/lib/cadastros-operacional-indexes";
import { contextoCobrancaUnidade } from "@/lib/debitos/recorte-listagem-operacional";
import { faseOperacionalUnidadeListagem } from "@/shared/lib/fase-operacional-unidade-listagem";

function unidade(id: number): Unidade {
  return {
    id,
    condominioId: 1,
    identificacao: String(id),
    bloco: "",
    tipo: "Apartamento",
    status: "Ativa",
    situacao: "Em cobrança",
  };
}

function cadastrosGrande(qtdUnidades: number, atendimentosPorUnidade: number): Cadastros {
  const unidades = Array.from({ length: qtdUnidades }, (_, i) => unidade(i + 1));
  const atendimentos: Atendimento[] = [];
  for (let u = 1; u <= qtdUnidades; u++) {
    for (let a = 0; a < atendimentosPorUnidade; a++) {
      atendimentos.push({
        id: u * 1000 + a,
        unidadeId: u,
        condominioId: 1,
        dataHora: `2026-12-${String((a % 28) + 1).padStart(2, "0")}T10:00:00`,
        dataProximaAcao: "",
        retornoConcluidoEm: "",
      } as Atendimento);
    }
  }
  const atribuicoesCobranca: AtribuicaoCobranca[] = unidades.map((item) => ({
    unidadeId: item.id,
    atendenteId: 2,
    encerradoEm: "",
  })) as AtribuicaoCobranca[];
  const debitos: Debito[] = unidades.map((item) => ({
    id: item.id,
    unidadeId: item.id,
    condominioId: 1,
    status: "Vencido",
    dataVencimento: "2025-01-01",
    dataPagamento: "",
    situacaoOperacional: "Em aberto",
  })) as Debito[];
  return {
    unidades,
    atendimentos,
    atribuicoesCobranca,
    debitos,
    propostasNegociacao: [],
    usuarios: [{ id: 2, nome: "Tatiane", codigoRe: "RE-10003" }],
  } as Cadastros;
}

describe("listagem unidades — custo das colunas operacionais", () => {
  test("índices + mapas: O(n) no catálogo, não O(unidades × atendimentos) por render", () => {
    const cadastros = cadastrosGrande(500, 40);
    const ids = cadastros.unidades.map((item) => item.id);

    const t0 = performance.now();
    for (let rep = 0; rep < 20; rep++) {
      for (const id of ids) {
        contextoCobrancaUnidade(cadastros, id);
      }
    }
    const lentoMs = performance.now() - t0;

    const t1 = performance.now();
    for (let rep = 0; rep < 20; rep++) {
      const indexes = buildCadastrosOperacionalIndexes(cadastros);
      const ctx = buildContextoCobrancaUnidadePorIds(cadastros, ids, indexes);
      for (const u of cadastros.unidades) {
        faseOperacionalUnidadeListagem(cadastros, u, {
          temDebitoOperacionalAberto: true,
          indexes,
        });
      }
      assert.equal(ctx.size, 500);
    }
    const indexadoMs = performance.now() - t1;

    assert.ok(
      indexadoMs < lentoMs * 0.35,
      `esperado caminho indexado mais rápido (indexado=${indexadoMs.toFixed(1)}ms, legado=${lentoMs.toFixed(1)}ms)`,
    );
  });
});
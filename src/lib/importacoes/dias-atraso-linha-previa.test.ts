import test from "node:test";
import assert from "node:assert/strict";
import type { LinhaPreVisualizacaoImportacaoUi } from "@/components/importacao-pre-visualizacao/types";
import { diasAtrasoLinhaPrevia } from "@/lib/importacoes/dias-atraso-linha-previa";

function linha(partial: Partial<LinhaPreVisualizacaoImportacaoUi>): LinhaPreVisualizacaoImportacaoUi {
  return {
    linha: 1,
    situacao: "valido",
    indicador: "valido",
    ignoradoPeloUsuario: false,
    ...partial,
  };
}

test("dias em atraso na prévia = data-base menos vencimento", () => {
  const item = linha({ resumo: { vencimento: "2026-11-01" } });
  assert.equal(diasAtrasoLinhaPrevia(item, "2026-11-11"), "10");
  assert.equal(diasAtrasoLinhaPrevia(item, "2026-10-31"), "—");
});

test("aceita vencimento em DD/MM/AAAA e editado em ISO", () => {
  const br = linha({ resumo: { vencimento: "01/11/2026" } });
  assert.equal(diasAtrasoLinhaPrevia(br, "2026-11-11"), "10");

  const editado = linha({
    resumo: { vencimento: "01/11/2026" },
    valoresEditados: { dataVencimento: "2026-11-05" },
  });
  assert.equal(diasAtrasoLinhaPrevia(editado, "2026-11-11"), "6");
});
import assert from "node:assert/strict";
import test from "node:test";
import { interpretarTextoInadimplenciaComPerfilLayout } from "@/lib/importacoes/inadimplencia/interpretar-inadimplencia-com-perfil-layout";
import { FORMATO_IMPORTACAO_RELATORIO_INADIMPLENCIA_IA_ESTRUTURA_V1 } from "@/lib/importacoes/inadimplencia/interpretar-relatorio-composicao";
import { normalizarPerfilLayoutInadimplenciaIa } from "@/lib/importacoes/inadimplencia/perfil-layout-inadimplencia-ia";

const TEXTO = `
CONDOMÍNIO EXEMPLO
Valores atualizados até 01/12/2026

0803 Central Park - Thelma Lopes da Silva

 Venc. Comp. Cód. Descrição Valor Juros Multa Atualiz. Honor. Total
 08/09/26 09/2026 582153 Cotas do Mês 990,00 17,49 19,80 0,00 205,46 1.232,75
`;

test("perfil IA — composição com estilo numero_rotulo_traco lê PDF inteiro", () => {
  const perfil = normalizarPerfilLayoutInadimplenciaIa({
    familia: "composicao",
    estilosUnidade: ["numero_rotulo_traco", "classico_traco"],
    responsavelNaLinhaSeguinte: true,
    indiciosColunaCod: true,
    temColunaCompetencia: true,
  });
  assert.ok(perfil);
  const relatorio = interpretarTextoInadimplenciaComPerfilLayout(TEXTO, perfil);
  assert.equal(relatorio.formato, FORMATO_IMPORTACAO_RELATORIO_INADIMPLENCIA_IA_ESTRUTURA_V1);
  assert.equal(relatorio.linhas.length, 1);
  assert.equal(relatorio.linhas[0]?.unidade, "0803");
});

test("normalizarPerfilLayoutInadimplenciaIa rejeita JSON sem familia", () => {
  assert.equal(normalizarPerfilLayoutInadimplenciaIa({ estilosUnidade: ["classico_traco"] }), null);
});
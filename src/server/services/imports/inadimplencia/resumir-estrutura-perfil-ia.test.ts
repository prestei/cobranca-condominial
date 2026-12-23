import assert from "node:assert/strict";
import test from "node:test";
import { PERFIL_COMPOSICAO_PADRAO, normalizarPerfilLayoutInadimplenciaIa } from "@/lib/importacoes/inadimplencia/perfil-layout-inadimplencia-ia";
import { resumirEstruturaPerfilInadimplencia } from "@/lib/importacoes/inadimplencia/resumir-estrutura-perfil-ia";

test("resumo de estrutura menciona ausência de coluna Comp.", () => {
  const perfil = normalizarPerfilLayoutInadimplenciaIa({
    familia: "composicao",
    estilosUnidade: ["classico_traco"],
    responsavelNaLinhaSeguinte: true,
    indiciosColunaCod: true,
    temColunaCompetencia: false,
  });
  assert.ok(perfil);
  const texto = resumirEstruturaPerfilInadimplencia(perfil);
  assert.match(texto, /sem coluna de competência/i);
});

test("perfil padrão aceita temColunaCompetencia null", () => {
  assert.equal(PERFIL_COMPOSICAO_PADRAO.temColunaCompetencia, null);
});
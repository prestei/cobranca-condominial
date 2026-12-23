import assert from "node:assert/strict";
import test from "node:test";
import { interpretarTextoContatosUnidadesComPerfilLayout } from "@/lib/importacoes/contatos-unidades/interpretar-contatos-com-perfil-layout";
import { FORMATO_IMPORTACAO_RELATORIO_CONTATOS_IA_ESTRUTURA_V1 } from "@/lib/importacoes/contatos-unidades/interpretar-relatorio-contatos";
import { normalizarPerfilLayoutContatosUnidadesIa } from "@/lib/importacoes/contatos-unidades/perfil-layout-contatos-unidades-ia";

const TEXTO = `
W045A CONDOMINIO TESTE (1)
Contatos das unidades
 Unidade   Nome/Telefone/Celular                                Tipo           Endereço
 130.1     TERRA NOVA RODOBENS LTDA                             Proprietário   AVENIDA AZALEIAS
`;

test("perfil IA contatos prioriza unidade pontuada", () => {
  const perfil = normalizarPerfilLayoutContatosUnidadesIa({
    estilosUnidadeInicioNome: ["pontuada", "bloco_apto", "simples"],
    indentacaoContinuacaoEndereco: 40,
    indentacaoMaxFragmentoNome: 40,
  });
  assert.ok(perfil);
  const resultado = interpretarTextoContatosUnidadesComPerfilLayout(TEXTO, perfil, 1);
  assert.equal(resultado.formato, FORMATO_IMPORTACAO_RELATORIO_CONTATOS_IA_ESTRUTURA_V1);
  assert.equal(resultado.linhas.length, 1);
  assert.equal(resultado.linhas[0]?.unidade, "130.1");
  assert.ok(resultado.inconsistencias.some((item) => item.codigo === "estrutural.perfil_layout_ia"));
});
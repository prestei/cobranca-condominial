import assert from "node:assert/strict";
import test from "node:test";
import {
  formatarContextoFalhaParaPromptIa,
  montarContextoFalhaLeituraDeterministicaInadimplencia,
} from "@/lib/importacoes/inadimplencia/contexto-falha-leitura-deterministica";
import { FORMATO_IMPORTACAO_RELATORIO_INADIMPLENCIA_COMPOSICAO_V1 } from "@/lib/importacoes/inadimplencia/interpretar-relatorio-composicao";

test("contexto de falha inclui registros zero e sem_registros no texto do prompt", () => {
  const contexto = montarContextoFalhaLeituraDeterministicaInadimplencia(
    {
      formato: FORMATO_IMPORTACAO_RELATORIO_INADIMPLENCIA_COMPOSICAO_V1,
      condominioNome: "Portal Teste",
      dataBase: "2022-09-21",
      linhas: [],
      subtotaisUnidade: [],
      totaisGerais: null,
      paginas: 1,
      inconsistencias: [
        {
          categoria: "estrutural",
          severidade: "erro",
          codigo: "estrutural.sem_registros",
          mensagem: "Nenhum débito foi extraído do relatório.",
        },
      ],
      matriz: [["Condomínio"]],
    },
    0,
  );
  const prompt = formatarContextoFalhaParaPromptIa(contexto);
  assert.match(prompt, /Registros de débito extraídos: 0/);
  assert.match(prompt, /estrutural\.sem_registros/);
  assert.match(prompt, /parser tradicional/i);
});
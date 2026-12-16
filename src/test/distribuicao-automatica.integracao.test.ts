import assert from "node:assert/strict";
import { beforeEach, describe, test } from "node:test";

process.env.NODE_ENV ??= "test";
process.env.AUTH_SECRET ??= "test-auth-secret-min-32-characters!!";

import { agoraIso } from "@/data/catalogo";
import { getCadastros, resetCadastrosParaTestes, setAtribuicoesCobranca } from "@/data/catalogo-store";
import {
  atualizarConfigDistribuicaoAutomatica,
  dispararDistribuicaoAutomaticaSeAtivada,
  executarDistribuicaoAutomatica,
} from "@/lib/distribuicao/service";
import { executarCicloDistribuicaoAutomatica } from "@/lib/distribuicao/job-periodico";

const ADMIN_ID = 1;
const RAQUEL_ID = 2;
const TASSIA_ID = 3;

function encerrarAtribuicaoVigente(unidadeId: number) {
  const agora = agoraIso();
  setAtribuicoesCobranca(
    getCadastros().atribuicoesCobranca.map((item) =>
      item.unidadeId === unidadeId && !item.encerradoEm ? { ...item, encerradoEm: agora } : item,
    ),
  );
}

function atendenteIdDaUnidade(unidadeId: number) {
  const vigente = getCadastros().atribuicoesCobranca.find(
    (item) => item.unidadeId === unidadeId && !item.encerradoEm,
  );
  return vigente?.atendenteId ?? null;
}

beforeEach(async () => {
  resetCadastrosParaTestes();
  await atualizarConfigDistribuicaoAutomatica(ADMIN_ID, { ativada: true, estrategia: "carga" });
});

describe("distribuição automática — disparo pós-importação", () => {
  test("não atribui unidades quando a opção está desativada", async () => {
    encerrarAtribuicaoVigente(3);
    await atualizarConfigDistribuicaoAutomatica(ADMIN_ID, { ativada: false });

    const resultado = await dispararDistribuicaoAutomaticaSeAtivada(ADMIN_ID, undefined, { unidadeIds: [3] });
    assert.equal(resultado, null);
    assert.equal(atendenteIdDaUnidade(3), null);
  });

  test("job de 5 minutos não distribui com opção desativada", async () => {
    encerrarAtribuicaoVigente(3);
    await atualizarConfigDistribuicaoAutomatica(ADMIN_ID, { ativada: false });

    const ciclo = await executarCicloDistribuicaoAutomatica();
    assert.equal(ciclo.executou, false);
    assert.equal(ciclo.motivo, "desativada");
    assert.equal(atendenteIdDaUnidade(3), null);
  });
});

describe("distribuição automática — estratégias", () => {
  test("carga equilibrada prioriza RE com menos unidades", async () => {
    encerrarAtribuicaoVigente(3);
    await atualizarConfigDistribuicaoAutomatica(ADMIN_ID, { estrategia: "carga" });

    const resultado = await executarDistribuicaoAutomatica(ADMIN_ID);
    assert.equal(resultado.atribuidas, 1);
    assert.equal(atendenteIdDaUnidade(3), TASSIA_ID);
  });

  test("por condomínio mantém RE que já atende o condomínio", async () => {
    encerrarAtribuicaoVigente(2);
    await atualizarConfigDistribuicaoAutomatica(ADMIN_ID, { estrategia: "condominio" });

    const resultado = await executarDistribuicaoAutomatica(ADMIN_ID);
    assert.equal(resultado.atribuidas, 1);
    assert.equal(atendenteIdDaUnidade(2), RAQUEL_ID);
  });

  test("rodízio alterna REs entre unidades pendentes", async () => {
    encerrarAtribuicaoVigente(2);
    encerrarAtribuicaoVigente(3);
    await atualizarConfigDistribuicaoAutomatica(ADMIN_ID, { estrategia: "rodizio" });

    const resultado = await executarDistribuicaoAutomatica(ADMIN_ID);
    assert.equal(resultado.atribuidas, 2);
    const re102 = atendenteIdDaUnidade(2);
    const re103 = atendenteIdDaUnidade(3);
    assert.notEqual(re102, re103);
    assert.ok(re102 === RAQUEL_ID || re102 === TASSIA_ID);
    assert.ok(re103 === RAQUEL_ID || re103 === TASSIA_ID);
  });

  test("por volume equilibra valor em aberto entre carteiras", async () => {
    encerrarAtribuicaoVigente(2);
    await atualizarConfigDistribuicaoAutomatica(ADMIN_ID, { estrategia: "volume" });

    const resultado = await executarDistribuicaoAutomatica(ADMIN_ID);
    assert.equal(resultado.atribuidas, 1);
    assert.equal(atendenteIdDaUnidade(2), RAQUEL_ID);
  });
});

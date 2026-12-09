import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { AgreementMinutaTemplate } from "@prisma/client";
import {
  removerCondominiosDeOutrasMinutas,
  selecionarMinutaParaCondominio,
} from "@/lib/minutas/resolver";
import { substituirMarcadoresMinuta } from "@/lib/minutas/preencher-variaveis";

function template(parcial: Partial<AgreementMinutaTemplate> & Pick<AgreementMinutaTemplate, "id">): AgreementMinutaTemplate {
  return {
    id: parcial.id,
    title: parcial.title ?? "T",
    type: parcial.type ?? "termo_acordo_extrajudicial",
    contentHtml: parcial.contentHtml ?? "<p>x</p>",
    templatePdf: parcial.templatePdf ?? null,
    isDefault: parcial.isDefault ?? false,
    condominiumsJson: parcial.condominiumsJson ?? null,
    createdAt: parcial.createdAt ?? new Date(),
    updatedAt: parcial.updatedAt ?? new Date(),
    createdById: parcial.createdById ?? null,
  };
}

describe("seleção de minuta por condomínio", () => {
  test("minuta específica vence a padrão", () => {
    const lista = [
      template({ id: "pad", isDefault: true }),
      template({ id: "esp", condominiumsJson: JSON.stringify([10, 20]) }),
    ];
    assert.equal(selecionarMinutaParaCondominio(lista, 10)?.id, "esp");
    assert.equal(selecionarMinutaParaCondominio(lista, 99)?.id, "pad");
  });
});

describe("exclusividade de condomínios", () => {
  test("remove vínculos antigos ao associar a outra minuta", () => {
    const lista = [
      template({ id: "a", condominiumsJson: JSON.stringify([1, 2]) }),
      template({ id: "b", condominiumsJson: JSON.stringify([3]) }),
    ];
    const patches = removerCondominiosDeOutrasMinutas(lista, "b", [2, 3]);
    const patchA = patches.find((item) => item.id === "a");
    assert.ok(patchA);
    assert.equal(patchA.condominiumsJson, JSON.stringify([1]));
  });
});

describe("marcadores", () => {
  test("substitui tokens conhecidos", () => {
    const html = substituirMarcadoresMinuta("<p>[CREDOR_NOME] – [UNIDADE]</p>", {
      CREDOR_NOME: "Condomínio Teste",
      UNIDADE: "101",
    });
    assert.match(html, /Condomínio Teste/);
    assert.match(html, /101/);
  });
});
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { PropostaNegociacao } from "@/data/catalogo";
import { urlExportarGoogleDocumento, urlEditarGoogleDocumento } from "@/lib/minutas/google-document";
import { cacheMinutaAindaValida } from "@/lib/minutas/minuta-export-cache";
import { emptyAgreementPipelineFields } from "@/shared/lib/agreement-pipeline";

function propostaBase(parcial: Partial<PropostaNegociacao> = {}): PropostaNegociacao {
  return {
    id: "p-cache",
    condominioId: 1,
    unidadeId: 1,
    usuarioId: 2,
    criadoEm: "2026-12-01T10:00:00",
    status: "Aceita",
    valorProposto: "1000.00",
    valorEntrada: "0.00",
    observacoes: "",
    debitoIds: [1],
    acordoConfirmadoEm: "2026-12-02T10:00:00",
    acordoConfirmadoPorId: 2,
    termosAprovados: "termos",
    advogadoResponsavelId: 5,
    valorDividaOriginal: "1200.00",
    valorDividaAtualizada: "1200.00",
    quantidadeParcelas: 3,
    valoresDefinidosPorId: 2,
    valoresAprovadosPorId: null,
    filaNegociacaoEm: "2026-12-01T10:00:00",
    filaNegociacaoPorId: 2,
    assuncaoJuridicaEm: "",
    assuncaoJuridicaPorId: null,
    encaminhamentoJuridicoAssuncaoId: "",
    ...emptyAgreementPipelineFields(),
    minutaGoogleDocumentId: "",
    minutaGoogleDocumentEm: "",
    ...parcial,
  };
}

describe("links de exportação da minuta", () => {
  test("exportação usa endpoint nativo do Google Docs", () => {
    const docId = "abc123XYZ";
    assert.equal(
      urlExportarGoogleDocumento(docId, "docx"),
      "https://docs.google.com/document/d/abc123XYZ/export?format=docx",
    );
    assert.equal(
      urlExportarGoogleDocumento(docId, "pdf"),
      "https://docs.google.com/document/d/abc123XYZ/export?format=pdf",
    );
    assert.ok(urlEditarGoogleDocumento(docId).includes(docId));
  });

  test("cache da minuta exige documento gerado após confirmação do acordo", () => {
    assert.equal(cacheMinutaAindaValida(propostaBase()), false);
    assert.equal(
      cacheMinutaAindaValida(
        propostaBase({
          minutaGoogleDocumentId: "doc-1",
          minutaGoogleDocumentEm: "2026-12-01T09:00:00",
        }),
      ),
      false,
    );
    assert.equal(
      cacheMinutaAindaValida(
        propostaBase({
          minutaGoogleDocumentId: "doc-1",
          minutaGoogleDocumentEm: "2026-12-03T10:00:00",
        }),
      ),
      true,
    );
  });
});
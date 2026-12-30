import assert from "node:assert/strict";
import test from "node:test";
import { montarResumoAprovacaoImportacao } from "@/lib/importacao-centro/resumo-aprovacao";
import type { PreviewImportacaoCentral } from "@/lib/importacao-centro/types";

function previewBase(parcial: Partial<PreviewImportacaoCentral>): PreviewImportacaoCentral {
  return {
    hashArquivo: "abc",
    formato: "debitos-v1",
    arquivo: "rel.pdf",
    origem: "PDF",
    quantidadeRegistros: 15,
    contadores: {
      novos: 8,
      atualizacoes: 0,
      duplicados: 7,
      erros: 0,
      atencao: 0,
      revisoes: 0,
      ignorados: 0,
      manual_protegido: 0,
    },
    arquivoJaImportado: true,
    inconsistenciasArquivo: [],
    linhas: [],
    amostraValida: [],
    ...parcial,
  };
}

test("arquivo já importado com linhas novas informa gravação pendente", () => {
  const linhas = [
    ...Array.from({ length: 7 }, (_, i) => ({
      linha: i + 2,
      situacao: "duplicado" as const,
      mensagem: "já na base",
    })),
    ...Array.from({ length: 8 }, (_, i) => ({
      linha: i + 9,
      situacao: "novo" as const,
    })),
  ];
  const resumo = montarResumoAprovacaoImportacao({
    moduloDestino: "debitos",
    preview: previewBase({ linhas }),
  });
  assert.equal(resumo.seraoGravados, 8);
  assert.match(resumo.mensagemImpacto ?? "", /8 registro\(s\).*serão gravados/i);
});
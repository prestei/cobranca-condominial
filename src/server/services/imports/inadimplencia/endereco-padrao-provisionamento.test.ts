import assert from "node:assert/strict";
import test from "node:test";
import type { Cadastros, Condominio } from "@/data/catalogo";
import type { ContextoLeituraImportacao } from "@/lib/importacao-centro/contexto-leitura-importacao";
import { resolverEnderecoPadraoCondominioProvisionamento } from "./provisionar-cadastros-debitos";

function leituraComCondominios(condominios: Pick<Condominio, "cidade" | "estado">[]): ContextoLeituraImportacao {
  const lista: Condominio[] = condominios.map((item, index) => ({
    id: index + 1,
    nome: `Condomínio ${index + 1}`,
    identificadorExterno: "",
    status: "Ativo",
    advogados: [],
    administradora: "",
    observacao: "",
    cidade: item.cidade,
    estado: item.estado,
  }));
  return {
    cadastros: { condominios: lista } as unknown as Cadastros,
    efeitos: {} as ContextoLeituraImportacao["efeitos"],
  };
}

test("endereço padrão do provisionamento — único município na carteira", () => {
  const leitura = leituraComCondominios([
    { cidade: "Feira de Santana", estado: "BA" },
    { cidade: "Feira de Santana", estado: "BA" },
  ]);
  assert.deepEqual(resolverEnderecoPadraoCondominioProvisionamento(0, leitura), {
    cidade: "Feira de Santana",
    estado: "BA",
  });
});

test("endereço padrão do provisionamento — vários municípios não assume o mais frequente", () => {
  const leitura = leituraComCondominios([
    { cidade: "Feira de Santana", estado: "BA" },
    { cidade: "Feira de Santana", estado: "BA" },
    { cidade: "Salvador", estado: "BA" },
  ]);
  assert.deepEqual(resolverEnderecoPadraoCondominioProvisionamento(0, leitura), {
    cidade: "",
    estado: "",
  });
});
import { describe, expect, test } from "vitest";
import {
  enderecoDevedorParaMinuta,
  nomeCondominioComPrefixoMinuta,
  nomeCredorCondominioParaMinuta,
  tituloAnexoUnidadeCredorMinuta,
  tituloAnexoUnidadeDevedorMinuta,
  tituloCabecalhoUnidadeCondominioMinuta,
  tituloUnidadeMinuta,
} from "@/lib/minutas/variaveis";

describe("minuta — unidade e condomínio", () => {
  test("nome do credor ganha prefixo Condomínio sem repetir", () => {
    expect(nomeCondominioComPrefixoMinuta("Residencial Floratta")).toBe("Condomínio Residencial Floratta");
    expect(nomeCondominioComPrefixoMinuta("Condomínio Residencial Floratta")).toBe(
      "Condomínio Residencial Floratta",
    );
    expect(nomeCondominioComPrefixoMinuta("CONDOMINIO EXEMPLO")).toBe("CONDOMINIO EXEMPLO");
    expect(nomeCredorCondominioParaMinuta("Residencial Floratta")).toBe("CONDOMÍNIO RESIDENCIAL FLORATTA");
  });

  test("título da unidade ignora bloco do cadastro", () => {
    expect(tituloUnidadeMinuta("203")).toBe("UNIDADE 203");
    expect(tituloCabecalhoUnidadeCondominioMinuta("0502", "Residencial Floratta")).toBe(
      "UNIDADE 0502 - CONDOMÍNIO RESIDENCIAL FLORATTA",
    );
    expect(tituloAnexoUnidadeCredorMinuta("203", "Residencial Floratta")).toBe(
      "UNIDADE 203 - CONDOMÍNIO RESIDENCIAL FLORATTA",
    );
    expect(tituloAnexoUnidadeDevedorMinuta("0502", "Maria da Silva")).toBe("0502 - MARIA DA SILVA");
  });

  test("endereço do devedor usa só identificação da unidade (sem bloco)", () => {
    const endereco = enderecoDevedorParaMinuta(
      {
        id: 1,
        nome: "Residencial Floratta",
        logradouro: "Alameda 10",
        numero: "S/N",
        complemento: "Conceição",
        cidade: "Feira de Santana",
        estado: "BA",
        cep: "44065280",
        identificadorExterno: "",
        cnpjCredor: "",
        advogados: [],
      },
      { identificacao: "203", bloco: "18" },
      "",
      "203",
    );
    expect(endereco).toContain("Unidade 203");
    expect(endereco).not.toContain("18");
    expect(endereco).toContain("Condomínio Residencial Floratta");
  });
});
import assert from "node:assert/strict";
import test from "node:test";
import {
  documentoExibicaoPreviaContato,
  enriquecerLinhasConferenciaContatosUnidades,
  montarResumoContatoDeDadosOriginais,
} from "@/lib/importacao-centro/adaptadores/contatos-unidades-resumo";
import {
  ehDocumentoProvisorioImportacaoContato,
  normalizarCpfCnpjImportacao,
} from "@/lib/importacao-centro/normalizacao-campos";

test("documento provisório IMPORT-CONT não gera erro de CPF/CNPJ", () => {
  const id = "IMPORT-CONT-ea9cf5fa222e";
  assert.equal(ehDocumentoProvisorioImportacaoContato(id), true);
  const norm = normalizarCpfCnpjImportacao(id);
  assert.equal(norm.erro, undefined);
  assert.equal(norm.normalizado, id);
  assert.equal(documentoExibicaoPreviaContato(id), "—");
});

test("resumo contatos — monta nome e unidade a partir dos dados originais da matriz", () => {
  const resumo = montarResumoContatoDeDadosOriginais({
    condominio: "Floratta",
    unidade: "01",
    bloco: "001",
    nome: "Pedro Lucas",
    telefone: "(31) 99999-0000",
    "e-mail": "pedro@exemplo.com",
    tipo: "Proprietário",
  });
  assert.match(resumo.responsavel, /pedro/i);
  assert.equal(resumo.unidade, "001 01");
  assert.match(resumo.email, /@/);
});

test("prévia contatos — linhas com erro ainda exibem resumo do arquivo", () => {
  const [linha] = enriquecerLinhasConferenciaContatosUnidades([
    {
      linha: 2,
      situacao: "erro",
      mensagem: "Unidade não encontrada no condomínio informado.",
      validacao: {
        identificador: "contatos-unidades:linha:2",
        linha: 2,
        dadosOriginais: {
          nome: "Pedro Lucas",
          unidade: "01",
          bloco: "001",
          telefone: "(31) 99999-0000",
          "e-mail": "pedro@exemplo.com",
          tipo: "Proprietário",
        },
        dadosNormalizados: null,
        inconsistencias: [],
        regrasAplicadas: [],
        resultado: "erro",
      },
    },
  ]);
  assert.match(linha!.resumo!.responsavel, /pedro/i);
  assert.equal(linha!.resumo!.unidade, "001 01");
  assert.match(linha!.resumo!.email, /@/);
});
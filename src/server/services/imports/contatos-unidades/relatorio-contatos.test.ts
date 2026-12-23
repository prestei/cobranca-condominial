import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  extrairDocumentoFiscalContato,
  interpretarPdfContatosUnidades,
  interpretarTextoRelatorioContatosUnidades,
  normalizarTelefoneRelatorioContato,
} from "@/lib/importacoes/contatos-unidades/interpretar-relatorio-contatos";
import { camposNovaUnidadeContato } from "@/lib/importacoes/contatos-unidades/importar-matriz";

const fixture = path.join(
  process.cwd(),
  "src/test/fixtures/relatorio-contatos-unidades-floratta.pdf",
);

test("telefone — DDD com zero de longa distância (075)", () => {
  assert.equal(normalizarTelefoneRelatorioContato("(075)98108-6270"), "(75) 98108-6270");
});

test("documento fiscal — não confunde celular com CPF", () => {
  const celular = "(31) 99999-1234";
  assert.equal(extrairDocumentoFiscalContato(`Rua A 100 ${celular}`), null);
  assert.equal(extrairDocumentoFiscalContato("CNPJ 12.345.678/0001-95"), "12345678000195");
});

test("relatório contatos das unidades — PDF Floratta", async () => {
  const buffer = readFileSync(fixture);
  const resultado = await interpretarPdfContatosUnidades(buffer);
  assert.ok(resultado);
  assert.ok(resultado.linhas.length > 10, `linhas=${resultado.linhas.length}`);
  const pedro = resultado.linhas.find((l) => /pedro lucas/i.test(l.nome));
  assert.equal(pedro?.unidade, "001 01");
  assert.equal(pedro?.tipoVinculo, "Proprietario");
  assert.match(pedro?.tipoRelatorio ?? "", /propriet/i);
  assert.match(pedro?.email ?? "", /@/);
  assert.match(pedro?.telefone ?? "", /\(75\)\s*98108-6270/);
  assert.equal("whatsapp" in (pedro ?? {}), false);
  assert.equal(pedro?.cpfCnpj, "05701227596");
  assert.match(pedro?.endereco ?? "", /Ayrton Senna/i);
  assert.match(pedro?.endereco ?? "", /101/);
  assert.equal(/\b05701227596\b/.test(pedro?.endereco ?? ""), false);
  assert.equal(/\b1 96\b/.test(pedro?.endereco ?? ""), false);
  assert.equal(/1,25/.test(pedro?.endereco ?? ""), false);
  const telPedro = (pedro?.telefone ?? "").replace(/\D/g, "");
  const docPedro = (pedro?.cpfCnpj ?? "").replace(/\D/g, "");
  if (docPedro.length === 11 && telPedro.length >= 10) {
    assert.notEqual(docPedro, telPedro, "CPF não pode ser o mesmo dígito do telefone");
    assert.notEqual(docPedro, telPedro.slice(-11));
  }
  const dependentes001 = resultado.linhas.filter(
    (l) => l.unidade === "001 01" && /dependente/i.test(l.tipoRelatorio),
  );
  assert.ok(dependentes001.length >= 1, "deve haver dependentes na unidade 001 01");
  const marianna = resultado.linhas.find((l) => /marianna agnes/i.test(l.nome));
  assert.ok(marianna, "contato no início da página seguinte deve herdar a unidade");
  assert.equal(marianna?.unidade, "303 02");
  assert.equal(marianna?.bloco, "303");
  const vandil = resultado.linhas.find((l) => /vandil vieira/i.test(l.nome));
  assert.match(vandil?.nome ?? "", /vandil vieira/i);
  assert.match(vandil?.tipoRelatorio ?? "", /residente/i);
  assert.equal(resultado.matriz[0]?.includes("Tipo"), true);
});

test("relatório contatos — Moradas do Parque: unidade + lote (Central Park) separados do nome", () => {
  const texto = `
W002C MORADAS DO PARQUE II (92)
Contatos das unidades
 Unidade   Nome/Telefone/Celular                                Tipo           Endereço                              CPF/CNPJ     E-mail
0101 Central Park    Jean Carlos Santos oliveira- Maria José Santos Oliveira      Proprietário        01170132502   jeancsoliveira@gmail.com
0102 Central Park    Adalmiro Medonça Lima                                        Proprietário        12250503591   adalmirolima@hotmail.com
           Jamile Oliveira-Filha                                        Inquilino
`;
  const resultado = interpretarTextoRelatorioContatosUnidades(texto, 1, {
    perfilLayout: {
      estilosUnidadeInicioNome: ["simples_rotulo_empreendimento", "bloco_apto", "pontuada", "simples"],
      indentacaoContinuacaoEndereco: 40,
      indentacaoMaxFragmentoNome: 40,
    },
  });
  const jean = resultado.linhas.find((l) => l.unidade === "0101" && /jean carlos/i.test(l.nome));
  assert.match(jean?.nome ?? "", /jean carlos/i);
  assert.equal(/central park/i.test(jean?.nome ?? ""), false);
  const adalmiro = resultado.linhas.find((l) => /adalmiro/i.test(l.nome));
  assert.equal(/central park/i.test(adalmiro?.nome ?? ""), false);
  const jamile = resultado.linhas.find((l) => /jamile/i.test(l.nome));
  assert.equal(jamile?.unidade, "0102");
});

test("relatório — unidade simples, código pontuado e continuação de página", () => {
  const texto = `
W045A CONDOMINIO MORADAS CLUB AZALEIAS (56)

Contatos das unidades

 Unidade   Nome/Telefone/Celular                                Tipo           Endereço                              CPF/CNPJ     E-mail                                    Fração
 001       JULIEL DOS SANTOS E SANTOS                           Proprietário   AVENIDA AZALEIAS                     05701227596   juliel_fsa@hotmail.com                          0
           75991077945                                                         REGISTRO - FEIRA DE SANTANA - BA -
           EVERALDO SILVA DOS SANTOS                            Residente      AVENIDA AZALEIAS - 001               84563508500   imoveisfs@gmail.com                             0
 025       VALMIR ARAUJO SOBRINHO                               Proprietário   AVENIDA AZALEIAS                     05531478542   valmir.fsa@globogmail.com                    0
           Higor Santana Silva De Oliveira ( Proprietário )     Residente      AVENIDA AZALEIAS - 025               04552496522   Oliveirahigor09@gmail.com                    0
 130.1     TERRA NOVA RODOBENS INCORPORADORA IMOBILIARIA - FEIRA DE     Proprietário   AVENIDA AZALEIAS                     09499527000187   Jacsonsantanavet@gmail.com
           SANTANA III - SPE LTDA.                                                     REGISTRO - FEIRA DE SANTANA - BA -
           11 2505-7650                                                                44073200
           Adailton Moraes De Matos Junior - PROPRIETÁRIO (leilão ) JACSON SANTOS     Residente      AVENIDA AZALEIAS - 536                   01074982517   jacson@example.com
           SANTANA -Proprietário                                                                     REGISTRO - FEIRA DE SANTANA - BA -
           +55 81 85111994                                                                           44073200
\f
 Unidade   Nome/Telefone/Celular                                Tipo           Endereço                              CPF/CNPJ     E-mail                                    Fração
           ALINE FRANCO DINIZ                                   Residente      AVENIDA AZALEIAS - 044               01570436576   alinefrancodiniz@gmail.com
 045       FULANO DE TAL SILVA                                  Proprietário   AVENIDA AZALEIAS                     02286695539   fulano@example.com                            0
`;
  const resultado = interpretarTextoRelatorioContatosUnidades(texto, 2);
  assert.equal(resultado.condominioNome, "CONDOMINIO MORADAS CLUB AZALEIAS");
  assert.equal(resultado.linhas.length, 8, `linhas=${resultado.linhas.length}`);
  assert.equal(resultado.linhas.some((l) => /^santana\s*-/i.test(l.nome)), false);

  const juliel = resultado.linhas.find((l) => /juliel/i.test(l.nome));
  assert.equal(juliel?.unidade, "001");
  assert.equal(juliel?.bloco, "");
  assert.equal(juliel?.tipoVinculo, "Proprietario");
  assert.equal(juliel?.cpfCnpj, "05701227596");
  assert.match(juliel?.telefone ?? "", /\(75\)\s*99107-7945/);
  assert.equal(juliel?.email, "juliel_fsa@hotmail.com");
  assert.match(juliel?.endereco ?? "", /AZALEIAS/i);
  assert.equal(/\b05701227596\b/.test(juliel?.endereco ?? ""), false);
  assert.equal(/99107/.test(juliel?.endereco ?? ""), false);
  assert.equal(/\s0$/.test(juliel?.endereco ?? ""), false);

  const everaldo = resultado.linhas.find((l) => /everaldo/i.test(l.nome));
  assert.equal(everaldo?.unidade, "001");
  assert.match(everaldo?.tipoRelatorio ?? "", /residente/i);

  const higor = resultado.linhas.find((l) => /higor santana/i.test(l.nome));
  assert.match(higor?.nome ?? "", /proprietário/i);
  assert.match(higor?.tipoRelatorio ?? "", /residente/i);
  assert.equal(higor?.unidade, "025");

  const terraNova = resultado.linhas.find((l) => /terra nova/i.test(l.nome));
  assert.equal(terraNova?.unidade, "130.1");
  assert.equal(terraNova?.bloco, "");
  assert.match(terraNova?.nome ?? "", /imobiliaria/i);
  assert.match(terraNova?.nome ?? "", /santana iii/i);
  assert.match(terraNova?.tipoRelatorio ?? "", /propriet/i);
  assert.equal(terraNova?.cpfCnpj, "09499527000187");
  assert.match(terraNova?.telefone ?? "", /\(11\)\s*2505-7650/);

  const adailton = resultado.linhas.find((l) => /adailton moraes/i.test(l.nome));
  assert.match(adailton?.nome ?? "", /santana/i);
  assert.match(adailton?.tipoRelatorio ?? "", /residente/i);
  assert.equal(adailton?.unidade, "130.1");
  assert.match(adailton?.telefone ?? "", /\(81\)\s*8511-1994|\(81\)\s*98511-1994/);

  const aline = resultado.linhas.find((l) => /aline franco/i.test(l.nome));
  assert.equal(aline?.unidade, "130.1");
  assert.equal(aline?.pagina, 2);

  const fulano = resultado.linhas.find((l) => /fulano de tal/i.test(l.nome));
  assert.equal(fulano?.unidade, "045");
  assert.equal(fulano?.bloco, "");

  const nova = camposNovaUnidadeContato("001", "");
  assert.equal(nova.identificacao, "001");
  assert.equal(nova.bloco, "");
  const pontuada = camposNovaUnidadeContato("130.1", "");
  assert.equal(pontuada.identificacao, "130.1");
});
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { interpretarTextoContatosUnidadesComPerfilLayout } from "@/lib/importacoes/contatos-unidades/interpretar-contatos-com-perfil-layout";
import {
  PERFIL_CONTATOS_PADRAO,
  PERFIL_CONTATOS_ROTULO_EMPREENDIMENTO,
  normalizarPerfilLayoutContatosUnidadesIa,
} from "@/lib/importacoes/contatos-unidades/perfil-layout-contatos-unidades-ia";
import { textoPareceContatosComRotuloEmpreendimentoAposUnidade } from "@/lib/importacoes/contatos-unidades/detectar-layout-relatorio-pdf";
import { interpretarTextoRelatorioContatosUnidades } from "@/lib/importacoes/contatos-unidades/interpretar-relatorio-contatos";
import { FORMATO_IMPORTACAO_RELATORIO_INADIMPLENCIA_IA_ESTRUTURA_V1 } from "@/lib/importacoes/inadimplencia/interpretar-relatorio-composicao";
import { interpretarTextoInadimplenciaComPerfilLayout } from "@/lib/importacoes/inadimplencia/interpretar-inadimplencia-com-perfil-layout";
import {
  interpretarTextoRelatorioInadimplenciaComposicao,
  FORMATO_IMPORTACAO_RELATORIO_INADIMPLENCIA_COMPOSICAO_V1,
} from "@/lib/importacoes/inadimplencia/interpretar-relatorio-composicao";
import {
  PERFIL_COMPOSICAO_PADRAO,
  normalizarPerfilLayoutInadimplenciaIa,
} from "@/lib/importacoes/inadimplencia/perfil-layout-inadimplencia-ia";
import { montarLeituraInadimplenciaComEstruturaIa } from "@/lib/importacoes/inadimplencia/tentar-leitura-pdf-ia-estrutura";
import { classificarEstruturaInadimplenciaPdf } from "@/lib/importacoes/inadimplencia/classificar-estrutura-inadimplencia-pdf";
import { openRouterConfigured } from "@/lib/openrouter/client";

const TEXTO_CONTATOS_MORADAS = `
W002C MORADAS DO PARQUE II (92)
Contatos das unidades
 Unidade   Nome/Telefone/Celular                                Tipo           Endereço                              CPF/CNPJ     E-mail
0101 Central Park    Jean Carlos Santos oliveira      Proprietário        01170132502   jeancsoliveira@gmail.com
0102 Central Park    Adalmiro Medonça Lima            Proprietário        12250503591   adalmirolima@hotmail.com
           Jamile Oliveira-Filha            Inquilino
`;

const TEXTO_INAD_NUMERO_ROTULO = `
W002C CONDOMINIO MORADAS DO PARQUE II (92)
Inadimplência com composição (detalhado)
Valores atualizados até 31/10/2026

0502 Central Park - Luis Carlos Suzart Silva

 Venc. Comp. Cód. Descrição Valor Juros Multa Atualiz. Honor. Total
 08/09/26 09/2026 582140 Cotas do Mês 990,00 17,49 19,80 0,00 205,46 1.232,75
`;

/** Layout real: código na linha; lote + responsável na seguinte sem traço (parser genérico não casa). */
const TEXTO_INAD_HYDE_DUAS_LINHAS = `
W002C CONDOMINIO MORADAS DO PARQUE II (92)
Valores atualizados até 31/10/2026

0503
Hyde Park Cesar Reis Principe Costa

 Venc. Comp. Cód. Descrição Valor Juros Multa Atualiz. Honor. Total
 08/09/26 09/2026 582140 Cotas do Mês 990,00 17,49 19,80 0,00 205,46 1.232,75
`;

/** Tabela sem coluna Comp. — sem perfil IA costuma zerar lançamentos. */
const TEXTO_INAD_SEM_COLUNA_COMP = `
W002C Portal das Hortênsias (33)
Inadimplência com composição (detalhado)
Valores atualizados até 21/09/2022

118 - Jose Afonso Semolini
Venc. Cód. Descrição Valor Juros Multa Atualiz. Honor. Total
10/09/17 6880 Taxa Condominial 729,07 808,28 26,80 610,95 217,51 2.392,61
`;

const perfilIaContatosMoradas = normalizarPerfilLayoutContatosUnidadesIa({
  estilosUnidadeInicioNome: ["simples_rotulo_empreendimento", "bloco_apto", "pontuada", "simples"],
  indentacaoContinuacaoEndereco: 40,
  indentacaoMaxFragmentoNome: 40,
});

const perfilIaInadNumeroRotulo = normalizarPerfilLayoutInadimplenciaIa({
  familia: "composicao",
  estilosUnidade: ["numero_rotulo_traco", "classico_traco"],
  responsavelNaLinhaSeguinte: true,
  indiciosColunaCod: true,
  temColunaCompetencia: true,
});

const perfilIaInadHyde = normalizarPerfilLayoutInadimplenciaIa({
  familia: "composicao",
  estilosUnidade: ["numero_rotulo_traco", "somente_codigo", "classico_traco"],
  responsavelNaLinhaSeguinte: true,
  indiciosColunaCod: true,
  temColunaCompetencia: true,
});

const perfilIaInadSemComp = normalizarPerfilLayoutInadimplenciaIa({
  familia: "composicao",
  estilosUnidade: [...PERFIL_COMPOSICAO_PADRAO.estilosUnidade],
  responsavelNaLinhaSeguinte: false,
  indiciosColunaCod: true,
  temColunaCompetencia: false,
});

test("contatos Moradas — sem simples_rotulo_empreendimento o lote fica no nome (cenário que a IA corrige)", () => {
  const semIa = interpretarTextoRelatorioContatosUnidades(TEXTO_CONTATOS_MORADAS, 1, {
    perfilLayout: PERFIL_CONTATOS_PADRAO,
  });
  const comIa = interpretarTextoContatosUnidadesComPerfilLayout(
    TEXTO_CONTATOS_MORADAS,
    perfilIaContatosMoradas!,
    1,
  );

  const jeanRuim = semIa.linhas.find((l) => /jean carlos/i.test(l.nome));
  assert.equal(jeanRuim?.unidade, "0101");
  assert.match(jeanRuim?.nome ?? "", /central park/i);

  const jean = comIa.linhas.find((l) => /jean carlos/i.test(l.nome));
  assert.equal(jean?.unidade, "0101");
  assert.equal(/central park/i.test(jean?.nome ?? ""), false);
  const jamile = comIa.linhas.find((l) => /jamile/i.test(l.nome));
  assert.equal(jamile?.unidade, "0102");
});

test("contatos Moradas — heurística automática exige 2+ linhas; com 1 linha cai no perfil padrão e suja o nome", () => {
  const umaLinha = `
W002C MORADAS DO PARQUE II (92)
Contatos das unidades
 Unidade   Nome/Telefone/Celular                                Tipo
0101 Central Park    Jean Carlos Santos oliveira      Proprietário   jeancsoliveira@gmail.com
`;
  const auto = interpretarTextoRelatorioContatosUnidades(umaLinha, 1);
  const comPerfilRotulo = interpretarTextoRelatorioContatosUnidades(umaLinha, 1, {
    perfilLayout: PERFIL_CONTATOS_ROTULO_EMPREENDIMENTO,
  });
  const jeanAuto = auto.linhas.find((l) => /jean carlos/i.test(l.nome));
  const jeanCorreto = comPerfilRotulo.linhas.find((l) => /jean carlos/i.test(l.nome));
  assert.match(jeanAuto?.nome ?? "", /central park/i, "sem 2 linhas modelo, PDF não ativa perfil de empreendimento");
  assert.equal(/central park/i.test(jeanCorreto?.nome ?? ""), false);
  assert.equal(jeanCorreto?.unidade, "0101");
});

test("contatos Moradas — heurística detecta o layout, mas só o fluxo PDF aplica; perfil explícito/IA limpa nomes", () => {
  assert.equal(textoPareceContatosComRotuloEmpreendimentoAposUnidade(TEXTO_CONTATOS_MORADAS), true);
  const semPerfilNoTexto = interpretarTextoRelatorioContatosUnidades(TEXTO_CONTATOS_MORADAS, 1);
  const comPerfilNoTexto = interpretarTextoRelatorioContatosUnidades(TEXTO_CONTATOS_MORADAS, 1, {
    perfilLayout: PERFIL_CONTATOS_ROTULO_EMPREENDIMENTO,
  });
  assert.match(semPerfilNoTexto.linhas[0]?.nome ?? "", /central park/i);
  assert.equal(/central park/i.test(comPerfilNoTexto.linhas[0]?.nome ?? ""), false);
  assert.equal(comPerfilNoTexto.linhas[0]?.unidade, "0101");
});

test("inadimplência — estilo numero_rotulo_traco isola código 0502 e responsável correto", () => {
  const soClassico = interpretarTextoRelatorioInadimplenciaComposicao(TEXTO_INAD_NUMERO_ROTULO, {
    perfilLayout: normalizarPerfilLayoutInadimplenciaIa({
      familia: "composicao",
      estilosUnidade: ["classico_traco"],
      responsavelNaLinhaSeguinte: true,
      indiciosColunaCod: true,
      temColunaCompetencia: true,
    })!,
  });
  assert.equal(soClassico.linhas.length, 0, "classico_traco sozinho não entende 0502 Central Park - Nome");

  const comIa = interpretarTextoInadimplenciaComPerfilLayout(TEXTO_INAD_NUMERO_ROTULO, perfilIaInadNumeroRotulo!);
  assert.equal(comIa.formato, FORMATO_IMPORTACAO_RELATORIO_INADIMPLENCIA_IA_ESTRUTURA_V1);
  assert.equal(comIa.linhas[0]?.unidade, "0502");
  assert.equal(comIa.linhas[0]?.responsavel, "Luis Carlos Suzart Silva");
});

test("inadimplência — Hyde Park em duas linhas com estilos errados zera débitos", () => {
  const estilosInadequados = interpretarTextoRelatorioInadimplenciaComposicao(TEXTO_INAD_HYDE_DUAS_LINHAS, {
    perfilLayout: normalizarPerfilLayoutInadimplenciaIa({
      familia: "composicao",
      estilosUnidade: ["classico_traco", "generico_traco"],
      responsavelNaLinhaSeguinte: false,
      indiciosColunaCod: true,
      temColunaCompetencia: true,
    })!,
  });
  assert.equal(estilosInadequados.linhas.length, 0);

  const comIa = interpretarTextoInadimplenciaComPerfilLayout(TEXTO_INAD_HYDE_DUAS_LINHAS, perfilIaInadHyde!);
  assert.equal(comIa.linhas.length, 1);
  assert.equal(comIa.linhas[0]?.unidade, "0503");
  assert.equal(comIa.linhas[0]?.responsavel, "Cesar Reis Principe Costa");
});

test("inadimplência — sem coluna Comp. só importa com temColunaCompetencia=false no perfil IA", () => {
  const supondoComp = interpretarTextoRelatorioInadimplenciaComposicao(TEXTO_INAD_SEM_COLUNA_COMP, {
    perfilLayout: normalizarPerfilLayoutInadimplenciaIa({
      familia: "composicao",
      estilosUnidade: ["classico_traco"],
      responsavelNaLinhaSeguinte: false,
      indiciosColunaCod: true,
      temColunaCompetencia: true,
    })!,
  });
  assert.equal(supondoComp.linhas.length, 0);

  const comIa = interpretarTextoInadimplenciaComPerfilLayout(TEXTO_INAD_SEM_COLUNA_COMP, perfilIaInadSemComp!);
  assert.equal(comIa.linhas.length, 1);
  assert.equal(comIa.linhas[0]?.unidade, "118");
  assert.equal(comIa.linhas[0]?.identificadorExterno, "6880");
});

test("parser padrão atual já cobre Moradas (regressão) quando o layout está no catálogo determinístico", () => {
  const padrao = interpretarTextoRelatorioInadimplenciaComposicao(TEXTO_INAD_NUMERO_ROTULO);
  assert.equal(padrao.formato, FORMATO_IMPORTACAO_RELATORIO_INADIMPLENCIA_COMPOSICAO_V1);
  assert.equal(padrao.linhas[0]?.unidade, "0502");
  const hyde = interpretarTextoRelatorioInadimplenciaComposicao(TEXTO_INAD_HYDE_DUAS_LINHAS);
  assert.equal(hyde.linhas[0]?.unidade, "0503");
});

test("montarLeituraInadimplenciaComEstruturaIa marca estruturaInferidaPorIa e preserva matriz", () => {
  const relatorio = interpretarTextoInadimplenciaComPerfilLayout(TEXTO_INAD_NUMERO_ROTULO, perfilIaInadNumeroRotulo!);
  const leitura = montarLeituraInadimplenciaComEstruturaIa({
    perfil: perfilIaInadNumeroRotulo!,
    paginasAmostraIa: 1,
    resumoEstrutura: "teste",
    texto: TEXTO_INAD_NUMERO_ROTULO,
    paginas: 1,
    relatorio,
    quantidadeRegistros: relatorio.linhas.length,
  });
  assert.equal(leitura.leituraArquivo.estruturaInferidaPorIa, true);
  assert.ok(leitura.quantidadeRegistros >= 1);
  assert.equal(leitura.metadadosRelatorio.leituraArquivo?.perfilLayout?.estilosUnidade[0], "numero_rotulo_traco");
});

test(
  "integração — OpenRouter classifica PDF e extrai unidades (quando API e rede disponíveis)",
  { skip: !openRouterConfigured(), timeout: 120_000 },
  async () => {
    const fixture = path.join(
      process.cwd(),
      "src/test/fixtures/relatorio-inadimplencia-alameda-das-flores.pdf",
    );
    const buffer = readFileSync(fixture);
    const classificado = await classificarEstruturaInadimplenciaPdf(buffer);
    assert.ok(classificado, "classificação retornou null");
    assert.equal(classificado.iaIndisponivel, undefined);
    assert.ok(classificado.quantidadeRegistros > 0, "IA + parser devem extrair débitos do PDF");
    const unidades = new Set(classificado.relatorio.linhas.map((l) => l.unidade));
    assert.ok(unidades.size >= 1);
    for (const u of unidades) {
      assert.match(u, /^[\dA-Z][\dA-Z.-]*$/i, `código de unidade suspeito: ${u}`);
    }
    assert.ok(
      classificado.perfil.estilosUnidade.length >= 1,
      "perfil devolvido pela IA deve incluir estilos de unidade",
    );
  },
);
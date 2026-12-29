import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { interpretarTextoContatosUnidadesComPerfilLayout } from "@/lib/importacoes/contatos-unidades/interpretar-contatos-com-perfil-layout";
import {
  normalizarPerfilLayoutContatosUnidadesIa,
  PERFIL_CONTATOS_PADRAO,
} from "@/lib/importacoes/contatos-unidades/perfil-layout-contatos-unidades-ia";
import { interpretarTextoRelatorioContatosUnidades } from "@/lib/importacoes/contatos-unidades/interpretar-relatorio-contatos";
import { lerConteudoPlanilha } from "@/lib/importacoes/entrada-arquivo";
import { interpretarTextoInadimplenciaComPerfilLayout } from "@/lib/importacoes/inadimplencia/interpretar-inadimplencia-com-perfil-layout";
import {
  FORMATO_IMPORTACAO_RELATORIO_INADIMPLENCIA_COMPOSICAO_V1,
  interpretarTextoRelatorioInadimplenciaComposicao,
} from "@/lib/importacoes/inadimplencia/interpretar-relatorio-composicao";
import {
  normalizarPerfilLayoutInadimplenciaIa,
  type PerfilLayoutInadimplenciaIa,
} from "@/lib/importacoes/inadimplencia/perfil-layout-inadimplencia-ia";
import { matchUnidadeRelatorioComposicao } from "@/lib/importacoes/inadimplencia/match-unidade-relatorio-composicao";

const CABECALHO_INAD = `W002C CONDOMÍNIO VARIAÇÃO PDF (99)
Inadimplência com composição (detalhado)
Valores atualizados até 04/12/2026`;

const TABELA_COM_COMP = `
 Venc. Comp. Cód. Descrição Valor Juros Multa Atualiz. Honor. Total
 08/09/26 09/2026 582140 Cotas do Mês 990,00 17,49 19,80 0,00 205,46 1.232,75
 Total 990,00 17,49 19,80 0,00 205,46 1.232,75`;

const TABELA_SEM_COMP = `
Venc. Cód. Descrição Valor Juros Multa Atualiz. Honor. Total
10/09/17 6880 Taxa Condominial 729,07 808,28 26,80 610,95 217,51 2.392,61
Total 729,07 808,28 26,80 610,95 217,51 2.392,61`;

function montarTextoInadimplencia(linhasUnidade: string[], semColunaComp = false): string {
  return [CABECALHO_INAD, "", ...linhasUnidade, semColunaComp ? TABELA_SEM_COMP : TABELA_COM_COMP].join("\n");
}

function perfilInad(parcial: Partial<PerfilLayoutInadimplenciaIa> & Pick<PerfilLayoutInadimplenciaIa, "estilosUnidade">): PerfilLayoutInadimplenciaIa {
  const base = normalizarPerfilLayoutInadimplenciaIa({
    familia: "composicao",
    estilosUnidade: parcial.estilosUnidade,
    responsavelNaLinhaSeguinte: parcial.responsavelNaLinhaSeguinte ?? true,
    indiciosColunaCod: parcial.indiciosColunaCod ?? true,
    temColunaCompetencia: parcial.temColunaCompetencia ?? true,
  });
  assert.ok(base);
  return base;
}

type EsperadoInad = {
  unidade: string;
  responsavel: string;
  debitos: number;
};

type CenarioInadimplenciaPdf = {
  id: string;
  linhasUnidade: string[];
  semColunaComp?: boolean;
  padrao?: EsperadoInad | null;
  comPerfilIa?: { perfil: PerfilLayoutInadimplenciaIa; esperado: EsperadoInad };
};

/** Casos que simulam dezenas de cabeçalhos de unidade vindos de PDFs diferentes. */
const CENARIOS_INADIMPLENCIA_PDF: CenarioInadimplenciaPdf[] = [
  { id: "classico-12", linhasUnidade: ["12 - ANA SOUZA"], padrao: { unidade: "12", responsavel: "ANA SOUZA", debitos: 1 } },
  { id: "classico-bloco-apto", linhasUnidade: ["002 01 - Luara de Oliveira Feitosa"], padrao: { unidade: "002-01", responsavel: "Luara de Oliveira Feitosa", debitos: 1 } },
  { id: "classico-hifen-apto", linhasUnidade: ["001-05 - JOSE DA SILVA"], padrao: { unidade: "001-05", responsavel: "JOSE DA SILVA", debitos: 1 } },
  { id: "classico-alfanumerico", linhasUnidade: ["A-0104 - Maria Santos"], padrao: { unidade: "A-0104", responsavel: "Maria Santos", debitos: 1 } },
  { id: "classico-cjto", linhasUnidade: ["CJTO 091 - MOLNAR CONSTRUTORA LTDA"], padrao: { unidade: "CJTO-091", responsavel: "MOLNAR CONSTRUTORA LTDA", debitos: 1 } },
  { id: "classico-118", linhasUnidade: ["118 - Jose Afonso Semolini"], semColunaComp: true, padrao: { unidade: "118", responsavel: "Jose Afonso Semolini", debitos: 1 } },
  {
    id: "rotulo-central-park-0502",
    linhasUnidade: ["0502 Central Park - Luis Carlos Suzart Silva"],
    padrao: { unidade: "0502", responsavel: "Luis Carlos Suzart Silva", debitos: 1 },
  },
  {
    id: "rotulo-central-park-0803",
    linhasUnidade: ["0803 Central Park - Thelma Lopes da Silva"],
    padrao: { unidade: "0803", responsavel: "Thelma Lopes da Silva", debitos: 1 },
  },
  {
    id: "rotulo-hyde-traco-perdido",
    linhasUnidade: ["0701 Hyde Park EDUARDO MENDES GONÇALVES"],
    padrao: { unidade: "0701", responsavel: "EDUARDO MENDES GONÇALVES", debitos: 1 },
  },
  {
    id: "codigo-linha-seguinte-nome",
    linhasUnidade: ["0803", "Thelma Lopes da Silva"],
    padrao: { unidade: "0803", responsavel: "Thelma Lopes da Silva", debitos: 1 },
  },
  {
    id: "codigo-linha-seguinte-hyde",
    linhasUnidade: ["0503", "Hyde Park Cesar Reis Principe Costa"],
    padrao: { unidade: "0503", responsavel: "Cesar Reis Principe Costa", debitos: 1 },
  },
  {
    id: "rotulo-prefixo-unidade",
    linhasUnidade: ["Unidade: 0803 - Thelma Lopes da Silva"],
    padrao: { unidade: "0803", responsavel: "Thelma Lopes da Silva", debitos: 1 },
  },
  {
    id: "hifen-quebrado-linhas",
    linhasUnidade: ["001 05 -", "JOSE DA SILVA"],
    padrao: { unidade: "001-05", responsavel: "JOSE DA SILVA", debitos: 1 },
  },
  {
    id: "lote-green-valley",
    linhasUnidade: ["1204 Green Valley - Paula Andrade Menezes"],
    padrao: { unidade: "1204", responsavel: "Paula Andrade Menezes", debitos: 1 },
  },
  {
    id: "lote-sunset-place-sem-traco",
    linhasUnidade: ["0901 Sunset Place RICARDO ALMEIDA PEREIRA"],
    padrao: { unidade: "0901", responsavel: "RICARDO ALMEIDA PEREIRA", debitos: 1 },
  },
  {
    id: "ia-só-classico-falha-em-central-park",
    linhasUnidade: ["0502 Central Park - Luis Carlos Suzart Silva"],
    padrao: { unidade: "0502", responsavel: "Luis Carlos Suzart Silva", debitos: 1 },
    comPerfilIa: {
      perfil: perfilInad({ estilosUnidade: ["classico_traco"], temColunaCompetencia: true }),
      esperado: { unidade: "0502", responsavel: "", debitos: 0 },
    },
  },
  {
    id: "ia-numero-rotulo-recupera-central-park",
    linhasUnidade: ["0502 Central Park - Luis Carlos Suzart Silva"],
    comPerfilIa: {
      perfil: perfilInad({ estilosUnidade: ["numero_rotulo_traco"] }),
      esperado: { unidade: "0502", responsavel: "Luis Carlos Suzart Silva", debitos: 1 },
    },
  },
  {
    id: "ia-sem-comp-perfil-explicito",
    linhasUnidade: ["118 - Jose Afonso Semolini"],
    semColunaComp: true,
    padrao: { unidade: "118", responsavel: "Jose Afonso Semolini", debitos: 1 },
    comPerfilIa: {
      perfil: perfilInad({ estilosUnidade: ["classico_traco"], temColunaCompetencia: false }),
      esperado: { unidade: "118", responsavel: "Jose Afonso Semolini", debitos: 1 },
    },
  },
  {
    id: "ia-forca-sem-comp-zera-com-flag-errada",
    linhasUnidade: ["118 - Jose Afonso Semolini"],
    semColunaComp: true,
    comPerfilIa: {
      perfil: perfilInad({ estilosUnidade: ["classico_traco"], temColunaCompetencia: true }),
      esperado: { unidade: "118", responsavel: "", debitos: 0 },
    },
  },
  {
    id: "ia-hyde-duas-linhas-estilos-errados",
    linhasUnidade: ["0503", "Hyde Park Cesar Reis Principe Costa"],
    comPerfilIa: {
      perfil: perfilInad({
        estilosUnidade: ["classico_traco", "generico_traco"],
        responsavelNaLinhaSeguinte: false,
      }),
      esperado: { unidade: "0503", responsavel: "", debitos: 0 },
    },
  },
  {
    id: "ia-hyde-duas-linhas-perfil-correto",
    linhasUnidade: ["0503", "Hyde Park Cesar Reis Principe Costa"],
    comPerfilIa: {
      perfil: perfilInad({
        estilosUnidade: ["numero_rotulo_traco", "somente_codigo"],
        responsavelNaLinhaSeguinte: true,
      }),
      esperado: { unidade: "0503", responsavel: "Cesar Reis Principe Costa", debitos: 1 },
    },
  },
];

// Variações numéricas Moradas (mesmo padrão, códigos diferentes)
for (const { codigo, nome } of [
  { codigo: "0101", nome: "Jean Carlos Santos" },
  { codigo: "0102", nome: "Adalmiro Medonça" },
  { codigo: "0205", nome: "Fernanda Ribeiro" },
  { codigo: "0308", nome: "Roberto Lima Jr" },
  { codigo: "0404", nome: "Helena Moura Costa" },
  { codigo: "0511", nome: "Igor Nascimento" },
  { codigo: "0607", nome: "Patricia Silveira" },
  { codigo: "0709", nome: "Marcos Vinícius" },
  { codigo: "0812", nome: "Aline Duarte" },
  { codigo: "0915", nome: "Carlos Eduardo" },
  { codigo: "1002", nome: "Juliana Freitas" },
  { codigo: "1106", nome: "Eduardo Prado" },
]) {
  CENARIOS_INADIMPLENCIA_PDF.push({
    id: `moradas-central-park-${codigo}`,
    linhasUnidade: [`${codigo} Central Park - ${nome}`],
    padrao: { unidade: codigo, responsavel: nome, debitos: 1 },
  });
}

// Variações de rótulo de empreendimento
for (const { codigo, rotulo, nome } of [
  { codigo: "0301", rotulo: "Hyde Park", nome: "Antonio Guerra" },
  { codigo: "0302", rotulo: "Hyde Park", nome: "Bianca Souza" },
  { codigo: "0401", rotulo: "Green Valley", nome: "Diego Martins" },
  { codigo: "0402", rotulo: "Lake View", nome: "Eliane Correa" },
  { codigo: "0501", rotulo: "Sunset Place", nome: "Fabiano Reis" },
]) {
  CENARIOS_INADIMPLENCIA_PDF.push({
    id: `inad-${rotulo.replace(/\s/g, "-").toLowerCase()}-${codigo}`,
    linhasUnidade: [`${codigo} ${rotulo} - ${nome}`],
    padrao: { unidade: codigo, responsavel: nome, debitos: 1 },
  });
}

function assertRelatorioInad(relatorio: ReturnType<typeof interpretarTextoRelatorioInadimplenciaComposicao>, esp: EsperadoInad) {
  assert.equal(relatorio.linhas.length, esp.debitos, `débitos esperados ${esp.debitos}`);
  if (esp.debitos === 0) return;
  assert.equal(relatorio.linhas[0]?.unidade, esp.unidade);
  assert.equal(relatorio.linhas[0]?.responsavel, esp.responsavel);
}

for (const cenario of CENARIOS_INADIMPLENCIA_PDF) {
  test(`PDF inadimplência — ${cenario.id}`, () => {
    const texto = montarTextoInadimplencia(cenario.linhasUnidade, cenario.semColunaComp);
    if (cenario.padrao !== undefined) {
      const padrao = interpretarTextoRelatorioInadimplenciaComposicao(texto);
      assert.equal(padrao.formato, FORMATO_IMPORTACAO_RELATORIO_INADIMPLENCIA_COMPOSICAO_V1);
      if (cenario.padrao === null) {
        assert.equal(padrao.linhas.length, 0);
      } else {
        assertRelatorioInad(padrao, cenario.padrao);
      }
    }
    if (cenario.comPerfilIa) {
      const ia = interpretarTextoInadimplenciaComPerfilLayout(texto, cenario.comPerfilIa.perfil);
      assertRelatorioInad(ia, cenario.comPerfilIa.esperado);
    }
  });
}

const CABECALHO_CONTATOS = `W045A CONDOMINIO VARIAÇÃO CONTATOS (77)
Contatos das unidades
 Unidade   Nome/Telefone/Celular                                Tipo           Endereço`;

type CenarioContatosPdf = {
  id: string;
  linha: string;
  perfil?: "padrao" | "rotulo-empreendimento" | "ia-misto" | "bloco-apto-primeiro";
  unidade: string;
  nomeContem: string;
  nomeNaoContem?: string;
};

const PERFIL_IA_MISTO = normalizarPerfilLayoutContatosUnidadesIa({
  estilosUnidadeInicioNome: ["pontuada", "simples_rotulo_empreendimento", "bloco_apto", "simples"],
  indentacaoContinuacaoEndereco: 40,
  indentacaoMaxFragmentoNome: 40,
})!;

const CENARIOS_CONTATOS_PDF: CenarioContatosPdf[] = [
  {
    id: "contatos-simples-001",
    linha: "001       JULIEL DOS SANTOS                           Proprietário   AVENIDA AZALEIAS",
    unidade: "001",
    nomeContem: "JULIEL",
  },
  {
    id: "contatos-bloco-apto",
    linha: "001 01    Pedro Lucas Aragao da Silva                   Proprietário   RUA A",
    perfil: "bloco-apto-primeiro",
    unidade: "001 01",
    nomeContem: "Pedro Lucas",
  },
  {
    id: "contatos-pontuada",
    linha: "130.1     TERRA NOVA RODOBENS LTDA                        Proprietário   AVENIDA AZALEIAS",
    perfil: "ia-misto",
    unidade: "130.1",
    nomeContem: "TERRA NOVA",
  },
  {
    id: "contatos-moradas-0101",
    linha: "0101 Central Park    Jean Carlos Santos oliveira      Proprietário   RUA A",
    perfil: "rotulo-empreendimento",
    unidade: "0101",
    nomeContem: "Jean Carlos",
    nomeNaoContem: "Central Park",
  },
  {
    id: "contatos-moradas-0202",
    linha: "0202 Hyde Park    Maria José Santos      Proprietário   RUA B",
    perfil: "ia-misto",
    unidade: "0202",
    nomeContem: "Maria José",
    nomeNaoContem: "Hyde Park",
  },
];

for (const codigo of ["0103", "0104", "0105", "0201", "0206", "0301", "0309", "0402", "0505", "0601"]) {
  CENARIOS_CONTATOS_PDF.push({
    id: `contatos-central-park-${codigo}`,
    linha: `${codigo} Central Park    Proprietário Teste ${codigo}      Proprietário   RUA X`,
    perfil: "rotulo-empreendimento",
    unidade: codigo,
    nomeContem: `Proprietário Teste ${codigo}`,
    nomeNaoContem: "Central Park",
  });
}

for (const codigo of ["0701", "0702", "0801", "0802"]) {
  CENARIOS_CONTATOS_PDF.push({
    id: `contatos-lote-central-${codigo}`,
    linha: `${codigo} Central Park    Nome Contato ${codigo}      Proprietário   RUA TESTE ${codigo}`,
    perfil: "rotulo-empreendimento",
    unidade: codigo,
    nomeContem: `Nome Contato ${codigo}`,
    nomeNaoContem: "Central Park",
  });
}

for (const cenario of CENARIOS_CONTATOS_PDF) {
  test(`PDF contatos — ${cenario.id}`, () => {
    const texto = `${CABECALHO_CONTATOS}\n ${cenario.linha}`;
    let resultado;
    if (cenario.perfil === "rotulo-empreendimento") {
      resultado = interpretarTextoContatosUnidadesComPerfilLayout(
        texto,
        normalizarPerfilLayoutContatosUnidadesIa({
          estilosUnidadeInicioNome: ["simples_rotulo_empreendimento", "bloco_apto", "pontuada", "simples"],
          indentacaoContinuacaoEndereco: 40,
          indentacaoMaxFragmentoNome: 40,
        })!,
        1,
      );
    } else if (cenario.perfil === "ia-misto") {
      resultado = interpretarTextoContatosUnidadesComPerfilLayout(texto, PERFIL_IA_MISTO, 1);
    } else if (cenario.perfil === "bloco-apto-primeiro") {
      resultado = interpretarTextoContatosUnidadesComPerfilLayout(
        texto,
        normalizarPerfilLayoutContatosUnidadesIa({
          estilosUnidadeInicioNome: ["bloco_apto", "pontuada", "simples_rotulo_empreendimento", "simples"],
          indentacaoContinuacaoEndereco: 40,
          indentacaoMaxFragmentoNome: 40,
        })!,
        1,
      );
    } else {
      resultado = interpretarTextoRelatorioContatosUnidades(texto, 1, { perfilLayout: PERFIL_CONTATOS_PADRAO });
    }
    const normalizarUnidade = (u: string) => u.replace(/\s/g, "").replace(/-/g, "");
    const linha = resultado.linhas.find(
      (l) => normalizarUnidade(l.unidade) === normalizarUnidade(cenario.unidade) || l.unidade === cenario.unidade,
    );
    assert.ok(linha, `unidades lidas: ${resultado.linhas.map((l) => l.unidade).join(", ")}`);
    assert.match(linha.nome, new RegExp(cenario.nomeContem, "i"));
    if (cenario.nomeNaoContem) {
      assert.equal(new RegExp(cenario.nomeNaoContem, "i").test(linha.nome), false);
    }
  });
}

/** Linhas que PDFs costumam gerar mas não são cabeçalho de unidade. */
const LINHAS_NEGATIVAS_PDF = [
  "08/09/26 09/2026 582140 Cotas do Mês 990,00 17,49 19,80 0,00 205,46 1.232,75",
  "Inadimplência com composição (detalhado)",
  "Venc. Comp. Cód. Descrição Valor Juros Multa Total",
  "Valores atualizados até 04/12/2026",
  "Total 990,00 17,49 19,80 0,00 205,46 1.232,75",
  "Emitido em 04/12/2026 10:53:03",
  "W002C CONDOMINIO MORADAS DO PARQUE II (92)",
  "Contatos das unidades",
  "Página 2 de 14",
  "Hyde Park - Cesar Reis Principe Costa",
  "nome/telefone/celular",
  "           continuação indentada de endereço",
];

for (const [i, linha] of LINHAS_NEGATIVAS_PDF.entries()) {
  test(`PDF inadimplência — linha negativa #${i + 1} não vira unidade`, () => {
    assert.equal(matchUnidadeRelatorioComposicao(linha), null);
  });
}

const FIXTURES_DIR = path.join(process.cwd(), "src/test/fixtures");
const EXPECTATIVAS_FIXTURE_PDF: Array<{ arquivo: string; minRegistros: number; formatoParcial?: RegExp }> = [
  { arquivo: "relatorio-inadimplencia-alameda-das-flores.pdf", minRegistros: 200, formatoParcial: /composicao/ },
  { arquivo: "relatorio-contatos-unidades-floratta.pdf", minRegistros: 10, formatoParcial: /contatos/ },
  { arquivo: "relatorio-inadimplencia-residencial-grand-park.pdf", minRegistros: 1, formatoParcial: /gestao|composicao/ },
  { arquivo: "relatorio-inadimplencia-solar-das-palmeiras.pdf", minRegistros: 1, formatoParcial: /gestao|composicao/ },
  { arquivo: "relatorio-inadimplencia-residencial-do-mar.pdf", minRegistros: 50, formatoParcial: /gestao/ },
  { arquivo: "relatorio-inadimplencia-daniel-jorge-advocacia.pdf", minRegistros: 1 },
  {
    arquivo: "relatorio-inadimplencia-salvador-life-f104.pdf",
    minRegistros: 6,
    formatoParcial: /gestao/,
  },
];

for (const exp of EXPECTATIVAS_FIXTURE_PDF) {
  test(`fixture PDF real — ${exp.arquivo}`, async () => {
    const buffer = readFileSync(path.join(FIXTURES_DIR, exp.arquivo));
    const lido = await lerConteudoPlanilha(buffer, "pdf");
    assert.ok(lido.quantidadeRegistros >= exp.minRegistros);
    if (exp.formatoParcial && lido.metadadosRelatorio?.tipo) {
      assert.match(lido.metadadosRelatorio.tipo, exp.formatoParcial);
    }
  });
}

test("matriz — quantidade mínima de cenários PDF simulados", () => {
  const total =
    CENARIOS_INADIMPLENCIA_PDF.length + CENARIOS_CONTATOS_PDF.length + LINHAS_NEGATIVAS_PDF.length + EXPECTATIVAS_FIXTURE_PDF.length;
  assert.ok(
    total >= 50,
    `esperado >= 50 variações, obtido ${total} (inad=${CENARIOS_INADIMPLENCIA_PDF.length}, contatos=${CENARIOS_CONTATOS_PDF.length})`,
  );
  assert.ok(readdirSync(FIXTURES_DIR).filter((f) => f.endsWith(".pdf")).length >= 6);
});
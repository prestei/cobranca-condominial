import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { acordo_modelo_minuta } from "@prisma/client";
import {
  removerCondominiosDeOutrasMinutas,
  selecionarMinutaParaCondominio,
} from "@/lib/minutas/resolver";
import {
  montarMapaVariaveisMinuta,
  substituirMarcadoresMinuta,
  tituloUnidadeCredor,
} from "@/lib/minutas/preencher-variaveis";
import { ADVOGADO_IDENTIFICACAO_MINUTA } from "@/lib/minutas/advogado-termo";
import { montarTituloBaseArquivoMinuta } from "@/lib/minutas/formatar-documento";
import { tituloEhModeloMinutaListavel } from "@/lib/minutas/filtro-titulo-modelo";
import { minutaErroListagemDriveRecuperavel } from "@/lib/minutas/service";
import {
  filtrarPendenciasParcelamentoSemCronograma,
  cnpjCredorCondominioParaMinuta,
  identificadorExternoParaCnpjCredorMinuta,
  listarPendenciasVariaveisMinuta,
  valorVariavelMinutaConsideradoVazio,
} from "@/lib/minutas/pendencias-variaveis";
import type { Cadastros, Debito, PropostaNegociacao } from "@/data/catalogo";

function template(parcial: Partial<acordo_modelo_minuta> & Pick<acordo_modelo_minuta, "id">): acordo_modelo_minuta {
  return {
    id: parcial.id,
    titulo: parcial.titulo ?? "T",
    tipo: parcial.tipo ?? "termo_acordo_extrajudicial",
    id_documento_google: parcial.id_documento_google ?? null,
    padrao: parcial.padrao ?? false,
    condominios_json: parcial.condominios_json ?? null,
    criado_em: parcial.criado_em ?? new Date(),
    atualizado_em: parcial.atualizado_em ?? new Date(),
    criado_por_id: parcial.criado_por_id ?? null,
  };
}

describe("filtro de título na listagem do Drive", () => {
  test("só modelos com nome começando em minuta", () => {
    assert.equal(tituloEhModeloMinutaListavel("minuta-oficial"), true);
    assert.equal(tituloEhModeloMinutaListavel("termo-acordo_1"), false);
  });
});

describe("fallback quando Apps Script de listagem está desatualizado", () => {
  test("detecta erro de ação listarModelosGoogleDocs desconhecida", () => {
    assert.equal(
      minutaErroListagemDriveRecuperavel("Ação desconhecida: listarModelosGoogleDocs"),
      true,
    );
    assert.equal(minutaErroListagemDriveRecuperavel("Sem permissão para ler minutas."), false);
  });
});

describe("seleção de minuta por condomínio", () => {
  test("minuta específica vence a padrão", () => {
    const lista = [
      template({ id: "pad", padrao: true }),
      template({ id: "esp", condominios_json: JSON.stringify([10, 20]) }),
    ];
    assert.equal(selecionarMinutaParaCondominio(lista, 10)?.id, "esp");
    assert.equal(selecionarMinutaParaCondominio(lista, 99)?.id, "pad");
  });
});

describe("exclusividade de condomínios", () => {
  test("remove vínculos antigos ao associar a outra minuta", () => {
    const lista = [
      template({ id: "a", condominios_json: JSON.stringify([1, 2]) }),
      template({ id: "b", condominios_json: JSON.stringify([3]) }),
    ];
    const patches = removerCondominiosDeOutrasMinutas(lista, "b", [2, 3]);
    const patchA = patches.find((item) => item.id === "a");
    assert.ok(patchA);
    assert.equal(patchA.condominios_json, JSON.stringify([1]));
  });
});

describe("pendências de variáveis", () => {
  test("IMPORT- e traço são vazios", () => {
    assert.equal(valorVariavelMinutaConsideradoVazio("IMPORT-FLORATTA"), true);
    assert.equal(valorVariavelMinutaConsideradoVazio("—"), true);
    assert.equal(valorVariavelMinutaConsideradoVazio("12.345.678/0001-90"), false);
  });

  test("CNPJ credor omite identificador provisório de importação", () => {
    assert.equal(identificadorExternoParaCnpjCredorMinuta("IMPORT-ALAMEDA"), "");
    assert.equal(identificadorExternoParaCnpjCredorMinuta(""), "");
    assert.equal(identificadorExternoParaCnpjCredorMinuta("64.591.904/0001-11"), "64.591.904/0001-11");
  });

  test("CNPJ credor prioriza campo dedicado do condomínio", () => {
    assert.equal(
      cnpjCredorCondominioParaMinuta({
        cnpjCredor: "12.345.678/0001-90",
        identificadorExterno: "IMPORT-X",
      }),
      "12.345.678/0001-90",
    );
    assert.equal(
      cnpjCredorCondominioParaMinuta({ cnpjCredor: "", identificadorExterno: "64.591.904/0001-11" }),
      "64.591.904/0001-11",
    );
  });

  test("lista campos faltantes no mapa", () => {
    const pendencias = listarPendenciasVariaveisMinuta({
      CREDOR_CNPJ: "IMPORT-X",
      CREDOR_ENDERECO: "",
      DEVEDOR_NOME: "Maria",
      DATA_ATUAL: "Feira de Santana-BA, 1 de janeiro de 2026",
    });
    const chaves = pendencias.map((item) => item.chave);
    assert.ok(chaves.includes("CREDOR_CNPJ"));
    assert.ok(chaves.includes("CREDOR_ENDERECO"));
    assert.ok(!chaves.includes("DEVEDOR_NOME"));
    assert.ok(!chaves.includes("DATA_ATUAL"));
  });

  test("cronograma sem parcelas não bloqueia por qtd/valor de parcela", () => {
    const brutas = listarPendenciasVariaveisMinuta({
      CREDOR_CNPJ: "12.345.678/0001-90",
      QTD_PARCELAS: "",
      VALOR_PARCELA: "",
      DEVEDOR_NOME: "",
    });
    const filtradas = filtrarPendenciasParcelamentoSemCronograma(brutas);
    const chaves = filtradas.map((item) => item.chave);
    assert.ok(!chaves.includes("QTD_PARCELAS"));
    assert.ok(!chaves.includes("VALOR_PARCELA"));
    assert.ok(chaves.includes("DEVEDOR_NOME"));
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

  test("UNIDADE_TITULO inclui rótulos UNIDADE e CONDOMÍNIO", () => {
    assert.equal(
      tituloUnidadeCredor("159 I I", "RECANTO DOS PÁSSAROS"),
      "UNIDADE 159 I I - CONDOMÍNIO RECANTO DOS PÁSSAROS",
    );
  });

  test("UNIDADE no mapa usa identificação e bloco", () => {
    const proposta = {
      id: 1,
      condominioId: 1,
      unidadeId: 10,
      usuarioId: 1,
      criadoEm: "2026-01-01",
      status: "Aceita",
      valorProposto: "100.00",
      debitoIds: [],
    } as unknown as PropostaNegociacao;
    const cadastros = {
      condominios: [{ id: 1, nome: "Alameda das Flores" }],
      unidades: [{ id: 10, condominioId: 1, identificacao: "055", bloco: "A" }],
      vinculos: [],
      responsaveis: [],
      debitos: [],
    } as unknown as Cadastros;
    const mapa = montarMapaVariaveisMinuta({ proposta, cadastros });
    assert.equal(mapa.UNIDADE, "055 - A");
    assert.equal(mapa.UNIDADE_TITULO, "UNIDADE 055 - A - CONDOMÍNIO Alameda das Flores");
  });

  test("DEVEDOR_NOME vem do responsável vinculado à unidade", () => {
    const proposta = {
      id: 1,
      condominioId: 1,
      unidadeId: 10,
      usuarioId: 1,
      criadoEm: "2026-01-01",
      status: "Aceita",
      valorProposto: "100.00",
      valorEntrada: "0.00",
      observacoes: "",
      debitoIds: [],
      termosAprovados: "",
      quantidadeParcelas: 1,
    } as unknown as PropostaNegociacao;
    const cadastros = {
      condominios: [{ id: 1, nome: "Condomínio Teste" }],
      unidades: [{ id: 10, condominioId: 1, identificacao: "132" }],
      vinculos: [{ unidadeId: 10, responsavelId: 5, principal: true }],
      responsaveis: [{ id: 5, nome: "Maria Responsável", cpfCnpj: "", telefone: "", email: "" }],
      debitos: [],
    } as unknown as Cadastros;
    const mapa = montarMapaVariaveisMinuta({ proposta, cadastros });
    assert.equal(mapa.DEVEDOR_NOME, "Maria Responsável");
  });

  test("PERIODO_DEBITOS usa mês por extenso e barra no ano", () => {
    const debitos = [
      {
        id: 1,
        unidadeId: 1,
        condominioId: 1,
        referencia: "06/2026",
        descricao: "Cota",
        dataVencimento: "2026-06-10",
        valor: "100.00",
        valorOriginal: "100.00",
        valorAtualizado: "100.00",
        status: "Em aberto",
        situacaoOperacional: "Em aberto",
      },
      {
        id: 2,
        unidadeId: 1,
        condominioId: 1,
        referencia: "09/2026",
        descricao: "Cota",
        dataVencimento: "2026-09-10",
        valor: "100.00",
        valorOriginal: "100.00",
        valorAtualizado: "100.00",
        status: "Em aberto",
        situacaoOperacional: "Em aberto",
      },
    ] as unknown as Debito[];
    const proposta = {
      id: 1,
      condominioId: 1,
      unidadeId: 1,
      usuarioId: 1,
      criadoEm: "2026-01-01",
      status: "Aceita",
      valorProposto: "200.00",
      valorEntrada: "0.00",
      observacoes: "",
      debitoIds: [1, 2],
      acordoConfirmadoEm: "",
      acordoConfirmadoPorId: null,
      termosAprovados: "",
      advogadoResponsavelId: null,
      valorDividaOriginal: "200.00",
      valorDividaAtualizada: "200.00",
      quantidadeParcelas: null,
      valoresDefinidosPorId: null,
      valoresAprovadosPorId: null,
    } as unknown as PropostaNegociacao;
    const cadastros = {
      debitos,
      condominios: [],
      unidades: [],
      responsaveis: [],
      vinculos: [],
    } as unknown as Cadastros;
    const vars = montarMapaVariaveisMinuta({ proposta, cadastros });
    assert.equal(vars.PERIODO_DEBITOS, "junho/2026 a setembro/2026");
  });

  test("parcelas, honorários e CPF do advogado", () => {
    const proposta = {
      id: "p2",
      condominioId: 1,
      unidadeId: 1,
      usuarioId: 1,
      criadoEm: "2026-01-01",
      status: "Aceita",
      valorProposto: "2719.69",
      valorEntrada: "453.29",
      observacoes: "",
      debitoIds: [],
      acordoConfirmadoEm: "",
      acordoConfirmadoPorId: null,
      termosAprovados: "",
      advogadoResponsavelId: 7,
      valorDividaOriginal: "2719.69",
      valorDividaAtualizada: "2719.69",
      quantidadeParcelas: 16,
      valoresDefinidosPorId: null,
      valoresAprovadosPorId: null,
    } as unknown as PropostaNegociacao;
    const cadastros = {
      debitos: [],
      condominios: [],
      unidades: [],
      responsaveis: [],
      vinculos: [],
      usuarios: [],
    } as unknown as Cadastros;
    const vars = montarMapaVariaveisMinuta({
      proposta,
      cadastros,
      vencimentoBoletoHonorarios: "2026-12-07",
    });
    assert.equal(vars.QTD_PARCELAS, "16");
    assert.equal(vars.QTD_PARCELAS_EXTENSO, "dezesseis");
    assert.equal(vars.VALOR_PARCELA, "R$141,65");
    assert.equal(
      vars.VALOR_PARCELA_EXTENSO,
      "cento e quarenta e um reais e sessenta e cinco centavos.",
    );
    assert.equal(vars.ADVOGADO_CPF, ADVOGADO_IDENTIFICACAO_MINUTA);
    assert.equal(vars.VENCIMENTO_BOLETO_HONORARIOS, "07/12/2026");
  });

  test("valor da parcela na minuta segue o cronograma quando o acordo está aceito", () => {
    const proposta = {
      id: "p-cron",
      condominioId: 1,
      unidadeId: 1,
      usuarioId: 1,
      criadoEm: "2026-01-01",
      status: "Aceita",
      valorProposto: "390.46",
      valorEntrada: "65.08",
      observacoes: "",
      debitoIds: [],
      quantidadeParcelas: 2,
      valoresDefinidosPorId: null,
      valoresAprovadosPorId: null,
    } as unknown as PropostaNegociacao;
    const cadastros = {
      debitos: [],
      condominios: [],
      unidades: [],
      responsaveis: [],
      vinculos: [],
      usuarios: [],
    } as unknown as Cadastros;
    const vars = montarMapaVariaveisMinuta({
      proposta,
      cadastros,
      parcelasCronograma: [
        { numero: 1, valorPrevisto: "162.69" },
        { numero: 2, valorPrevisto: "162.69" },
      ],
    });
    assert.equal(vars.VALOR_PARCELA, "R$162,69");
    assert.equal(vars.QTD_PARCELAS, "2");
  });

  test("dia do mês das parcelas a partir do primeiro vencimento", () => {
    const proposta = {
      id: "p3",
      condominioId: 1,
      unidadeId: 1,
      usuarioId: 1,
      criadoEm: "2026-01-01",
      status: "Aceita",
      valorProposto: "100.00",
      valorEntrada: "0.00",
      observacoes: "",
      debitoIds: [],
      acordoConfirmadoEm: "",
      acordoConfirmadoPorId: null,
      termosAprovados: "",
      advogadoResponsavelId: null,
      valorDividaOriginal: "100.00",
      valorDividaAtualizada: "100.00",
      quantidadeParcelas: 3,
      valoresDefinidosPorId: null,
      valoresAprovadosPorId: null,
    } as unknown as PropostaNegociacao;
    const cadastros = {
      debitos: [],
      condominios: [],
      unidades: [],
      responsaveis: [],
      vinculos: [],
      usuarios: [],
    } as unknown as Cadastros;
    const vars = montarMapaVariaveisMinuta({
      proposta,
      cadastros,
      primeiroVencimento: "2026-02-20",
    });
    assert.equal(vars.PRIMEIRO_VENCIMENTO, "20/02/2026");
    assert.equal(vars.DIA_VENCIMENTO_PARCELAS, "20");
  });

  test("título do arquivo: termo-acordo_condominio_unidade_data", () => {
    const titulo = montarTituloBaseArquivoMinuta(
      { CREDOR_NOME: "Condomínio Reserva Humaitá", UNIDADE: "132 - A" },
      "2026-12-21",
    );
    assert.equal(titulo, "termo-acordo_condominio_reserva_humaita_132_a_2026-12-21");
  });
});
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  chaveIdempotenciaDisparoWhatsapp,
  listarCandidatosDisparoWhatsapp,
  resolverIncluidoDisparoSincronizado,
} from "@/lib/integracao-whatsapp/elegibilidade";
import {
  MENSAGEM_MODELO_DISPARO_COBRANCA_PRAZO,
  mensagemDisparoParaCorpoMeta,
  corpoMetaParaMensagemDisparo,
  prepararCorpoMetaDisparo,
  ordemVariaveisParaCorpoMetaAprovado,
  mensagemStatusDisparoDeStatusMeta,
  rotuloStatusTemplateMetaWhatsapp,
  rotuloTemplateMetaWhatsappNaLista,
  textoMensagemDisparoWhatsappComVariaveis,
  textoPreviewMensagemDisparoWhatsapp,
  templateMetaAprovadoParaEnvioDisparo,
  saudacaoHorarioDisparoWhatsapp,
  envolverFormatacaoWhatsappEditor,
  trechosFormatacaoWhatsappPreview,
} from "@/shared/constants/disparo-whatsapp-mensagem";
import {
  normalizarDisparoWhatsappConfig,
  configPadraoDisparoWhatsapp,
  obterMensagemDisparoParaConexao,
} from "@/lib/integracao-whatsapp/config";
import {
  chaveConexaoDisparoParaCondominio,
  obterMensagemDisparoResolvidaCliente,
} from "@/shared/lib/disparo-whatsapp-mensagem-resolucao";
import { montarComponentsMeta, montarVariaveisDisparo } from "@/lib/integracao-whatsapp/montar-variaveis";
import type { Cadastros } from "@/data/catalogo";

function cadastroMinimo(): Cadastros {
  return {
    cargos: [],
    usuarios: [],
    condominios: [
      {
        id: 1,
        nome: "Residencial Teste",
        status: "Ativo",
        delinquencyTrackingDays: 60,
      } as Cadastros["condominios"][number],
    ],
    unidades: [
      {
        id: 10,
        condominioId: 1,
        identificacao: "101",
        bloco: "Bloco A",
        status: "Ativa",
        situacao: "Em cobrança",
      } as Cadastros["unidades"][number],
    ],
    vinculos: [{ unidadeId: 10, responsavelId: 5, principal: true } as Cadastros["vinculos"][number]],
    responsaveis: [
      {
        id: 5,
        nome: "Maria Silva",
        telefone: "",
        whatsapp: "11987654321",
        email: "",
      } as Cadastros["responsaveis"][number],
    ],
    debitos: [
      {
        id: 100,
        condominioId: 1,
        unidadeId: 10,
        referencia: "10/2026",
        dataVencimento: "2025-08-01",
        status: "Vencido",
        situacaoOperacional: "Em aberto",
      } as Cadastros["debitos"][number],
    ],
    atribuicoesCobranca: [],
    atendimentos: [],
    propostasNegociacao: [],
    encaminhamentosJuridicos: [],
    documentosJuridicos: [],
    parcelasAcordo: [],
    pagamentosAcordo: [],
    importacoes: [],
    auditoria: [],
    notificacoesInternas: [],
    notificacaoFalhas: [],
  };
}

describe("integracao-whatsapp elegibilidade", () => {
  it("lista candidato quando prazo do condomínio foi atingido", () => {
    const candidatos = listarCandidatosDisparoWhatsapp(cadastroMinimo(), "2025-12-01");
    assert.equal(candidatos.length, 1);
    assert.equal(candidatos[0].unidadeId, 10);
    assert.equal(candidatos[0].telefone, "11987654321");
    assert.ok(candidatos[0].elapsedDays >= 60);
  });

  it("monta variável de unidade só com identificação (sem nome do condomínio)", () => {
    const candidatos = listarCandidatosDisparoWhatsapp(cadastroMinimo(), "2025-12-01");
    assert.equal(candidatos[0]?.unitLabel, "101 - Bloco A");
    assert.equal(candidatos[0]?.templateVariables.unidade, "101 - Bloco A");
    assert.equal(candidatos[0]?.templateVariables.condominio, "Residencial Teste");
  });

  it("lista candidato sem WhatsApp cadastrado com telefone vazio", () => {
    const cadastros = cadastroMinimo();
    cadastros.responsaveis[0] = {
      ...cadastros.responsaveis[0],
      telefone: "",
      whatsapp: "",
    };
    const candidatos = listarCandidatosDisparoWhatsapp(cadastros, "2025-12-01");
    assert.equal(candidatos.length, 1);
    assert.equal(candidatos[0].telefone, "");
  });

  it("monta chave de idempotência estável", () => {
    const chave = chaveIdempotenciaDisparoWhatsapp(10, 100, 60);
    assert.equal(chave, "whatsapp_disparo:10:100:60:prazo");
  });
});

describe("disparo-whatsapp inclusão na fila", () => {
  it("marca elegível com WhatsApp por padrão quando ainda não havia número salvo", () => {
    const incluido = resolverIncluidoDisparoSincronizado({
      situacaoExistente: "pendente_revisao",
      incluidoExistente: false,
      telefoneItemAntes: "",
      telefoneResolvido: "71999999999",
    });
    assert.equal(incluido, true);
  });

  it("preserva desmarque manual quando já havia número na fila", () => {
    const incluido = resolverIncluidoDisparoSincronizado({
      situacaoExistente: "pendente_revisao",
      incluidoExistente: false,
      telefoneItemAntes: "71988887777",
      telefoneResolvido: "71988887777",
    });
    assert.equal(incluido, false);
  });

  it("reativa inclusão quando o telefone passa a ficar disponível", () => {
    const incluido = resolverIncluidoDisparoSincronizado({
      situacaoExistente: "pendente_revisao",
      incluidoExistente: false,
      telefoneItemAntes: "",
      telefoneResolvido: "71977776666",
    });
    assert.equal(incluido, true);
  });
});

describe("disparo-whatsapp envio manual", () => {
  it("normaliza external_id do assistente para cruzamento com o item", async () => {
    const { normalizarResultadoEnvioAssistenteDisparoWhatsapp } = await import(
      "@/lib/integracao-whatsapp/servico-disparo"
    );
    const camel = normalizarResultadoEnvioAssistenteDisparoWhatsapp({
      externalId: "42",
      ok: true,
    });
    assert.deepEqual(camel, { externalId: "42", ok: true, error: undefined });
    const snake = normalizarResultadoEnvioAssistenteDisparoWhatsapp({
      external_id: 99,
      success: true,
    });
    assert.deepEqual(snake, { externalId: "99", ok: true, error: undefined });
    const falha = normalizarResultadoEnvioAssistenteDisparoWhatsapp({
      external_id: "7",
      ok: false,
      error: "meta_rejected",
    });
    assert.equal(falha?.ok, false);
    assert.equal(falha?.error, "meta_rejected");
  });

  it("identifica payload de registro manual no disparo", async () => {
    const { payloadIndicaEnvioManualDisparoWhatsapp } = await import(
      "@/lib/integracao-whatsapp/servico-disparo"
    );
    assert.equal(payloadIndicaEnvioManualDisparoWhatsapp({ canal: "manual" }), true);
    assert.equal(payloadIndicaEnvioManualDisparoWhatsapp({ canal: "meta" }), false);
    assert.equal(payloadIndicaEnvioManualDisparoWhatsapp(null), false);
  });
  it("usa template atual da conexão do condomínio mesmo em rascunho", async () => {
    const { mensagemTemplateAtualDisparoParaCondominio, montarTextoWhatsappManualDisparoItem } =
      await import("@/shared/lib/mensagem-disparo-whatsapp-manual");
    const processo = "cobranca_prazo";
    const config = {
      conexoesPorCondominio: { "42": "conn-b" },
      mensagensPorConexao: {
        __default__: {
          [processo]: {
            mensagem: "Modelo legado",
            templateName: "legado",
            mensagemStatus: "aprovada" as const,
          },
        },
        "conn-b": {
          [processo]: {
            mensagem: "Olá [NOME DO COLABORADOR], unidade [UNIDADE].",
            templateName: "cobranca_prazo_conn_b",
            mensagemStatus: "aprovada" as const,
          },
        },
      },
    };
    const texto = mensagemTemplateAtualDisparoParaCondominio(config, 42);
    assert.match(texto, /Olá/);
    assert.doesNotMatch(texto, /Modelo legado/);

    const rascunho = {
      ...config,
      mensagensPorConexao: {
        ...config.mensagensPorConexao,
        "conn-b": {
          [processo]: {
            mensagem: "Rascunho para [UNIDADE]",
            templateName: "x",
            mensagemStatus: "rascunho" as const,
          },
        },
      },
    };
    assert.equal(mensagemTemplateAtualDisparoParaCondominio(rascunho, 42), "Rascunho para [UNIDADE]");
    assert.match(
      montarTextoWhatsappManualDisparoItem({
        config: rascunho,
        condominioId: 42,
        variaveisTemplate: { unidade: "101" },
        nomeColaborador: "Ana",
      }),
      /Rascunho para 101/,
    );
  });

  it("prefere mensagem da conta real quando __default__ ainda tem texto legado", async () => {
    const { mensagemTemplateAtualDisparoParaCondominio } = await import(
      "@/shared/lib/mensagem-disparo-whatsapp-manual"
    );
    const processo = "cobranca_prazo";
    const legado =
      "Ela se refere a [taxas condominiais / parcelas de acordo / taxas condominiais e parcelas de acordo] dos meses de [MÊS/ANO].";
    const config = {
      mensagensPorConexao: {
        __default__: {
          [processo]: {
            mensagem: `Texto antigo. ${legado}`,
            templateName: "legado",
            mensagemStatus: "aprovada" as const,
          },
        },
        "conn-unica": {
          [processo]: {
            mensagem: "Olá, [SAUDAÇÃO]! Unidade [UNIDADE] sem parágrafo legado.",
            templateName: "cobranca_atual",
            mensagemStatus: "rascunho" as const,
          },
        },
      },
    };
    const texto = mensagemTemplateAtualDisparoParaCondominio(config, 99);
    assert.match(texto, /sem parágrafo legado/);
    assert.doesNotMatch(texto, /taxas condominiais \/ parcelas de acordo/);
  });

  it("usa corpo Meta quando só há templateName salvo", async () => {
    const { mensagemTemplateAtualDisparoParaCondominio } = await import(
      "@/shared/lib/mensagem-disparo-whatsapp-manual"
    );
    const processo = "cobranca_prazo";
    const config = {
      mensagensPorConexao: {
        "conn-a": {
          [processo]: {
            mensagem: "",
            templateName: "cobranca_curta",
            mensagemStatus: "aprovada" as const,
          },
        },
      },
    };
    const texto = mensagemTemplateAtualDisparoParaCondominio(config, 1, {
      corpoEditorPorTemplateName: {
        cobranca_curta: "Versão curta [UNIDADE] — sem trecho legado.",
      },
    });
    assert.equal(texto, "Versão curta [UNIDADE] — sem trecho legado.");
  });

  it("envio resolve conexão e templateName da única conta sem mapa por condomínio", () => {
    const processo = "cobranca_prazo";
    const config = {
      mensagensPorProcesso: {
        [processo]: {
          mensagem: "Legado",
          templateName: "cobranca_legado",
          mensagemStatus: "aprovada" as const,
        },
      },
      mensagensPorConexao: {
        "conn-unica": {
          [processo]: {
            mensagem: "Atual",
            templateName: "cobranca_prazo_mxxfce8l",
            mensagemStatus: "aprovada" as const,
          },
        },
      },
    };
    assert.equal(chaveConexaoDisparoParaCondominio(config, 42), "conn-unica");
    const cliente = obterMensagemDisparoResolvidaCliente(config, undefined, processo);
    assert.equal(cliente?.templateName, "cobranca_prazo_mxxfce8l");
    const servidor = obterMensagemDisparoParaConexao(
      normalizarDisparoWhatsappConfig({ ...configPadraoDisparoWhatsapp(), ...config }),
      undefined,
      processo,
    );
    assert.equal(servidor.templateName, "cobranca_prazo_mxxfce8l");
    assert.equal(
      obterMensagemDisparoParaConexao(
        normalizarDisparoWhatsappConfig({ ...configPadraoDisparoWhatsapp(), ...config }),
        "conn-unica",
        processo,
      ).templateName,
      "cobranca_prazo_mxxfce8l",
    );
  });

  it("ignora parágrafo de lançamento obsoleto e usa o modelo atual", async () => {
    const { mensagemTemplateAtualDisparoParaCondominio, montarTextoWhatsappManualDisparoItem } =
      await import("@/shared/lib/mensagem-disparo-whatsapp-manual");
    const processo = "cobranca_prazo";
    const config = {
      mensagensPorConexao: {
        __default__: {
          [processo]: {
            mensagem:
              "Olá, [SAUDAÇÃO]\n\nEstou entrando em contato sobre a unidade [UNIDADE]. Consultamos o sistema do condomínio e encontramos uma pendência financeira com mais de 60 dias de atraso. Ela se refere a [TIPO DE LANÇAMENTO] dos meses de [MÊS/ANO].\n\nSe esses valores já foram pagos, é só nos enviar os comprovantes.",
            templateName: "cobranca_prazo",
            mensagemStatus: "aprovada" as const,
          },
        },
      },
    };
    const texto = mensagemTemplateAtualDisparoParaCondominio(config, 1);
    assert.doesNotMatch(texto, /Ela se refere a/);
    assert.match(texto, /pendência financeira com mais de 60 dias/);
    const enviado = montarTextoWhatsappManualDisparoItem({
      config,
      condominioId: 1,
      variaveisTemplate: {
        tipo_lancamento: "07/2026",
        mes_ano_vencimento: "07/2026",
        unidade: "007",
      },
    });
    assert.doesNotMatch(enviado, /Ela se refere a/);
    assert.doesNotMatch(enviado, /07\/2026 dos meses de 07\/2026/);
  });

  it("preserva parágrafos do template no texto e no link wa.me", async () => {
    const { montarTextoWhatsappManualDisparoItem } = await import(
      "@/shared/lib/mensagem-disparo-whatsapp-manual"
    );
    const { hrefWhatsApp } = await import("@/shared/lib/contato-responsavel");
    const processo = "cobranca_prazo";
    const config = {
      mensagensPorConexao: {
        "conn-a": {
          [processo]: {
            mensagem: MENSAGEM_MODELO_DISPARO_COBRANCA_PRAZO,
            templateName: "cobranca",
            mensagemStatus: "aprovada" as const,
          },
        },
      },
    };
    const enviado = montarTextoWhatsappManualDisparoItem({
      config,
      condominioId: 1,
      variaveisTemplate: {
        saudacao: "boa tarde",
        unidade: "007",
        condominio: "CONDOMINIO MORADAS CLUB AZALEIAS",
      },
      nomeColaborador: "Prestei",
    });
    assert.match(enviado, /Olá, boa tarde!\n\nAqui é Milena/);
    assert.match(enviado, /atraso\.\n\nSe esses valores já foram pagos/);
    const link = hrefWhatsApp("71988887777", enviado);
    assert.match(link ?? "", /%0D%0A%0D%0A/);
    assert.doesNotMatch(decodeURIComponent(new URL(link ?? "https://wa.me/x").searchParams.get("text") ?? ""), /boa tarde Aqui é/);
  });
});

describe("disparo-whatsapp conversão de variáveis no texto", () => {
  it("converte saudação para primeiro parâmetro Meta", () => {
    const meta = mensagemDisparoParaCorpoMeta("Olá, [SAUDAÇÃO]! Tudo bem?");
    assert.equal(meta, "Olá, {{1}}! Tudo bem?");
  });

  it("converte nome do colaborador para parâmetro Meta", () => {
    const meta = mensagemDisparoParaCorpoMeta("Aqui é [NOME DO COLABORADOR], do escritório.");
    assert.equal(meta, "Aqui é {{1}}, do escritório.");
  });

  it("aceita marcador legado [NOME] do colaborador", () => {
    const meta = mensagemDisparoParaCorpoMeta("Aqui é [NOME], do escritório.");
    assert.equal(meta, "Aqui é {{1}}, do escritório.");
  });

  it("converte marcadores do editor para parâmetros Meta", () => {
    const editor = "Olá [NOME DO CONDOMÍNO], unidade [UNIDADE] do [NOME DO CONDOMÍNIO].";
    const meta = mensagemDisparoParaCorpoMeta(editor);
    assert.equal(meta, "Olá {{1}}, unidade {{3}} do {{2}}.");
  });

  it("substitui marcadores por exemplo na pré-visualização", () => {
    const editor = "Olá [NOME DO CONDOMÍNO], unidade [UNIDADE] — [NOME DO CONDOMÍNIO].";
    const preview = textoPreviewMensagemDisparoWhatsapp(editor);
    assert.match(preview, /Maria/);
    assert.match(preview, /101/);
    assert.match(preview, /Residencial Horizonte/);
  });

  it("substitui marcadores pelos valores reais do item", () => {
    const editor = "Olá, [SAUDAÇÃO]! Unidade [UNIDADE] — [NOME DO CONDOMÍNIO], ref. [REFERÊNCIA DO DÉBITO].";
    const texto = textoMensagemDisparoWhatsappComVariaveis(
      editor,
      {
        saudacao: "boa tarde",
        unidade: "202",
        condominio: "Alpha Residence",
        referencia_debito: "11/2025",
      },
      { nomeColaborador: "Paulo" },
    );
    assert.match(texto, /boa tarde/);
    assert.match(texto, /202/);
    assert.match(texto, /Alpha Residence/);
    assert.match(texto, /11\/2025/);
  });

  it("converte \\n literal do corpo Meta em quebra real", () => {
    const editor = corpoMetaParaMensagemDisparo("Olá, {{1}}\\n\\nUnidade {{2}}.");
    assert.match(editor, /Olá, \[SAUDAÇÃO\]\n\nUnidade \[NOME DO COLABORADOR\]\./);
  });

  it("reverte parâmetros Meta para marcadores do editor", () => {
    const original = "[NOME DO CONDOMÍNIO] — unidade [UNIDADE], ref. [REFERÊNCIA DO DÉBITO].";
    const { corpo, ordemUsada } = prepararCorpoMetaDisparo(original);
    const editor = corpoMetaParaMensagemDisparo(corpo, ordemUsada);
    assert.equal(editor, original);
  });

  it("renumera variáveis do modelo padrão sem lacunas para a Meta", () => {
    const { corpo, ordemUsada } = prepararCorpoMetaDisparo(MENSAGEM_MODELO_DISPARO_COBRANCA_PRAZO);
    const indices = [...corpo.matchAll(/\{\{(\d+)\}\}/g)].map((match) => Number(match[1]));
    const unicos = [...new Set(indices)].sort((a, b) => a - b);
    const max = unicos.at(-1) ?? 0;
    assert.equal(unicos.length, max);
    assert.ok(max <= ordemUsada.length);
    assert.ok(ordemUsada.length >= 4);
  });

  it("mapeia status Meta para mensagemStatus do disparo", () => {
    assert.equal(mensagemStatusDisparoDeStatusMeta("APPROVED"), "aprovada");
    assert.equal(mensagemStatusDisparoDeStatusMeta("PENDING"), "em_aprovacao");
    assert.equal(mensagemStatusDisparoDeStatusMeta("REJECTED"), "recusada");
  });

  it("traduz status de template Meta para rótulo na lista", () => {
    assert.equal(rotuloStatusTemplateMetaWhatsapp("APPROVED"), "Aprovado");
    assert.equal(rotuloStatusTemplateMetaWhatsapp("PENDING"), "Em aprovação");
    assert.equal(
      rotuloTemplateMetaWhatsappNaLista({ name: "cobranca_prazo_test", status: "APPROVED" }),
      "cobranca_prazo_test · Aprovado",
    );
  });

  it("infere ordem de envio a partir do corpo Meta aprovado (template padrão)", () => {
    const { corpo, ordemUsada } = prepararCorpoMetaDisparo(MENSAGEM_MODELO_DISPARO_COBRANCA_PRAZO);
    const inferida = ordemVariaveisParaCorpoMetaAprovado(corpo);
    assert.deepEqual(inferida, ordemUsada);
    assert.equal(inferida.length, 4);
  });
});

describe("config disparo whatsapp app_setting", () => {
  it("preserva variaveisOrdem curta (template Meta) sem expandir para lista completa", () => {
    const base = configPadraoDisparoWhatsapp();
    const config = normalizarDisparoWhatsappConfig({
      ...base,
      ativo: true,
      condominiosAtivos: [1],
      variaveisOrdem: ["saudacao", "nome_atendente", "condominio", "unidade", "mes_ano_vencimento"],
    });
    assert.deepEqual(config.variaveisOrdem, [
      "saudacao",
      "nome_negociador",
      "condominio",
      "unidade",
      "mes_ano_vencimento",
    ]);
  });

  it("normaliza condominiosAtivos e ativo antes de gravar", () => {
    const base = configPadraoDisparoWhatsapp();
    const config = normalizarDisparoWhatsappConfig({
      ...base,
      ativo: false,
      condominiosAtivos: [3, 1, 3, 1],
      conexoesPorCondominio: { "1": "conn-a", "3": "conn-b", "9": "ignored" },
    });
    assert.deepEqual(config.condominiosAtivos, [1, 3]);
    assert.deepEqual(config.conexoesPorCondominio, { "1": "conn-a", "3": "conn-b" });
    assert.equal(config.ativo, true);
  });
});

describe("formatação whatsapp no template", () => {
  it("envolve seleção com marcadores de negrito e itálico", () => {
    const negrito = envolverFormatacaoWhatsappEditor("Olá mundo", 4, 9, "negrito");
    assert.equal(negrito.texto, "Olá *mundo*");
    const italico = envolverFormatacaoWhatsappEditor("Olá mundo", 4, 9, "italico");
    assert.equal(italico.texto, "Olá _mundo_");
  });

  it("interpreta negrito e itálico na pré-visualização", () => {
    const trechos = trechosFormatacaoWhatsappPreview("Escritório *Daniel Jorge* e _condomínio_");
    assert.deepEqual(
      trechos.map((item) => item.kind),
      ["plain", "bold", "plain", "italic"],
    );
  });
});

describe("saudacao disparo whatsapp", () => {
  it("usa fuso da Bahia: manhã, tarde e noite", () => {
    assert.equal(
      saudacaoHorarioDisparoWhatsapp(new Date("2026-06-15T14:00:00.000Z")),
      "bom dia",
    );
    assert.equal(
      saudacaoHorarioDisparoWhatsapp(new Date("2026-06-15T19:00:00.000Z")),
      "boa tarde",
    );
    assert.equal(
      saudacaoHorarioDisparoWhatsapp(new Date("2026-06-16T01:30:00.000Z")),
      "boa noite",
    );
  });
});

describe("integracao-whatsapp template do envio", () => {
  it("só libera o template selecionado quando ele está aprovado no mesmo idioma da conta", () => {
    const templates = [
      { name: "cobranca_prazo_mxxfbw1e", status: "APPROVED", language: "pt_BR" },
      { name: "cobranca_prazo_mxxfce8l", status: "APPROVED", language: "pt_BR" },
    ];
    assert.equal(
      templateMetaAprovadoParaEnvioDisparo(templates, "cobranca_prazo_mxxfbw1e", "pt_BR"),
      true,
    );
    assert.equal(
      templateMetaAprovadoParaEnvioDisparo(templates, "cobranca_prazo_mxgwpf23", "pt_BR"),
      false,
    );
    assert.equal(
      templateMetaAprovadoParaEnvioDisparo(templates, "cobranca_prazo_mxxfbw1e", "en_US"),
      false,
    );
  });
});

describe("nome colaborador disparo whatsapp", () => {
  it("substitui Prestei por Milena no template", async () => {
    const {
      nomeColaboradorExibidoDisparoWhatsapp,
      primeiroNomeColaboradorExibidoDisparoWhatsapp,
    } = await import("@/shared/constants/disparo-whatsapp-mensagem");
    assert.equal(nomeColaboradorExibidoDisparoWhatsapp("Prestei"), "Milena");
    assert.equal(nomeColaboradorExibidoDisparoWhatsapp("prestei"), "Milena");
    assert.equal(primeiroNomeColaboradorExibidoDisparoWhatsapp("Prestei Sistemas"), "Milena");
    assert.equal(primeiroNomeColaboradorExibidoDisparoWhatsapp("Tatiane Trindade"), "Tatiane");
  });
});

describe("integracao-whatsapp montar variaveis", () => {
  it("monta components Meta na ordem configurada", () => {
    const vars = montarVariaveisDisparo({
      nomeTitular: "Maria Silva",
      nomeCondominio: "Residencial Teste",
      rotuloUnidade: "101",
      diasAtraso: 72,
      referenciaDebito: "03/2025",
      descricaoDebito: "Taxa condominial",
      dataVencimento: "2025-01-15",
    });
    assert.equal(vars.nome, "Maria");
    assert.equal(vars.dias_atraso, "72");
    assert.equal(vars.mes_ano_vencimento, "03/2025");
    const components = montarComponentsMeta(["nome", "condominio", "unidade"], vars);
    assert.equal(components.length, 1);
    const body = components[0] as { parameters: Array<{ text: string }> };
    assert.deepEqual(body.parameters.map((p) => p.text), ["Maria", "Residencial Teste", "101"]);
  });
});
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
  rotuloStatusTemplateMetaWhatsapp,
  rotuloTemplateMetaWhatsappNaLista,
  textoMensagemDisparoWhatsappComVariaveis,
  textoPreviewMensagemDisparoWhatsapp,
  saudacaoHorarioDisparoWhatsapp,
  envolverFormatacaoWhatsappEditor,
  trechosFormatacaoWhatsappPreview,
} from "@/shared/constants/disparo-whatsapp-mensagem";
import { normalizarDisparoWhatsappConfig, configPadraoDisparoWhatsapp } from "@/lib/integracao-whatsapp/config";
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
        identificador: "101",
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

  it("usa o template do único número salvo quando o condomínio não tem conexão vinculada", async () => {
    const { montarTextoWhatsappManualDisparoItem } = await import(
      "@/shared/lib/mensagem-disparo-whatsapp-manual"
    );
    const processo = "cobranca_prazo";
    const texto = montarTextoWhatsappManualDisparoItem({
      config: {
        conexoesPorCondominio: {},
        mensagensPorConexao: {
          __default__: {
            [processo]: {
              mensagem: MENSAGEM_MODELO_DISPARO_COBRANCA_PRAZO,
              templateName: "legado",
              mensagemStatus: "aprovada",
            },
          },
          "conn-unica": {
            [processo]: {
              mensagem: "Pendência da unidade [UNIDADE], sem detalhar o mês.",
              templateName: "cobranca_prazo_conn",
              mensagemStatus: "aprovada",
            },
          },
        },
      },
      condominioId: 7,
      variaveisTemplate: {
        unidade: "101",
        tipo_lancamento: "07/2026",
        mes_ano_vencimento: "07/2026",
        descricao_debito: "07/2026",
      },
      nomeColaborador: "Ana",
    });
    assert.equal(texto, "Pendência da unidade 101, sem detalhar o mês.");
    assert.doesNotMatch(texto, /Ela se refere/);
    assert.doesNotMatch(texto, /07\/2026/);
  });

  it("não cai no modelo de fábrica quando o template vinculado ainda não tem corpo", async () => {
    const { mensagemTemplateAtualDisparoParaCondominio } = await import(
      "@/shared/lib/mensagem-disparo-whatsapp-manual"
    );
    const texto = mensagemTemplateAtualDisparoParaCondominio(
      {
        conexoesPorCondominio: { "3": "conn-a" },
        mensagensPorConexao: {
          "conn-a": {
            cobranca_prazo: {
              mensagem: "",
              templateName: "cobranca_prazo_conn_a",
              mensagemStatus: "aprovada",
            },
          },
        },
      },
      3,
    );
    assert.equal(texto, "");
  });

  it("reconstrói marcadores do corpo Meta compactado na ordem do template", async () => {
    const { mensagemTemplateAtualDisparoParaCondominio, montarTextoWhatsappManualDisparoItem } =
      await import("@/shared/lib/mensagem-disparo-whatsapp-manual");
    const { prepararCorpoMetaDisparo } = await import("@/shared/constants/disparo-whatsapp-mensagem");
    const { corpo, ordemUsada } = prepararCorpoMetaDisparo(MENSAGEM_MODELO_DISPARO_COBRANCA_PRAZO);
    const config = {
      conexoesPorCondominio: { "1": "conn-a" },
      variaveisOrdemPorConexao: { "conn-a": ordemUsada },
      mensagensPorConexao: {
        "conn-a": {
          cobranca_prazo: {
            mensagem: corpo,
            templateName: "cobranca_prazo_conn_a",
            mensagemStatus: "aprovada" as const,
          },
        },
      },
    };
    const editor = mensagemTemplateAtualDisparoParaCondominio(config, 1);
    assert.match(editor, /\[TIPO DE LANÇAMENTO\]/);
    assert.match(editor, /\[MÊS\/ANO\]/);
    assert.match(editor, /unidade \[UNIDADE\]/);

    const texto = montarTextoWhatsappManualDisparoItem({
      config,
      condominioId: 1,
      variaveisTemplate: {
        unidade: "202",
        condominio: "Alpha",
        tipo_lancamento: "taxas condominiais",
        mes_ano_vencimento: "07/2026",
        descricao_debito: "TAXA CONDOMINIAL",
      },
      nomeColaborador: "Ana",
    });
    assert.match(texto, /Ela se refere a taxas condominiais dos meses de 07\/2026/);
    assert.doesNotMatch(texto, /Ela se refere a 07\/2026/);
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
    assert.ok(ordemUsada.length >= 5);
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
    assert.equal(inferida.length, 6);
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
      "nome_atendente",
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
    assert.equal(vars.tipo_lancamento, "taxas condominiais");
    const varsMes = montarVariaveisDisparo({
      nomeTitular: "Maria Silva",
      nomeCondominio: "Residencial Teste",
      rotuloUnidade: "101",
      diasAtraso: 72,
      referenciaDebito: "07/2026",
      descricaoDebito: "07/2026",
      dataVencimento: "2026-07-10",
    });
    assert.equal(varsMes.tipo_lancamento, "taxas condominiais");
    assert.equal(varsMes.mes_ano_vencimento, "07/2026");
    const components = montarComponentsMeta(["nome", "condominio", "unidade"], vars);
    assert.equal(components.length, 1);
    const body = components[0] as { parameters: Array<{ text: string }> };
    assert.deepEqual(body.parameters.map((p) => p.text), ["Maria", "Residencial Teste", "101"]);
  });
});
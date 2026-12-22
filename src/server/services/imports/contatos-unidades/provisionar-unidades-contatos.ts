import {
  SITUACAO_COBRANCA_PADRAO,
  type Condominio,
  type Unidade,
} from "@/data/catalogo";
import {
  alocarIdUnidade,
  registrarAuditoriaLeitura,
  type ContextoLeituraImportacao,
} from "@/lib/importacao-centro/contexto-leitura-importacao";
import { normalizarCabecalhoPlanilha } from "@/lib/importacao-centro/normalizacao";
import {
  camposNovaUnidadeContato,
  resolverCondominioIdContato,
  resolverUnidadeIdContato,
} from "@/lib/importacoes/contatos-unidades/importar-matriz";
import {
  criarCondominioProvisionamento,
  resolverAdvogadosProvisionamento,
  resolverEnderecoPadraoCondominioProvisionamento,
} from "@/lib/importacoes/inadimplencia/provisionar-cadastros-debitos";
import { OBSERVACAO_CONDOMINIO_PROVISIONADO_CONTATOS } from "@/lib/importacoes/inadimplencia/provisionamento-previa";
import { CondominioServiceError } from "@/lib/condominios/service";
import { criarUnidade, UnidadeServiceError } from "@/lib/unidades/service";
import { registrarErroSistema } from "@/server/lib/log-sistema";

export type ResultadoProvisionamentoUnidadesContatos = {
  condominiosCriados: Condominio[];
  unidadesCriadas: Unidade[];
};

type RefUnidadeContato = {
  condominioNome: string;
  identificacao: string;
  bloco: string;
};

const mapaCabecalho: Record<string, keyof RefUnidadeContato> = {
  unidade: "identificacao",
  identificacao: "identificacao",
  identificação: "identificacao",
  bloco: "bloco",
  condominio: "condominioNome",
  condomínio: "condominioNome",
};

function mesclarUnidadeNaLeitura(leitura: ContextoLeituraImportacao, unidade: Unidade): void {
  const lista = leitura.cadastros.unidades;
  const idx = lista.findIndex((item) => item.id === unidade.id);
  if (idx >= 0) lista[idx] = unidade;
  else lista.push(unidade);
}

function extrairRefsUnidadesMatrizContatos(matriz: string[][]): RefUnidadeContato[] {
  if (matriz.length < 2) return [];
  const cabecalho = matriz[0]!.map((cell) => normalizarCabecalhoPlanilha(cell));
  const indicePorCampo: Partial<Record<keyof RefUnidadeContato, number>> = {};
  cabecalho.forEach((coluna, indice) => {
    const campo = mapaCabecalho[coluna];
    if (campo && indicePorCampo[campo] === undefined) {
      indicePorCampo[campo] = indice;
    }
  });
  if (indicePorCampo.identificacao === undefined) return [];

  const vistos = new Set<string>();
  const refs: RefUnidadeContato[] = [];
  for (let i = 1; i < matriz.length; i += 1) {
    const linha = matriz[i]!;
    const vazia = linha.every((cell) => !cell?.trim());
    if (vazia) continue;
    const identificacao = linha[indicePorCampo.identificacao]?.trim() ?? "";
    if (!identificacao) continue;
    const bloco =
      indicePorCampo.bloco !== undefined ? (linha[indicePorCampo.bloco]?.trim() ?? "") : "";
    const condominioNome =
      indicePorCampo.condominioNome !== undefined
        ? (linha[indicePorCampo.condominioNome]?.trim() ?? "")
        : "";
    const chave = `${condominioNome.toLocaleLowerCase("pt-BR")}|${identificacao.toLocaleLowerCase("pt-BR")}|${bloco.toLocaleLowerCase("pt-BR")}`;
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    refs.push({ condominioNome, identificacao, bloco });
  }
  return refs;
}

function extrairNomesCondominioMatrizContatos(matriz: string[][]): string[] {
  const refs = extrairRefsUnidadesMatrizContatos(matriz);
  const vistos = new Set<string>();
  const nomes: string[] = [];
  for (const ref of refs) {
    const nome = ref.condominioNome.trim();
    if (!nome) continue;
    const chave = nome.toLocaleLowerCase("pt-BR");
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    nomes.push(nome);
  }
  return nomes;
}

function condominiosCatalogo(leitura: ContextoLeituraImportacao) {
  return leitura.cadastros.condominios.map((item) => ({
    id: item.id,
    nome: item.nome,
  }));
}

async function provisionarCondominiosImportacaoContatos(
  matriz: string[][],
  userId: number,
  origem: string,
  meta: { ip?: string; userAgent?: string } | undefined,
  leitura: ContextoLeituraImportacao,
  persistirNoBanco: boolean,
): Promise<Condominio[]> {
  const nomes = extrairNomesCondominioMatrizContatos(matriz);
  if (nomes.length === 0) return [];

  const advogadosPadrao = resolverAdvogadosProvisionamento(userId, leitura);

  const administradora = origem.trim() || "Importação";
  const criados: Condominio[] = [];
  let enderecoPadrao: { cidade: string; estado: string } | null = null;

  for (const nomeRelatorio of nomes) {
    if (resolverCondominioIdContato(nomeRelatorio, condominiosCatalogo(leitura))) {
      continue;
    }
    const nome = nomeRelatorio.trim();
    if (!nome) continue;
    if (!enderecoPadrao) {
      enderecoPadrao = resolverEnderecoPadraoCondominioProvisionamento(userId, leitura);
    }
    try {
      const condominio = await criarCondominioProvisionamento(
        userId,
        {
          nome,
          identificadorExterno: "",
          status: "Ativo",
          advogados: advogadosPadrao,
          administradora,
          observacao: OBSERVACAO_CONDOMINIO_PROVISIONADO_CONTATOS,
          cidade: enderecoPadrao.cidade,
          estado: enderecoPadrao.estado,
        },
        meta,
        persistirNoBanco,
        leitura,
      );
      criados.push(condominio);
    } catch (error) {
      if (error instanceof CondominioServiceError || error instanceof UnidadeServiceError) {
        continue;
      }
      registrarErroSistema("importacao/contatos-unidades", error, "provisionamento ignorado");
      continue;
    }
  }

  return criados;
}

async function criarUnidadeProvisionamentoContato(
  userId: number,
  input: {
    condominioId: number;
    identificacao: string;
    bloco: string;
  },
  meta: { ip?: string; userAgent?: string } | undefined,
  persistirNoBanco: boolean,
  leitura: ContextoLeituraImportacao,
): Promise<Unidade> {
  const identificacao = input.identificacao.trim();
  const bloco = input.bloco.trim();
  if (!identificacao) {
    throw new UnidadeServiceError("Informe a identificação da unidade.", 400);
  }

  if (persistirNoBanco) {
    const salvo = await criarUnidade(
      userId,
      {
        condominioId: input.condominioId,
        identificacao,
        bloco,
        tipo: "Apartamento",
        status: "Ativa",
        situacao: SITUACAO_COBRANCA_PADRAO,
      },
      meta,
      { ignorarEscopo: true },
    );
    mesclarUnidadeNaLeitura(leitura, salvo);
    return salvo;
  }

  const nextId = alocarIdUnidade(leitura);
  const unidade: Unidade = {
    id: nextId,
    condominioId: input.condominioId,
    identificacao,
    bloco,
    tipo: "Apartamento",
    status: "Ativa",
    situacao: SITUACAO_COBRANCA_PADRAO,
  };
  mesclarUnidadeNaLeitura(leitura, unidade);
  registrarAuditoriaLeitura(
    leitura,
    {
      entidade: "unit",
      registroId: String(nextId),
      acao: "INSERT",
      dadosAnteriores: "",
      dadosNovos: JSON.stringify(unidade),
      camposAlterados: "condominio_id, identificacao, bloco, provisionamento_contatos",
    },
    userId,
    meta,
  );
  return unidade;
}

/**
 * Garante condomínios e unidades referenciados no relatório de contatos antes do parse.
 * Prévia: só na leitura da request. Confirmação: grava no banco.
 */
export async function provisionarUnidadesImportacaoContatos(
  matriz: string[][],
  userId: number,
  meta?: { ip?: string; userAgent?: string },
  opcoes: { leitura: ContextoLeituraImportacao; persistirNoBanco?: boolean; origem?: string } = {} as {
    leitura: ContextoLeituraImportacao;
    persistirNoBanco?: boolean;
    origem?: string;
  },
): Promise<ResultadoProvisionamentoUnidadesContatos> {
  const leitura = opcoes.leitura;
  if (!leitura) {
    throw new Error("Provisionamento de contatos exige ContextoLeituraImportacao.");
  }
  const persistirNoBanco = opcoes.persistirNoBanco === true;
  const origem = opcoes.origem ?? "";
  const refs = extrairRefsUnidadesMatrizContatos(matriz);
  if (refs.length === 0) return { condominiosCriados: [], unidadesCriadas: [] };

  const condominiosCriados = await provisionarCondominiosImportacaoContatos(
    matriz,
    userId,
    origem,
    meta,
    leitura,
    persistirNoBanco,
  );

  const unidadesCatalogo = () =>
    leitura.cadastros.unidades.map((item) => ({
      id: item.id,
      condominioId: item.condominioId,
      identificacao: item.identificacao,
      bloco: item.bloco ?? "",
    }));
  const unidadesCriadas: Unidade[] = [];

  for (const ref of refs) {
    const condominioId = resolverCondominioIdContato(ref.condominioNome, condominiosCatalogo(leitura));
    if (!condominioId) continue;

    if (resolverUnidadeIdContato(condominioId, ref.identificacao, ref.bloco, unidadesCatalogo())) {
      continue;
    }

    const campos = camposNovaUnidadeContato(ref.identificacao, ref.bloco);
    try {
      const nova = await criarUnidadeProvisionamentoContato(
        userId,
        { condominioId, identificacao: campos.identificacao, bloco: campos.bloco },
        meta,
        persistirNoBanco,
        leitura,
      );
      unidadesCriadas.push(nova);
    } catch (error) {
      if (error instanceof UnidadeServiceError && error.status === 409) {
        continue;
      }
      if (error instanceof UnidadeServiceError) {
        continue;
      }
      throw error;
    }
  }

  return { condominiosCriados, unidadesCriadas };
}
import {
  escopoCondominios,
  nomesAdvogadosUsuarios,
  opcoesAdvogadosResponsaveis,
  SITUACAO_COBRANCA_PADRAO,
  statusCondominio,
  statusUnidade,
  tiposUnidade,
  type Condominio,
  type Responsavel,
  type StatusCondominio,
  type Unidade,
  type Vinculo,
} from "@/data/catalogo";
import {
  OBSERVACAO_CONDOMINIO_PROVISIONADO,
  OBSERVACAO_RESPONSAVEL_PROVISIONADO,
  OBSERVACAO_VINCULO_PROVISIONADO,
} from "@/lib/importacoes/inadimplencia/provisionamento-previa";
import {
  alocarIdCondominio,
  alocarIdResponsavel,
  alocarIdUnidade,
  alocarIdVinculo,
  registrarAuditoriaLeitura,
  type ContextoLeituraImportacao,
} from "@/lib/importacao-centro/contexto-leitura-importacao";
import { normalizarCabecalhoPlanilha } from "@/lib/importacao-centro/normalizacao";
import { normalizarNomeImportacao } from "@/lib/importacao-centro/normalizacao-campos";
import { CondominioServiceError, criarCondominio } from "@/lib/condominios/service";
import { writeAuditLog } from "@/lib/db/repositories/audit-repository";
import { updateCondominium } from "@/lib/db/repositories/condominium-repository";
import {
  createResponsibleParty,
  findResponsiblePartyByTaxId,
  nextResponsiblePartyId,
} from "@/lib/db/repositories/responsible-party-repository";
import { createUnitLink, nextUnitLinkId } from "@/lib/db/repositories/unit-repository";
import {
  extrairReferenciasCadastraisMatrizDebitos,
  resolverCondominioIdImportacaoDebitos,
  resolverUnidadeIdImportacaoDebitos,
} from "@/lib/importacoes/importar-debitos-planilha";
import { criarUnidade, UnidadeServiceError } from "@/lib/unidades/service";

function blocoPadrao(identificacao: string, blocoInformado?: string): string {
  const bloco = blocoInformado?.trim().replace(/^—$/, "") ?? "";
  if (bloco) return bloco;
  const partes = identificacao.split("-");
  if (partes.length < 2) return "—";
  const prefixo = partes[0]?.trim();
  return prefixo || "—";
}

function mesclarCondominioNaLeitura(leitura: ContextoLeituraImportacao, condominio: Condominio): void {
  const lista = leitura.cadastros.condominios;
  const idx = lista.findIndex((item) => item.id === condominio.id);
  if (idx >= 0) lista[idx] = condominio;
  else lista.push(condominio);
}

function mesclarUnidadeNaLeitura(leitura: ContextoLeituraImportacao, unidade: Unidade): void {
  const lista = leitura.cadastros.unidades;
  const idx = lista.findIndex((item) => item.id === unidade.id);
  if (idx >= 0) lista[idx] = unidade;
  else lista.push(unidade);
}

function mesclarResponsavelNaLeitura(leitura: ContextoLeituraImportacao, responsavel: Responsavel): void {
  const lista = leitura.cadastros.responsaveis;
  const idx = lista.findIndex((item) => item.id === responsavel.id);
  if (idx >= 0) lista[idx] = responsavel;
  else lista.push(responsavel);
}

function mesclarVinculoNaLeitura(leitura: ContextoLeituraImportacao, vinculo: Vinculo): void {
  const lista = leitura.cadastros.vinculos;
  const idx = lista.findIndex((item) => item.id === vinculo.id);
  if (idx >= 0) lista[idx] = vinculo;
  else lista.push(vinculo);
}

export function gerarIdentificadorExternoCondominio(nome: string, leitura: ContextoLeituraImportacao): string {
  const norm = normalizarCabecalhoPlanilha(nome)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  const base = norm || "CONDOMINIO";
  const existentes = new Set(
    leitura.cadastros.condominios.map((item) => item.identificadorExterno.trim().toLocaleUpperCase("pt-BR")),
  );
  let candidato = `IMPORT-${base}`;
  if (!existentes.has(candidato)) return candidato;
  let sufixo = 2;
  while (existentes.has(`${candidato}-${sufixo}`)) sufixo += 1;
  return `${candidato}-${sufixo}`;
}

/** Documento provisório (não é CPF/CNPJ) para responsáveis criados só pelo nome do relatório. */
function gerarDocumentoProvisorioResponsavel(nome: string, leitura: ContextoLeituraImportacao): string {
  const slug = normalizarCabecalhoPlanilha(nome)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  const base = slug || "RESPONSAVEL";
  const existentes = new Set(
    leitura.cadastros.responsaveis.map((item) => item.cpfCnpj.trim().toLocaleUpperCase("pt-BR")),
  );
  let candidato = `IMPORT-${base}`;
  if (!existentes.has(candidato)) return candidato;
  let sufixo = 2;
  while (existentes.has(`${candidato}-${sufixo}`)) sufixo += 1;
  return `${candidato}-${sufixo}`;
}

function nomeResponsavelNormalizado(nome: string): string {
  return (normalizarNomeImportacao(nome).normalizado ?? nome.trim()).toLocaleLowerCase("pt-BR");
}

function nomeResponsavelEquivalente(a: string, b: string): boolean {
  const na = nomeResponsavelNormalizado(a);
  const nb = nomeResponsavelNormalizado(b);
  if (!na || !nb) return false;
  return na === nb;
}

/** Prefere o próprio usuário quando ele é opção válida de advogado; senão o primeiro colaborador Advogado cadastrado. */
export function resolverAdvogadosProvisionamento(userId: number, leitura: ContextoLeituraImportacao): string[] {
  const cadastros = leitura.cadastros;
  const usuariosAdv = nomesAdvogadosUsuarios(cadastros);
  if (usuariosAdv.length > 0) {
    const usuario = cadastros.usuarios.find((item) => item.id === userId);
    const nome = usuario?.nome?.trim();
    if (nome && usuariosAdv.includes(nome)) {
      return [nome];
    }
    return [usuariosAdv[0]!];
  }
  const opcoes = opcoesAdvogadosResponsaveis(cadastros);
  return opcoes.length > 0 ? [opcoes[0]!] : [];
}

function localizarResponsavelExistente(
  nome: string,
  unidadeId: number,
  leitura: ContextoLeituraImportacao,
): Responsavel | undefined {
  const cadastros = leitura.cadastros;
  const vinculosUnidade = cadastros.vinculos.filter((item) => item.unidadeId === unidadeId);
  for (const vinculo of vinculosUnidade) {
    const responsavel = cadastros.responsaveis.find((item) => item.id === vinculo.responsavelId);
    if (responsavel && nomeResponsavelEquivalente(responsavel.nome, nome)) {
      return responsavel;
    }
  }

  const candidatos = cadastros.responsaveis.filter((item) => nomeResponsavelEquivalente(item.nome, nome));
  if (candidatos.length === 1) return candidatos[0];

  const provisarios = candidatos.filter((item) => item.cpfCnpj.trim().toLocaleUpperCase("pt-BR").startsWith("IMPORT-"));
  if (provisarios.length === 1) return provisarios[0];

  return undefined;
}

/**
 * Infere cidade/UF para condomínio provisionado (PDF não traz endereço).
 * Usa condomínios no escopo do usuário; prefere município único ou o mais frequente na carteira.
 */
export function resolverEnderecoPadraoCondominioProvisionamento(
  userId: number,
  leitura: ContextoLeituraImportacao,
): { cidade: string; estado: string } {
  const cadastros = leitura.cadastros;
  const condominiosReferencia = userId > 0 ? escopoCondominios(cadastros, userId) : cadastros.condominios;
  const pares = condominiosReferencia
    .map((item) => ({ cidade: item.cidade.trim(), estado: item.estado.trim() }))
    .filter((item) => item.cidade);
  if (pares.length === 0) return { cidade: "", estado: "" };

  const contagem = new Map<string, { cidade: string; estado: string; count: number }>();
  for (const item of pares) {
    const chave = item.cidade.toLocaleLowerCase("pt-BR");
    const atual = contagem.get(chave);
    if (!atual) {
      contagem.set(chave, { cidade: item.cidade, estado: item.estado, count: 1 });
      continue;
    }
    atual.count += 1;
    if (item.estado && !atual.estado) atual.estado = item.estado;
  }

  const ranking = [...contagem.values()].sort((a, b) => b.count - a.count);
  if (ranking.length === 0) return { cidade: "", estado: "" };
  if (ranking.length > 1 && ranking[0]!.count === ranking[1]!.count) {
    return { cidade: "", estado: "" };
  }

  const escolhido = ranking[0]!;
  const estados = new Set(
    pares
      .filter((item) => item.cidade.toLocaleLowerCase("pt-BR") === escolhido.cidade.toLocaleLowerCase("pt-BR"))
      .map((item) => item.estado.toLocaleUpperCase("pt-BR"))
      .filter(Boolean),
  );
  return {
    cidade: escolhido.cidade,
    estado: estados.size === 1 ? [...estados][0]! : escolhido.estado,
  };
}

async function completarEnderecoCondominioProvisionado(
  userId: number,
  condominioId: number,
  cidade: string,
  estado: string,
  persistirNoBanco: boolean,
  leitura: ContextoLeituraImportacao,
  meta?: { ip?: string; userAgent?: string },
): Promise<void> {
  const cidadeInformada = cidade.trim();
  const estadoInformado = estado.trim();
  if (!cidadeInformada && !estadoInformado) return;

  const atual = leitura.cadastros.condominios.find((item) => item.id === condominioId);
  if (!atual) return;

  const precisaCidade = !atual.cidade.trim() && cidadeInformada;
  const precisaEstado = !atual.estado.trim() && estadoInformado;
  if (!precisaCidade && !precisaEstado) return;

  const atualizado: Condominio = {
    ...atual,
    cidade: precisaCidade ? cidadeInformada : atual.cidade,
    estado: precisaEstado ? estadoInformado : atual.estado,
  };
  mesclarCondominioNaLeitura(leitura, atualizado);

  if (!persistirNoBanco) {
    registrarAuditoriaLeitura(
      leitura,
      {
        entidade: "condominium",
        registroId: String(condominioId),
        acao: "UPDATE",
        dadosAnteriores: atual.nome,
        dadosNovos: atualizado.nome,
        camposAlterados: "cidade, estado, provisionamento_importacao",
      },
      userId,
      meta,
    );
    return;
  }

  const salvo = await updateCondominium(atualizado);
  mesclarCondominioNaLeitura(leitura, salvo);
  await writeAuditLog({
    entity: "condominium",
    recordId: String(condominioId),
    action: "UPDATE",
    previousData: JSON.stringify({ cidade: atual.cidade, estado: atual.estado }),
    newData: JSON.stringify({ cidade: salvo.cidade, estado: salvo.estado }),
    changedFields: "cidade, estado, provisionamento_importacao",
    userId,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });
}

async function garantirResponsavelProvisionamento(
  userId: number,
  nomeResponsavel: string,
  unidadeId: number,
  persistirNoBanco: boolean,
  leitura: ContextoLeituraImportacao,
  meta?: { ip?: string; userAgent?: string },
): Promise<{ responsavel: Responsavel; criado: boolean }> {
  let responsavel = localizarResponsavelExistente(nomeResponsavel, unidadeId, leitura);
  if (responsavel) return { responsavel, criado: false };

  const nomeNorm = normalizarNomeImportacao(nomeResponsavel).normalizado ?? nomeResponsavel;
  const docProvisorio = gerarDocumentoProvisorioResponsavel(nomeNorm, leitura);

  if (persistirNoBanco) {
    const existenteDoc = await findResponsiblePartyByTaxId(docProvisorio);
    if (existenteDoc && nomeResponsavelEquivalente(existenteDoc.nome, nomeNorm)) {
      mesclarResponsavelNaLeitura(leitura, existenteDoc);
      return { responsavel: existenteDoc, criado: false };
    }

    const nextId = await nextResponsiblePartyId();
    const novo: Responsavel = {
      id: nextId,
      nome: nomeNorm,
      cpfCnpj: docProvisorio,
      tipoPessoa: "Fisica",
      telefone: "",
      whatsapp: "",
      email: "",
      endereco: "",
      observacoes: OBSERVACAO_RESPONSAVEL_PROVISIONADO,
    };
    const salvo = await createResponsibleParty(novo);
    mesclarResponsavelNaLeitura(leitura, salvo);
    await writeAuditLog({
      entity: "responsible_party",
      recordId: String(salvo.id),
      action: "INSERT",
      previousData: "",
      newData: JSON.stringify({ id: salvo.id, nome: salvo.nome, provisario: true }),
      changedFields: "nome, cpf_cnpj, tipo_pessoa",
      userId,
      ip: meta?.ip,
      userAgent: meta?.userAgent,
    });
    return { responsavel: salvo, criado: true };
  }

  const nextId = alocarIdResponsavel(leitura);
  const novo: Responsavel = {
    id: nextId,
    nome: nomeNorm,
    cpfCnpj: docProvisorio,
    tipoPessoa: "Fisica",
    telefone: "",
    whatsapp: "",
    email: "",
    endereco: "",
    observacoes: OBSERVACAO_RESPONSAVEL_PROVISIONADO,
  };
  mesclarResponsavelNaLeitura(leitura, novo);
  registrarAuditoriaLeitura(
    leitura,
    {
      entidade: "responsible_party",
      registroId: String(nextId),
      acao: "INSERT",
      dadosAnteriores: "",
      dadosNovos: JSON.stringify({ id: nextId, nome: novo.nome, provisario: true }),
      camposAlterados: "nome, cpf_cnpj, tipo_pessoa",
    },
    userId,
    meta,
  );
  return { responsavel: novo, criado: true };
}

async function garantirVinculoResponsavelUnidade(
  userId: number,
  unidadeId: number,
  responsavelId: number,
  persistirNoBanco: boolean,
  leitura: ContextoLeituraImportacao,
  meta?: { ip?: string; userAgent?: string },
): Promise<Vinculo | null> {
  const cadastros = leitura.cadastros;
  const jaExiste = cadastros.vinculos.some(
    (item) =>
      item.unidadeId === unidadeId &&
      item.responsavelId === responsavelId &&
      item.tipoVinculo === "Proprietario",
  );
  if (jaExiste) return null;

  const temPrincipal = cadastros.vinculos.some((item) => item.unidadeId === unidadeId && item.principal);

  if (persistirNoBanco) {
    const vinculoId = await nextUnitLinkId();
    const vinculo: Vinculo = {
      id: vinculoId,
      unidadeId,
      responsavelId,
      tipoVinculo: "Proprietario",
      principal: !temPrincipal,
      observacoes: OBSERVACAO_VINCULO_PROVISIONADO,
    };
    const criado = await createUnitLink(vinculo);
    mesclarVinculoNaLeitura(leitura, criado);
    await writeAuditLog({
      entity: "unit_responsible_party",
      recordId: String(criado.id),
      action: "INSERT",
      previousData: "",
      newData: JSON.stringify(criado),
      changedFields: "unidade_id, responsavel_id, tipo_vinculo, principal",
      userId,
      ip: meta?.ip,
      userAgent: meta?.userAgent,
    });
    return criado;
  }

  const vinculoId = alocarIdVinculo(leitura);
  const vinculo: Vinculo = {
    id: vinculoId,
    unidadeId,
    responsavelId,
    tipoVinculo: "Proprietario",
    principal: !temPrincipal,
    observacoes: OBSERVACAO_VINCULO_PROVISIONADO,
  };
  mesclarVinculoNaLeitura(leitura, vinculo);
  registrarAuditoriaLeitura(
    leitura,
    {
      entidade: "unit_responsible_party",
      registroId: String(vinculoId),
      acao: "INSERT",
      dadosAnteriores: "",
      dadosNovos: JSON.stringify(vinculo),
      camposAlterados: "unidade_id, responsavel_id, tipo_vinculo, principal",
    },
    userId,
    meta,
  );
  return vinculo;
}

export type ResultadoProvisionamentoCadastrosDebitos = {
  condominiosCriados: Condominio[];
  unidadesCriadas: Unidade[];
  responsaveisCriados: Responsavel[];
  vinculosCriados: Vinculo[];
};

export type OpcoesProvisionamentoCadastrosDebitos = {
  /** Snapshot Prisma da request (sem `catalogo-store`). */
  leitura: ContextoLeituraImportacao;
  /** Na prévia, cadastros auxiliares ficam só na leitura da request; persistem na confirmação. */
  persistirNoBanco?: boolean;
};

type CondominioProvisionamentoInput = {
  nome: string;
  identificadorExterno: string;
  status: string;
  advogados: string[];
  administradora: string;
  observacao: string;
  cidade?: string;
  estado?: string;
};

type UnidadeProvisionamentoInput = {
  condominioId: number;
  identificacao: string;
  bloco: string;
  tipo: string;
  status: string;
  situacao: string;
};

function validarAdvogadosProvisionamento(nomes: string[], leitura: ContextoLeituraImportacao): void {
  const opcoes = new Set(opcoesAdvogadosResponsaveis(leitura.cadastros));
  if (nomes.length === 0) return;
  for (const nome of nomes) {
    if (!opcoes.has(nome)) {
      throw new CondominioServiceError("Advogado responsável inválido.", 400);
    }
  }
}

function identificadorExternoCondominioDuplicado(
  identificadorExterno: string,
  leitura: ContextoLeituraImportacao,
): boolean {
  const norm = identificadorExterno.trim().toLocaleLowerCase("pt-BR");
  if (!norm) return false;
  return leitura.cadastros.condominios.some(
    (item) => item.identificadorExterno.trim().toLocaleLowerCase("pt-BR") === norm,
  );
}

function unidadeIdentificacaoDuplicada(
  condominioId: number,
  identificacao: string,
  leitura: ContextoLeituraImportacao,
): boolean {
  const norm = identificacao.trim().toLocaleLowerCase("pt-BR");
  return leitura.cadastros.unidades.some(
    (item) =>
      item.condominioId === condominioId && item.identificacao.trim().toLocaleLowerCase("pt-BR") === norm,
  );
}

export async function criarCondominioProvisionamento(
  userId: number,
  input: CondominioProvisionamentoInput,
  meta: { ip?: string; userAgent?: string } | undefined,
  persistirNoBanco: boolean,
  leitura: ContextoLeituraImportacao,
): Promise<Condominio> {
  const nome = input.nome.trim();
  if (!nome) {
    throw new CondominioServiceError("Informe o nome do condomínio.", 400);
  }
  validarAdvogadosProvisionamento(input.advogados, leitura);
  const identificadorExterno = input.identificadorExterno.trim();
  if (identificadorExterno && identificadorExternoCondominioDuplicado(identificadorExterno, leitura)) {
    throw new CondominioServiceError("Já existe um condomínio com este identificador.", 409);
  }
  const status = input.status;
  if (!statusCondominio.includes(status as StatusCondominio)) {
    throw new CondominioServiceError("Situação do condomínio inválida.", 400);
  }
  const statusValidado = status as StatusCondominio;

  const enderecoPadrao = resolverEnderecoPadraoCondominioProvisionamento(userId, leitura);
  const cidade = (input.cidade?.trim() || enderecoPadrao.cidade).trim();
  const estado = (input.estado?.trim() || enderecoPadrao.estado).trim();

  if (persistirNoBanco) {
    const salvo = await criarCondominio(
      userId,
      {
        nome,
        identificadorExterno,
        status: statusValidado,
        advogados: [...input.advogados],
        administradora: input.administradora.trim(),
        cep: "",
        logradouro: "",
        numero: "",
        complemento: "",
        cidade,
        estado,
        observacao: input.observacao,
      },
      meta,
    );
    mesclarCondominioNaLeitura(leitura, salvo);
    return salvo;
  }

  const nextId = alocarIdCondominio(leitura);
  const condominio: Condominio = {
    id: nextId,
    nome,
    identificadorExterno,
    status: statusValidado,
    advogados: [...input.advogados],
    administradora: input.administradora.trim(),
    cep: "",
    logradouro: "",
    numero: "",
    complemento: "",
    cidade,
    estado,
    observacao: input.observacao,
    delinquencyTrackingDays: null,
  };
  mesclarCondominioNaLeitura(leitura, condominio);
  registrarAuditoriaLeitura(
    leitura,
    {
      entidade: "condominium",
      registroId: String(nextId),
      acao: "INSERT",
      dadosAnteriores: "",
      dadosNovos: condominio.nome,
      camposAlterados: "nome, identificador_externo, advogados, provisionamento_previa",
    },
    userId,
    meta,
  );
  return condominio;
}

async function criarUnidadeProvisionamento(
  userId: number,
  input: UnidadeProvisionamentoInput,
  meta: { ip?: string; userAgent?: string } | undefined,
  persistirNoBanco: boolean,
  leitura: ContextoLeituraImportacao,
): Promise<Unidade> {
  const identificacao = input.identificacao.trim();
  if (!input.condominioId) {
    throw new UnidadeServiceError("Selecione o condomínio.", 400);
  }
  if (!identificacao) {
    throw new UnidadeServiceError("Informe a identificação da unidade.", 400);
  }
  if (!tiposUnidade.includes(input.tipo as (typeof tiposUnidade)[number])) {
    throw new UnidadeServiceError("Tipo de unidade inválido.", 400);
  }
  if (!statusUnidade.includes(input.status as (typeof statusUnidade)[number])) {
    throw new UnidadeServiceError("Situação da unidade inválida.", 400);
  }
  const condominio = leitura.cadastros.condominios.find((item) => item.id === input.condominioId);
  if (!condominio) {
    throw new UnidadeServiceError("Condomínio inválido.", 400);
  }
  if (unidadeIdentificacaoDuplicada(input.condominioId, identificacao, leitura)) {
    throw new UnidadeServiceError("Já existe esta identificação neste condomínio.", 409);
  }

  if (persistirNoBanco) {
    const salvo = await criarUnidade(
      userId,
      {
        condominioId: input.condominioId,
        identificacao,
        bloco: input.bloco,
        tipo: input.tipo,
        status: input.status,
        situacao: input.situacao,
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
    bloco: input.bloco.trim(),
    tipo: input.tipo,
    status: input.status,
    situacao: input.situacao,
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
      camposAlterados: "condominio_id, identificacao, bloco, provisionamento_previa",
    },
    userId,
    meta,
  );
  return unidade;
}

/**
 * Garante condomínios, unidades e responsáveis referenciados no arquivo de inadimplência antes do parse dos débitos.
 * Operação idempotente: registros já existentes não são alterados (nem sobrescritos).
 * Autorizado pela permissão de importação (escopo de unidade é ignorado na criação auxiliar).
 */
export async function provisionarCadastrosImportacaoDebitos(
  matriz: string[][],
  userId: number,
  origem: string,
  meta?: { ip?: string; userAgent?: string },
  opcoes: OpcoesProvisionamentoCadastrosDebitos = {} as OpcoesProvisionamentoCadastrosDebitos,
): Promise<ResultadoProvisionamentoCadastrosDebitos> {
  const leitura = opcoes.leitura;
  if (!leitura) {
    throw new Error("Provisionamento de débitos exige ContextoLeituraImportacao (leitura Prisma da request).");
  }
  const persistirNoBanco = opcoes.persistirNoBanco === true;
  await atualizarCadastrosLeituraImportacaoDebitos(leitura);
  const referencias = extrairReferenciasCadastraisMatrizDebitos(matriz);
  if (referencias.length === 0) {
    return { condominiosCriados: [], unidadesCriadas: [], responsaveisCriados: [], vinculosCriados: [] };
  }

  const advogadosPadrao = resolverAdvogadosProvisionamento(userId, leitura);
  if (advogadosPadrao.length === 0) {
    return { condominiosCriados: [], unidadesCriadas: [], responsaveisCriados: [], vinculosCriados: [] };
  }

  const condominiosCriados: Condominio[] = [];
  const unidadesCriadas: Unidade[] = [];
  const responsaveisCriados: Responsavel[] = [];
  const vinculosCriados: Vinculo[] = [];
  const administradora = origem.trim() || "Importação";
  const enderecoPadrao = resolverEnderecoPadraoCondominioProvisionamento(userId, leitura);

  for (const ref of referencias) {
    let condominioId: number | null = null;
    try {
      const valores: Partial<Record<string, string>> = {};
      if (ref.condominioNome) valores.condominioNome = ref.condominioNome;
      if (ref.condominioId) valores.condominioId = ref.condominioId;
      if (ref.condominioIdentificador) valores.condominioIdentificador = ref.condominioIdentificador;

      const cadastrosAtuais = leitura.cadastros;
      condominioId = resolverCondominioIdImportacaoDebitos(valores, cadastrosAtuais.condominios, {
        unidades: cadastrosAtuais.unidades,
        identificacaoUnidade: ref.unidade,
        blocoUnidade: ref.bloco,
      });

      if (!condominioId && ref.condominioNome?.trim()) {
        const nome = ref.condominioNome.trim();
        const criado = await criarCondominioProvisionamento(
          userId,
          {
            nome,
            identificadorExterno: gerarIdentificadorExternoCondominio(nome, leitura),
            status: "Ativo",
            advogados: advogadosPadrao,
            administradora,
            observacao: OBSERVACAO_CONDOMINIO_PROVISIONADO,
            cidade: ref.condominioCidade?.trim() || enderecoPadrao.cidade,
            estado: ref.condominioEstado?.trim() || enderecoPadrao.estado,
          },
          meta,
          persistirNoBanco,
          leitura,
        );
        condominiosCriados.push(criado);
        condominioId = criado.id;
      }

      if (!condominioId) continue;

      await completarEnderecoCondominioProvisionado(
        userId,
        condominioId,
        ref.condominioCidade?.trim() || enderecoPadrao.cidade,
        ref.condominioEstado?.trim() || enderecoPadrao.estado,
        persistirNoBanco,
        leitura,
        meta,
      );

      const identificacao = ref.unidade?.trim() ?? "";
      if (!identificacao) continue;

      const bloco = blocoPadrao(identificacao, ref.bloco);
      let { unidadeId } = resolverUnidadeIdImportacaoDebitos(
        condominioId,
        identificacao,
        bloco !== "—" ? bloco : undefined,
        leitura.cadastros.unidades,
      );

      if (!unidadeId) {
        const unidadesNoCondominio = leitura.cadastros.unidades.filter((item) => item.condominioId === condominioId);
        const mesmaIdentificacao = unidadesNoCondominio.filter(
          (item) =>
            item.identificacao.trim().toLocaleLowerCase("pt-BR") === identificacao.toLocaleLowerCase("pt-BR"),
        );
        if (mesmaIdentificacao.length > 1 && !ref.bloco?.trim()) {
          continue;
        }

        // Cadastro auxiliar na prévia: fica fora da fila até a confirmação gravar os débitos.
        const nova = await criarUnidadeProvisionamento(
          userId,
          {
            condominioId,
            identificacao,
            bloco,
            tipo: "Apartamento",
            status: "Ativa",
            situacao: SITUACAO_COBRANCA_PADRAO,
          },
          meta,
          persistirNoBanco,
          leitura,
        );
        unidadesCriadas.push(nova);
        unidadeId = nova.id;
      }

      const nomeResponsavel = ref.responsavel?.trim() ?? "";
      if (!nomeResponsavel || !unidadeId) continue;

      const { responsavel, criado: responsavelCriado } = await garantirResponsavelProvisionamento(
        userId,
        nomeResponsavel,
        unidadeId,
        persistirNoBanco,
        leitura,
        meta,
      );
      if (responsavelCriado) responsaveisCriados.push(responsavel);

      const vinculo = await garantirVinculoResponsavelUnidade(
        userId,
        unidadeId,
        responsavel.id,
        persistirNoBanco,
        leitura,
        meta,
      );
      if (vinculo) vinculosCriados.push(vinculo);
    } catch (error) {
      if (error instanceof UnidadeServiceError && error.status === 409 && condominioId) {
        await atualizarCadastrosLeituraImportacaoDebitos(leitura);
        const identificacao = ref.unidade?.trim() ?? "";
        const bloco = blocoPadrao(identificacao, ref.bloco);
        const existente = resolverUnidadeIdImportacaoDebitos(
          condominioId,
          identificacao,
          bloco !== "—" ? bloco : undefined,
          leitura.cadastros.unidades,
        );
        if (existente.unidadeId) continue;
      }
      if (error instanceof CondominioServiceError || error instanceof UnidadeServiceError) {
        continue;
      }
      throw error;
    }
  }

  await atualizarCadastrosLeituraImportacaoDebitos(leitura);

  return { condominiosCriados, unidadesCriadas, responsaveisCriados, vinculosCriados };
}

/** Na prévia, cadastros provisionados ficam só na leitura da request — não podem ser descartados ao sincronizar com o PG. */
function mesclarCondominioProvisionado(banco: Condominio, memoria: Condominio): Condominio {
  return {
    ...banco,
    cidade: banco.cidade.trim() || memoria.cidade.trim(),
    estado: banco.estado.trim() || memoria.estado.trim(),
  };
}

function mesclarCadastroPorId<T extends { id: number }>(banco: T[], memoria: T[]): T[] {
  const porId = new Map<number, T>();
  for (const item of banco) porId.set(item.id, item);
  for (const item of memoria) {
    if (!porId.has(item.id)) {
      porId.set(item.id, item);
      continue;
    }
    if ("cidade" in item && "estado" in item && "cidade" in porId.get(item.id)!) {
      porId.set(
        item.id,
        mesclarCondominioProvisionado(
          porId.get(item.id)! as unknown as Condominio,
          item as unknown as Condominio,
        ) as unknown as T,
      );
    }
  }
  return [...porId.values()];
}

/**
 * Sincroniza condomínio/unidade/responsável do PostgreSQL para o snapshot de leitura da request.
 * Necessário quando a unidade já existe no banco (409) mas ainda não estava no snapshot inicial.
 * Mantém registros provisionados na prévia que ainda não foram persistidos.
 */
export async function atualizarCadastrosLeituraImportacaoDebitos(leitura: ContextoLeituraImportacao): Promise<void> {
  if (!process.env.DATABASE_URL?.trim()) return;
  const memoria = leitura.cadastros;
  const { listCondominiums } = await import("@/lib/db/repositories/condominium-repository");
  const { listUnits, listUnitLinks } = await import("@/lib/db/repositories/unit-repository");
  const { listResponsibleParties } = await import("@/lib/db/repositories/responsible-party-repository");
  const [condominiosDb, unidadesDb, responsaveisDb, vinculosDb] = await Promise.all([
    listCondominiums(),
    listUnits(),
    listResponsibleParties(),
    listUnitLinks(),
  ]);
  leitura.cadastros.condominios = mesclarCadastroPorId(condominiosDb, memoria.condominios);
  leitura.cadastros.unidades = mesclarCadastroPorId(unidadesDb, memoria.unidades);
  leitura.cadastros.responsaveis = mesclarCadastroPorId(responsaveisDb, memoria.responsaveis);
  leitura.cadastros.vinculos = mesclarCadastroPorId(vinculosDb, memoria.vinculos);
}

export type ProvisionamentoPendenteObservacao = {
  resultado: ResultadoProvisionamentoCadastrosDebitos;
  persistidoNoBanco: boolean;
};

/** Registro efêmero do último provisionamento (mesma requisição de prévia), para gravar em `import.observacao_interna`. */
let provisionamentoPendenteObservacao: ProvisionamentoPendenteObservacao | null = null;

export function registrarProvisionamentoPendenteObservacao(
  resultado: ResultadoProvisionamentoCadastrosDebitos,
  persistidoNoBanco: boolean,
) {
  provisionamentoPendenteObservacao = { resultado, persistidoNoBanco };
}

export function consumirProvisionamentoPendenteObservacao(): ProvisionamentoPendenteObservacao | null {
  const atual = provisionamentoPendenteObservacao;
  provisionamentoPendenteObservacao = null;
  return atual;
}

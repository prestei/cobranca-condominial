/**
 * Catálogo fictício para testes automatizados (memória, sem PostgreSQL).
 * Não substitui `prisma/seed.ts` — dados operacionais reais vêm do banco.
 */
import type {
  Atendimento,
  AtribuicaoCobranca,
  Cargo,
  Condominio,
  Debito,
  Responsavel,
  Unidade,
  Usuario,
  Vinculo,
} from "@/data/catalogo";
import {
  PERMISSAO_JSON_ADMIN,
  PERMISSAO_JSON_ADVOGADO,
  PERMISSAO_JSON_ATENDENTE,
} from "@/lib/permissions/seeds";

const ISO_SEED = "2026-10-01T12:00:00.000Z";

/** bcrypt de `12345` — ver `SENHA_DEMONSTRACAO`. */
export const SENHA_TESTE_HASH = "$2b$12$i28E0e.k2Ld.FSrys.myW.0bPQ/a9quiTz07iVchW67QFbPQN1gie";

function debitoBase(
  id: number,
  condominioId: number,
  unidadeId: number,
  referencia: string,
  dataVencimento: string,
  valor: string,
): Debito {
  return {
    id,
    condominioId,
    unidadeId,
    referencia,
    descricao: "Cota ordinária (teste)",
    dataVencimento,
    valor,
    valorOriginal: valor,
    multa: "0.00",
    juros: "0.00",
    correcao: "0.00",
    honorarios: "0.00",
    valorAtualizado: valor,
    status: "Vencido",
    dataPagamento: "",
    valorPago: "",
    origem: "Outra administradora",
    identificadorExterno: `TEST-DEB-${id}`,
    atualizadoEm: ISO_SEED,
    fonteValores: "origem",
    situacaoInadimplencia: "Ativa",
    usuarioPrescricaoId: null,
    prescritoEm: "",
    justificativaPrescricao: "",
    situacaoOperacional: "Em aberto",
    situacaoOperacionalAlteradaEm: ISO_SEED,
    usuarioSituacaoOperacionalId: null,
  };
}

export const cargosIntegracao: Cargo[] = [
  {
    id: 1,
    nome: "Administrador",
    descricao: "Cadastros, relatórios, exportações e correção de registros.",
    permissaoJson: PERMISSAO_JSON_ADMIN,
  },
  {
    id: 2,
    nome: "Negociador",
    descricao: "Registra atendimentos e acompanha os próprios retornos.",
    permissaoJson: PERMISSAO_JSON_ATENDENTE,
  },
  {
    id: 3,
    nome: "Advogado",
    descricao: "Consulta relatórios e o histórico dos condomínios sob sua responsabilidade.",
    permissaoJson: PERMISSAO_JSON_ADVOGADO,
  },
];

export const usuariosIntegracao: Usuario[] = [
  {
    id: 1,
    codigo: "MILENA",
    codigoRe: "RE-10001",
    cargoId: 1,
    nome: "Milena Oliveira Silva",
    telefone: "75999651216",
    email: "dcjorgeadv@gmail.com",
    senha: SENHA_TESTE_HASH,
    ativo: true,
  },
  {
    id: 2,
    codigo: "RAQUEL",
    codigoRe: "RE-10002",
    cargoId: 2,
    nome: "Raquel Elaine de Jesus Santos",
    telefone: "75999651216",
    email: "dcjorgeadv@gmail.com",
    senha: SENHA_TESTE_HASH,
    ativo: true,
  },
  {
    id: 3,
    codigo: "TATIANE",
    codigoRe: "RE-10003",
    cargoId: 2,
    nome: "Tatiane Trindade Silva",
    telefone: "75999651216",
    email: "dcjorgeadv@gmail.com",
    senha: SENHA_TESTE_HASH,
    ativo: true,
  },
  {
    id: 5,
    codigo: "ADRYELLE",
    codigoRe: "RE-10005",
    cargoId: 3,
    nome: "Dra. Adryelle",
    telefone: "71999990005",
    email: "adryelle@escritorio.example",
    senha: SENHA_TESTE_HASH,
    ativo: true,
  },
];

export const condominiosIntegracao: Condominio[] = [
  {
    id: 1,
    nome: "Condomínio Teste 1",
    identificadorExterno: "TEST-COND-1",
    cnpjCredor: "",
    status: "Ativo",
    advogados: ["Dra. Thamires", "Dra. Adryelle"],
    administradora: "Administradora Fictícia",
    cep: "40000-000",
    logradouro: "Rua de Teste",
    numero: "100",
    complemento: "",
    cidade: "Salvador",
    estado: "BA",
    observacao: "Base de demonstração — unidades 101 e 102.",
    delinquencyTrackingDays: null,
  },
  {
    id: 2,
    nome: "Condomínio Teste 2",
    identificadorExterno: "TEST-COND-2",
    cnpjCredor: "",
    status: "Ativo",
    advogados: ["Dra. Thamires", "Dra. Adryelle"],
    administradora: "Administradora Fictícia",
    cep: "40000-001",
    logradouro: "Av. de Teste",
    numero: "200",
    complemento: "",
    cidade: "Salvador",
    estado: "BA",
    observacao: "Base de demonstração — unidades 103 e 104.",
    delinquencyTrackingDays: null,
  },
];

export const unidadesIntegracao: Unidade[] = [
  {
    id: 1,
    condominioId: 1,
    identificacao: "101",
    bloco: "A",
    tipo: "Apartamento",
    status: "Ativa",
    situacao: "Sem cobrança",
  },
  {
    id: 2,
    condominioId: 1,
    identificacao: "102",
    bloco: "A",
    tipo: "Apartamento",
    status: "Ativa",
    situacao: "Em cobrança",
  },
  {
    id: 3,
    condominioId: 2,
    identificacao: "103",
    bloco: "B",
    tipo: "Apartamento",
    status: "Ativa",
    situacao: "Em cobrança",
  },
  {
    id: 4,
    condominioId: 2,
    identificacao: "104",
    bloco: "B",
    tipo: "Apartamento",
    status: "Ativa",
    situacao: "Sem cobrança",
  },
];

export const responsaveisIntegracao: Responsavel[] = [
  {
    id: 1,
    nome: "Ana Teste",
    cpfCnpj: "529.982.247-25",
    tipoPessoa: "Fisica",
    telefone: "71999001001",
    whatsapp: "71999001001",
    email: "ana.teste@example.invalid",
    endereco: "",
    observacoes: "Responsável fictício — unidade 101.",
  },
  {
    id: 2,
    nome: "Carlos Teste",
    cpfCnpj: "390.533.447-05",
    tipoPessoa: "Fisica",
    telefone: "71999001002",
    whatsapp: "71999001002",
    email: "carlos.teste@example.invalid",
    endereco: "",
    observacoes: "Responsável fictício — unidade 102.",
  },
  {
    id: 3,
    nome: "Bruno Teste",
    cpfCnpj: "153.509.460-56",
    tipoPessoa: "Fisica",
    telefone: "71999001003",
    whatsapp: "71999001003",
    email: "bruno.teste@example.invalid",
    endereco: "",
    observacoes: "Responsável fictício — unidade 103.",
  },
  {
    id: 4,
    nome: "Maria Teste",
    cpfCnpj: "231.002.999-00",
    tipoPessoa: "Fisica",
    telefone: "71999001004",
    whatsapp: "71999001004",
    email: "maria.teste@example.invalid",
    endereco: "",
    observacoes: "Responsável fictício — unidade 104.",
  },
];

export const vinculosIntegracao: Vinculo[] = [
  {
    id: 1,
    unidadeId: 1,
    responsavelId: 1,
    tipoVinculo: "Proprietario",
    principal: true,
    observacoes: "",
  },
  {
    id: 2,
    unidadeId: 2,
    responsavelId: 2,
    tipoVinculo: "Proprietario",
    principal: true,
    observacoes: "",
  },
  {
    id: 3,
    unidadeId: 3,
    responsavelId: 3,
    tipoVinculo: "Proprietario",
    principal: true,
    observacoes: "",
  },
  {
    id: 4,
    unidadeId: 4,
    responsavelId: 4,
    tipoVinculo: "Proprietario",
    principal: true,
    observacoes: "",
  },
];

export const debitosIntegracao: Debito[] = [
  debitoBase(1, 1, 2, "09/2026", "2026-09-10", "350.00"),
  debitoBase(2, 2, 3, "08/2026", "2026-08-10", "350.00"),
  debitoBase(3, 2, 3, "09/2026", "2026-09-10", "350.00"),
];

export const atribuicoesIntegracao: AtribuicaoCobranca[] = [
  {
    id: 1,
    unidadeId: 2,
    atendenteId: 2,
    atribuidoPorId: 1,
    atribuidoEm: "2026-10-27T10:24:00.000Z",
    encerradoEm: null,
    motivo: "Base de teste — unidade 102",
    anteriorAtendenteId: null,
  },
  {
    id: 2,
    unidadeId: 3,
    atendenteId: 3,
    atribuidoPorId: 1,
    atribuidoEm: "2026-10-26T16:37:00.000Z",
    encerradoEm: null,
    motivo: "Base de teste — unidade 103",
    anteriorAtendenteId: null,
  },
];

export const atendimentosIntegracao: Atendimento[] = [
  {
    id: "demo-retorno-102",
    unidadeId: "2",
    responsavelId: "2",
    usuarioId: 2,
    dataHora: "2026-10-20T14:00:00.000Z",
    canal: "Telefone",
    respondeu: "Não",
    motivo: "",
    assunto: "Cobrança cota set/2026",
    descricao: "Sem contato — agendar retorno.",
    status: "Pendente",
    dataProximaAcao: "2026-10-27T15:00:00",
    proximaAcao: "Nova tentativa de contato",
    retornoConcluidoEm: "",
    retornoConcluidoPorId: null,
  },
];
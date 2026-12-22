import "server-only";

import { prisma } from "@/lib/db/prisma";
import { loadFullOperationalCadastros } from "@/lib/db/cadastros-scope";
import { listNegotiationProposals } from "@/lib/db/repositories/negotiation-repository";
import { instantParaIsoDataHoraOperacional } from "@/lib/datetime/fuso-operacional";
import {
  cabecalhoLancamentosMensais,
  montarMatrizLancamentosMensais,
} from "@/lib/relatorios/lancamentos-mensais/montar-linhas";
import { gerarXlsxLancamentosMensais } from "@/lib/relatorios/lancamentos-mensais/gerar-xlsx";
import {
  chaveArmazenamentoPlanilha,
  lerPlanilhaLancamentosMensais,
  nomeArquivoDaChave,
  salvarPlanilhaLancamentosMensais,
} from "@/lib/relatorios/lancamentos-mensais/armazenamento";
import {
  carregarConfigLancamentosMensais,
  salvarConfigLancamentosMensais,
  semanaOperacionalIso,
} from "@/lib/relatorios/lancamentos-mensais/config";
import { enviarEmailComAnexo } from "@/lib/relatorios/lancamentos-mensais/email";

export type RelatorioLancamentosMensaisResumo = {
  id: number;
  geradoEm: string;
  quantidadeLinhas: number;
  envioEmailEm: string;
  destinatariosEmail: string[];
};

export type LancamentosMensaisPainel = {
  ultimo: RelatorioLancamentosMensaisResumo | null;
  historico: RelatorioLancamentosMensaisResumo[];
};

function mapResumo(row: {
  id: number;
  gerado_em: Date;
  quantidade_linhas: number;
  envio_email_em: Date | null;
  destinatarios_email: string | null;
}): RelatorioLancamentosMensaisResumo {
  let destinatarios: string[] = [];
  if (row.destinatarios_email?.trim()) {
    try {
      const parsed = JSON.parse(row.destinatarios_email) as unknown;
      if (Array.isArray(parsed)) {
        destinatarios = parsed.map((item) => String(item));
      }
    } catch {
      destinatarios = row.destinatarios_email.split(/[,;]/).map((item) => item.trim());
    }
  }
  return {
    id: row.id,
    geradoEm: instantParaIsoDataHoraOperacional(row.gerado_em, "min"),
    quantidadeLinhas: row.quantidade_linhas,
    envioEmailEm: row.envio_email_em ? instantParaIsoDataHoraOperacional(row.envio_email_em, "min") : "",
    destinatariosEmail: destinatarios,
  };
}

function nomeArquivoPlanilha(data = new Date()): string {
  const dia = data.toISOString().slice(0, 10);
  return `Planilha-LANÇAMENTOS-MENSAIS-${dia}.xlsx`;
}

export async function gerarBufferPlanilhaLancamentosMensais(): Promise<{
  buffer: Buffer;
  quantidadeLinhas: number;
  nomeArquivo: string;
}> {
  const cadastros = await loadFullOperationalCadastros();
  const propostas = await listNegotiationProposals();
  const dados = montarMatrizLancamentosMensais(propostas, cadastros);
  const cabecalho = cabecalhoLancamentosMensais();
  const matriz = [cabecalho, ...dados];
  const buffer = await gerarXlsxLancamentosMensais(matriz);
  return {
    buffer,
    quantidadeLinhas: dados.length,
    nomeArquivo: nomeArquivoPlanilha(),
  };
}

export type ResultadoPublicacaoLancamentosMensais = {
  relatorio: RelatorioLancamentosMensaisResumo;
  email: { enviado: boolean; motivo?: string; erro?: string };
};

export async function publicarPlanilhaLancamentosMensais(opcoes?: {
  enviarEmail?: boolean;
}): Promise<ResultadoPublicacaoLancamentosMensais> {
  const { buffer, quantidadeLinhas, nomeArquivo } = await gerarBufferPlanilhaLancamentosMensais();
  const chave = chaveArmazenamentoPlanilha(nomeArquivo);
  await salvarPlanilhaLancamentosMensais(chave, buffer);

  const agora = new Date();
  const config = await carregarConfigLancamentosMensais();

  let envioEmailEm: Date | null = null;
  let destinatariosEmail: string | null = null;
  let emailResult = { enviado: false as boolean, motivo: "nao_solicitado" as string | undefined };

  const deveEnviar = opcoes?.enviarEmail !== false;
  if (deveEnviar && config.destinatarios.length > 0) {
    const resultado = await enviarEmailComAnexo({
      destinatarios: config.destinatarios,
      assunto: `Planilha — Lançamentos mensais — ${agora.toISOString().slice(0, 10)}`,
      texto:
        "Segue em anexo a planilha semanal de lançamentos mensais, gerada com os dados atuais do sistema de cobrança condominial.",
      nomeArquivo,
      anexo: buffer,
    });
    emailResult = { enviado: resultado.enviado, motivo: resultado.motivo, erro: resultado.erro };
    if (resultado.enviado) {
      envioEmailEm = agora;
      destinatariosEmail = JSON.stringify(config.destinatarios);
      await salvarConfigLancamentosMensais({ ultimoEnvioSemanaIso: semanaOperacionalIso(agora) });
    }
  }

  const row = await prisma.relatorio_lancamentos_mensais.create({
    data: {
      gerado_em: agora,
      chave_arquivo: chave,
      quantidade_linhas: quantidadeLinhas,
      envio_email_em: envioEmailEm,
      destinatarios_email: destinatariosEmail,
    },
  });

  return {
    relatorio: mapResumo(row),
    email: emailResult,
  };
}

export async function listarPainelLancamentosMensais(limite = 12): Promise<LancamentosMensaisPainel> {
  const rows = await prisma.relatorio_lancamentos_mensais.findMany({
    orderBy: { gerado_em: "desc" },
    take: Math.min(Math.max(limite, 1), 52),
  });
  const historico = rows.map(mapResumo);
  return {
    ultimo: historico[0] ?? null,
    historico,
  };
}

export async function obterDownloadLancamentosMensais(id: number): Promise<{
  buffer: Buffer;
  nomeArquivo: string;
} | null> {
  const row = await prisma.relatorio_lancamentos_mensais.findUnique({ where: { id } });
  if (!row) return null;
  const buffer = await lerPlanilhaLancamentosMensais(row.chave_arquivo);
  return { buffer, nomeArquivo: nomeArquivoDaChave(row.chave_arquivo) };
}
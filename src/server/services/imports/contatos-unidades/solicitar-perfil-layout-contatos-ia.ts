import { extrairTextoAmostraInicioPdf } from "@/lib/importacoes/inadimplencia/extrair-texto-pdf";
import { PAGINAS_AMOSTRA_IA_PADRAO } from "@/lib/importacoes/inadimplencia/perfil-layout-inadimplencia-ia";
import { chatCompletion, openRouterConfigured, resolveAssistenteModel } from "@/lib/openrouter/client";
import {
  ESTILOS_UNIDADE_CONTATOS_IA,
  normalizarPerfilLayoutContatosUnidadesIa,
  type PerfilLayoutContatosUnidadesIa,
} from "@/lib/importacoes/contatos-unidades/perfil-layout-contatos-unidades-ia";

function extrairJsonRespostaIa(texto: string): unknown {
  const trimmed = texto.trim();
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const bruto = fence ? fence[1].trim() : trimmed;
  return JSON.parse(bruto);
}

const INSTRUCAO_SISTEMA = `Você classifica o FORMATO do relatório PDF "Contatos das unidades" (condomínio).
Analise só a amostra. NÃO liste contatos, CPF, telefones, linhas nem valores.
Responda SOMENTE JSON válido (sem markdown):
{
  "estilosUnidadeInicioNome": [<estilos em ordem de prioridade>],
  "indentacaoContinuacaoEndereco": <número inteiro>,
  "indentacaoMaxFragmentoNome": <número inteiro>
}

estilosUnidadeInicioNome (ids exatos):
${ESTILOS_UNIDADE_CONTATOS_IA.map((item) => `- "${item}"`).join("\n")}

bloco_apto: unidade como dois números no início (ex. 001 01).
pontuada: código com ponto (ex. 130.1).
simples_rotulo_empreendimento: unidade numérica + rótulo de lote/empreendimento antes do nome (ex. 0101 Central Park   Nome).
simples: só bloco/unidade (ex. 001).

indentacaoContinuacaoEndereco: coluna de endereço continua em linhas mais indentadas (típico 30–50).
indentacaoMaxFragmentoNome: limite de indentação para juntar continuação do nome (típico 30–50).`;

export async function solicitarPerfilLayoutContatosUnidadesIa(
  buffer: Buffer,
  paginasAmostra = PAGINAS_AMOSTRA_IA_PADRAO,
): Promise<{ perfil: PerfilLayoutContatosUnidadesIa; paginasAmostra: number } | null> {
  if (!openRouterConfigured()) return null;

  const amostra = await extrairTextoAmostraInicioPdf(buffer, paginasAmostra);
  if (!amostra.trim()) return null;

  const resposta = await chatCompletion(
    [
      { role: "system", content: INSTRUCAO_SISTEMA },
      {
        role: "user",
        content: `Amostra das primeiras ${paginasAmostra} página(s):\n\n${amostra.slice(0, 12_000)}`,
      },
    ],
    { maxTokens: 500, temperature: 0.1 },
  );

  try {
    const json = extrairJsonRespostaIa(resposta);
    const perfil = normalizarPerfilLayoutContatosUnidadesIa(json);
    if (!perfil) return null;
    return { perfil, paginasAmostra };
  } catch {
    return null;
  }
}

export function modeloOpenRouterAssistenteAtual(): string {
  return resolveAssistenteModel(process.env.OPENROUTER_MODEL);
}